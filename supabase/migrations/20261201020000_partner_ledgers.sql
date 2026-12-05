-- ============================================================================
-- PIXORA FUNNEL — AGENCY PARTNER PROGRAM: LEDGERS (PHASES 5–8)
-- Migration: 20261201020000_partner_ledgers.sql
-- Depends on: 20261201000000_partner_program_core.sql, 20261201010000_partner_attribution.sql
-- ============================================================================
-- Two completely separate money ledgers:
--   COMMISSION : partner_commission_entries -> partner_payouts
--   AD FUND    : partner_fund_requests, partner_spend_reports -> partner_fund_entries
-- Nothing here is ever deleted. Approved/paid amounts are frozen; corrections
-- are new reversal/adjustment rows. All calculations happen in the app's
-- central rules module; the database enforces integrity and idempotency.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Refund / chargeback tracking on orders
-- ----------------------------------------------------------------------------
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS refunded_paise BIGINT NOT NULL DEFAULT 0 CHECK (refunded_paise >= 0);
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS refund_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS chargeback_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS fraud_flag BOOLEAN NOT NULL DEFAULT false;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_refund_status_check') THEN
    ALTER TABLE public.sales_orders ADD CONSTRAINT sales_orders_refund_status_check CHECK (refund_status IN ('none', 'partial', 'full'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_chargeback_status_check') THEN
    ALTER TABLE public.sales_orders ADD CONSTRAINT sales_orders_chargeback_status_check CHECK (chargeback_status IN ('none', 'open', 'won', 'lost'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.order_refund_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.sales_orders(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('refund', 'chargeback_opened', 'chargeback_won', 'chargeback_lost')),
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 0),
  reference TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
DROP TRIGGER IF EXISTS trg_order_refund_events_append_only ON public.order_refund_events;
CREATE TRIGGER trg_order_refund_events_append_only BEFORE UPDATE OR DELETE ON public.order_refund_events
  FOR EACH ROW EXECUTE FUNCTION public.block_update_delete();

-- ----------------------------------------------------------------------------
-- COMMISSION LEDGER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  period_month TEXT NOT NULL CHECK (period_month ~ '^[0-9]{4}-[0-9]{2}$'),
  gross_commission_paise BIGINT NOT NULL CHECK (gross_commission_paise > 0),
  gst_on_commission_paise BIGINT NOT NULL DEFAULT 0 CHECK (gst_on_commission_paise >= 0),
  tds_paise BIGINT NOT NULL DEFAULT 0 CHECK (tds_paise >= 0),
  net_payout_paise BIGINT NOT NULL CHECK (net_payout_paise >= 0),
  tax_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  gst_invoice_received BOOLEAN NOT NULL DEFAULT false,
  gst_invoice_ref TEXT,
  tds_provision TEXT,
  tds_certificate_status TEXT NOT NULL DEFAULT 'not_applicable'
    CHECK (tds_certificate_status IN ('not_applicable', 'pending', 'issued')),
  target_payout_date DATE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'paid', 'failed', 'cancelled')),
  method TEXT CHECK (method IS NULL OR method IN ('NEFT', 'IMPS')),
  bank_reference TEXT,
  paid_at TIMESTAMPTZ,
  reason TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT partner_payouts_net_check CHECK (net_payout_paise = gross_commission_paise + gst_on_commission_paise - tds_paise),
  CONSTRAINT partner_payouts_paid_ref CHECK (status <> 'paid' OR (bank_reference IS NOT NULL AND paid_at IS NOT NULL AND method IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_partner_payouts_partner ON public.partner_payouts (partner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.partner_commission_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  order_id UUID REFERENCES public.sales_orders(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('accrual', 'reversal', 'adjustment')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'on_hold', 'approved', 'paid', 'reversed', 'disputed')),
  commissionable_paise BIGINT NOT NULL DEFAULT 0 CHECK (commissionable_paise >= 0),
  rate_bps INTEGER NOT NULL DEFAULT 0 CHECK (rate_bps BETWEEN 0 AND 10000),
  tier_index INTEGER,
  month_key TEXT NOT NULL CHECK (month_key ~ '^[0-9]{4}-[0-9]{2}$'),
  month_sequence INTEGER,
  amount_paise BIGINT NOT NULL,
  captured_at TIMESTAMPTZ,
  hold_until TIMESTAMPTZ,
  settings_version_id UUID REFERENCES public.partner_program_settings_versions(id) ON DELETE RESTRICT,
  calc_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  reversal_of UUID REFERENCES public.partner_commission_entries(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  reason TEXT,
  payout_id UUID REFERENCES public.partner_payouts(id) ON DELETE RESTRICT,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT commission_sign_check CHECK (
    (entry_type = 'accrual' AND amount_paise >= 0) OR
    (entry_type = 'reversal' AND amount_paise <= 0 AND reversal_of IS NOT NULL) OR
    (entry_type = 'adjustment')
  ),
  CONSTRAINT commission_reason_check CHECK (entry_type = 'accrual' OR (reason IS NOT NULL AND length(btrim(reason)) >= 5))
);
-- One accrual per order, ever (webhook retries can never double-pay).
CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_accrual_per_order
  ON public.partner_commission_entries (order_id) WHERE entry_type = 'accrual';
CREATE INDEX IF NOT EXISTS idx_commission_partner_month ON public.partner_commission_entries (partner_id, month_key);
CREATE INDEX IF NOT EXISTS idx_commission_status ON public.partner_commission_entries (status);

-- Amounts can be finalised only while pending/on_hold (tier finalised at
-- approval). After approval they are frozen; no deletes ever.
CREATE OR REPLACE FUNCTION public.commission_entries_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Commission ledger entries cannot be deleted';
  END IF;
  IF NEW.partner_id IS DISTINCT FROM OLD.partner_id
     OR NEW.order_id IS DISTINCT FROM OLD.order_id
     OR NEW.entry_type IS DISTINCT FROM OLD.entry_type
     OR NEW.reversal_of IS DISTINCT FROM OLD.reversal_of
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.captured_at IS DISTINCT FROM OLD.captured_at
     OR NEW.month_key IS DISTINCT FROM OLD.month_key THEN
    RAISE EXCEPTION 'Commission entry identity fields are immutable';
  END IF;
  IF OLD.status IN ('approved', 'paid', 'reversed')
     AND (NEW.amount_paise IS DISTINCT FROM OLD.amount_paise
          OR NEW.rate_bps IS DISTINCT FROM OLD.rate_bps
          OR NEW.commissionable_paise IS DISTINCT FROM OLD.commissionable_paise
          OR NEW.month_sequence IS DISTINCT FROM OLD.month_sequence
          OR NEW.calc_snapshot IS DISTINCT FROM OLD.calc_snapshot) THEN
    RAISE EXCEPTION 'Approved commission amounts are frozen; post a reversal or adjustment instead';
  END IF;
  IF OLD.status = 'paid' AND NEW.status <> 'paid' THEN
    RAISE EXCEPTION 'A paid commission cannot change status; post a reversal instead';
  END IF;
  IF OLD.status = 'reversed' AND NEW.status <> 'reversed' THEN
    RAISE EXCEPTION 'A reversed commission cannot be reopened';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_commission_entries_guard ON public.partner_commission_entries;
CREATE TRIGGER trg_commission_entries_guard BEFORE UPDATE OR DELETE ON public.partner_commission_entries
  FOR EACH ROW EXECUTE FUNCTION public.commission_entries_guard();

CREATE OR REPLACE FUNCTION public.partner_payouts_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Payout records cannot be deleted';
  END IF;
  IF OLD.status <> 'draft' AND (
       NEW.gross_commission_paise IS DISTINCT FROM OLD.gross_commission_paise OR
       NEW.gst_on_commission_paise IS DISTINCT FROM OLD.gst_on_commission_paise OR
       NEW.tds_paise IS DISTINCT FROM OLD.tds_paise OR
       NEW.net_payout_paise IS DISTINCT FROM OLD.net_payout_paise OR
       NEW.partner_id IS DISTINCT FROM OLD.partner_id) THEN
    RAISE EXCEPTION 'Payout amounts are frozen after approval';
  END IF;
  IF OLD.status IN ('paid', 'cancelled') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'A % payout cannot change status', OLD.status;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_partner_payouts_guard ON public.partner_payouts;
CREATE TRIGGER trg_partner_payouts_guard BEFORE UPDATE OR DELETE ON public.partner_payouts
  FOR EACH ROW EXECUTE FUNCTION public.partner_payouts_guard();

-- ----------------------------------------------------------------------------
-- AD FUND LEDGER (never mixed with commission)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_fund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('initial', 'tranche', 'adjustment')),
  requested_paise BIGINT NOT NULL CHECK (requested_paise > 0),
  approved_paise BIGINT CHECK (approved_paise IS NULL OR approved_paise >= 0),
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'eligible', 'approved', 'partially_approved', 'rejected', 'disbursed', 'cancelled')),
  eligibility_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  note TEXT,
  requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  decision_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- At most one open funding request per agency.
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_open_fund_request
  ON public.partner_fund_requests (partner_id)
  WHERE status IN ('requested', 'eligible', 'approved', 'partially_approved');
-- Only one initial grant per agency.
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_initial_grant
  ON public.partner_fund_requests (partner_id)
  WHERE kind = 'initial' AND status NOT IN ('rejected', 'cancelled');

CREATE TABLE IF NOT EXISTS public.partner_spend_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  campaign_id UUID REFERENCES public.partner_campaigns(id) ON DELETE RESTRICT,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  reported_spend_paise BIGINT NOT NULL CHECK (reported_spend_paise >= 0),
  approved_spend_paise BIGINT CHECK (approved_spend_paise IS NULL OR approved_spend_paise >= 0),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'rejected', 'needs_info')),
  evidence_paths TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT,
  submitted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT spend_period_check CHECK (period_end >= period_start),
  CONSTRAINT spend_approved_le_reported CHECK (approved_spend_paise IS NULL OR approved_spend_paise <= reported_spend_paise)
);
CREATE INDEX IF NOT EXISTS idx_spend_reports_partner ON public.partner_spend_reports (partner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.partner_fund_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('disbursement', 'approved_spend', 'unused_returned', 'rollover', 'adjustment')),
  amount_paise BIGINT NOT NULL,
  request_id UUID REFERENCES public.partner_fund_requests(id) ON DELETE RESTRICT,
  spend_report_id UUID REFERENCES public.partner_spend_reports(id) ON DELETE RESTRICT,
  reference TEXT,
  reason TEXT NOT NULL CHECK (length(btrim(reason)) >= 5),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fund_entry_sign_check CHECK (
    (entry_type IN ('disbursement', 'approved_spend', 'unused_returned') AND amount_paise > 0) OR
    (entry_type = 'rollover' AND amount_paise >= 0) OR
    (entry_type = 'adjustment' AND amount_paise <> 0)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fund_disbursement_per_request
  ON public.partner_fund_entries (request_id) WHERE entry_type = 'disbursement';
CREATE UNIQUE INDEX IF NOT EXISTS uq_fund_spend_per_report
  ON public.partner_fund_entries (spend_report_id) WHERE entry_type = 'approved_spend';
CREATE INDEX IF NOT EXISTS idx_fund_entries_partner ON public.partner_fund_entries (partner_id, created_at DESC);
DROP TRIGGER IF EXISTS trg_partner_fund_entries_append_only ON public.partner_fund_entries;
CREATE TRIGGER trg_partner_fund_entries_append_only BEFORE UPDATE OR DELETE ON public.partner_fund_entries
  FOR EACH ROW EXECUTE FUNCTION public.block_update_delete();

-- Commission money can never be recorded in the ad-fund ledger and vice versa:
-- the tables share no columns or foreign keys, and payouts reference only
-- commission entries.

-- ----------------------------------------------------------------------------
-- Private evidence bucket (signed URLs only)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public) VALUES ('partner-evidence', 'partner-evidence', false)
  ON CONFLICT (id) DO UPDATE SET public = false;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'storage schema unavailable; create private bucket partner-evidence manually';
END $$;

-- ----------------------------------------------------------------------------
-- RLS: partners read their own rows; admins read all; writes via server only
-- ----------------------------------------------------------------------------
ALTER TABLE public.order_refund_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_commission_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_fund_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_spend_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_fund_entries ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['partner_payouts', 'partner_commission_entries', 'partner_fund_requests', 'partner_spend_reports', 'partner_fund_entries'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Partners read own %1$s" ON public.%1$I', t);
    EXECUTE format('CREATE POLICY "Partners read own %1$s" ON public.%1$I FOR SELECT TO authenticated USING (partner_id = public.current_partner_id())', t);
    EXECUTE format('DROP POLICY IF EXISTS "Admins read %1$s" ON public.%1$I', t);
    EXECUTE format('CREATE POLICY "Admins read %1$s" ON public.%1$I FOR SELECT TO authenticated USING (public.check_is_platform_admin())', t);
  END LOOP;
END $$;
DROP POLICY IF EXISTS "Admins read refund events" ON public.order_refund_events;
CREATE POLICY "Admins read refund events" ON public.order_refund_events FOR SELECT TO authenticated USING (public.check_is_platform_admin());

COMMIT;
