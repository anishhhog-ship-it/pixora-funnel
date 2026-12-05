-- ============================================================================
-- PIXORA FUNNEL — AGENCY PARTNER PROGRAM: ATTRIBUTION & EVENTS (PHASE 3)
-- Migration: 20261201010000_partner_attribution.sql
-- Depends on: 20261201000000_partner_program_core.sql
-- ============================================================================
-- Additive and idempotent.
--   1. partner_campaigns, partner_links
--   2. referral_touches (append-only click log)
--   3. customer_attributions (one per customer account, core fields immutable)
--   4. sales_orders attribution columns (write-once partner on an order)
--   5. acquisition_events (append-only, unique event_id => idempotent writes)
-- All writes come from server routes (service role). Partners read their own
-- campaigns and links; touch/attribution/event detail is served via APIs that
-- mask customer data.
-- ============================================================================

BEGIN;

-- Generic guard for append-only tables.
CREATE OR REPLACE FUNCTION public.block_update_delete()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Campaigns and links
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  utm_campaign TEXT NOT NULL,
  meta_campaign_id TEXT,
  meta_adset_id TEXT,
  meta_ad_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'active', 'paused', 'rejected', 'ended')),
  approved_ceiling_paise BIGINT CHECK (approved_ceiling_paise IS NULL OR approved_ceiling_paise >= 0),
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (partner_id, utm_campaign)
);

CREATE TABLE IF NOT EXISTS public.partner_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  campaign_id UUID REFERENCES public.partner_campaigns(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  landing_path TEXT NOT NULL DEFAULT '/' CHECK (landing_path ~ '^/[A-Za-z0-9/_\-]*$'),
  utm_source TEXT, utm_medium TEXT, utm_content TEXT, utm_term TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_partner_links_partner ON public.partner_links (partner_id);

-- ----------------------------------------------------------------------------
-- 2. Click log (append-only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_touches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  link_id UUID REFERENCES public.partner_links(id) ON DELETE SET NULL,
  campaign_id UUID REFERENCES public.partner_campaigns(id) ON DELETE SET NULL,
  visitor_id TEXT NOT NULL,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT,
  meta_campaign_id TEXT, meta_adset_id TEXT, meta_ad_id TEXT,
  fbclid TEXT,
  landing_path TEXT,
  ip_hash TEXT,
  ua_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_referral_touches_visitor ON public.referral_touches (visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_referral_touches_partner ON public.referral_touches (partner_id, created_at DESC);
DROP TRIGGER IF EXISTS trg_referral_touches_append_only ON public.referral_touches;
CREATE TRIGGER trg_referral_touches_append_only BEFORE UPDATE OR DELETE ON public.referral_touches
  FOR EACH ROW EXECUTE FUNCTION public.block_update_delete();

-- ----------------------------------------------------------------------------
-- 3. Customer attribution (locked at registration)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_attributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE RESTRICT,
  touch_id UUID NOT NULL REFERENCES public.referral_touches(id) ON DELETE RESTRICT,
  rule TEXT NOT NULL DEFAULT 'last_eligible_click',
  registered_at TIMESTAMPTZ NOT NULL,
  attributed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  first_purchase_deadline TIMESTAMPTZ NOT NULL,
  settings_version_id UUID REFERENCES public.partner_program_settings_versions(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'eligible' CHECK (status IN ('eligible', 'ineligible', 'under_review', 'disputed')),
  status_reason TEXT,
  exception_approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  exception_reason TEXT,
  exception_deadline TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customer_attributions_partner ON public.customer_attributions (partner_id);

-- Who/what/when is permanent; only status, exception and timestamps can move.
CREATE OR REPLACE FUNCTION public.customer_attributions_lock()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Customer attributions cannot be deleted';
  END IF;
  IF NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     OR NEW.partner_id IS DISTINCT FROM OLD.partner_id
     OR NEW.touch_id IS DISTINCT FROM OLD.touch_id
     OR NEW.registered_at IS DISTINCT FROM OLD.registered_at
     OR NEW.attributed_at IS DISTINCT FROM OLD.attributed_at
     OR NEW.first_purchase_deadline IS DISTINCT FROM OLD.first_purchase_deadline THEN
    RAISE EXCEPTION 'Customer attribution identity fields are immutable';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_customer_attributions_lock ON public.customer_attributions;
CREATE TRIGGER trg_customer_attributions_lock BEFORE UPDATE OR DELETE ON public.customer_attributions
  FOR EACH ROW EXECUTE FUNCTION public.customer_attributions_lock();

-- ----------------------------------------------------------------------------
-- 4. Order attribution (one partner per order, set once)
-- ----------------------------------------------------------------------------
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS partner_id UUID REFERENCES public.partners(id) ON DELETE RESTRICT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS attribution_id UUID REFERENCES public.customer_attributions(id) ON DELETE RESTRICT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS attribution_status TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS attribution_reason TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_sales_orders_partner ON public.sales_orders (partner_id) WHERE partner_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_attribution_status_check') THEN
    ALTER TABLE public.sales_orders ADD CONSTRAINT sales_orders_attribution_status_check
      CHECK (attribution_status IS NULL OR attribution_status IN ('none', 'eligible', 'ineligible', 'under_review'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.sales_orders_partner_write_once()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.partner_id IS NOT NULL AND NEW.partner_id IS DISTINCT FROM OLD.partner_id THEN
    RAISE EXCEPTION 'An order''s partner cannot be changed once set';
  END IF;
  IF OLD.attribution_id IS NOT NULL AND NEW.attribution_id IS DISTINCT FROM OLD.attribution_id THEN
    RAISE EXCEPTION 'An order''s attribution cannot be changed once set';
  END IF;
  IF OLD.is_test AND NOT NEW.is_test THEN
    RAISE EXCEPTION 'A test order cannot be turned into a live order';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_sales_orders_partner_write_once ON public.sales_orders;
CREATE TRIGGER trg_sales_orders_partner_write_once BEFORE UPDATE ON public.sales_orders
  FOR EACH ROW EXECUTE FUNCTION public.sales_orders_partner_write_once();

-- ----------------------------------------------------------------------------
-- 5. First-party acquisition events (append-only, idempotent by event_id)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.acquisition_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'partner_landing_visit', 'signup_started', 'signup_completed', 'business_profile_created',
    'funnel_draft_created', 'funnel_preview_opened', 'checkout_started', 'payment_order_created',
    'payment_verified', 'customer_activated', 'refund_created', 'chargeback_received'
  )),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  visitor_id TEXT,
  auth_user_id UUID,
  partner_id UUID REFERENCES public.partners(id) ON DELETE RESTRICT,
  touch_id UUID REFERENCES public.referral_touches(id) ON DELETE RESTRICT,
  campaign_id UUID REFERENCES public.partner_campaigns(id) ON DELETE RESTRICT,
  business_id UUID,
  order_id UUID,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_acq_events_partner_time ON public.acquisition_events (partner_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_acq_events_type_time ON public.acquisition_events (event_type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_acq_events_user ON public.acquisition_events (auth_user_id);
DROP TRIGGER IF EXISTS trg_acquisition_events_append_only ON public.acquisition_events;
CREATE TRIGGER trg_acquisition_events_append_only BEFORE UPDATE OR DELETE ON public.acquisition_events
  FOR EACH ROW EXECUTE FUNCTION public.block_update_delete();

-- ----------------------------------------------------------------------------
-- RLS
-- ----------------------------------------------------------------------------
ALTER TABLE public.partner_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_touches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acquisition_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Partners read own campaigns" ON public.partner_campaigns;
CREATE POLICY "Partners read own campaigns" ON public.partner_campaigns
  FOR SELECT TO authenticated USING (partner_id = public.current_partner_id());
DROP POLICY IF EXISTS "Partners read own links" ON public.partner_links;
CREATE POLICY "Partners read own links" ON public.partner_links
  FOR SELECT TO authenticated USING (partner_id = public.current_partner_id());

DROP POLICY IF EXISTS "Admins read campaigns" ON public.partner_campaigns;
CREATE POLICY "Admins read campaigns" ON public.partner_campaigns FOR SELECT TO authenticated USING (public.check_is_platform_admin());
DROP POLICY IF EXISTS "Admins read links" ON public.partner_links;
CREATE POLICY "Admins read links" ON public.partner_links FOR SELECT TO authenticated USING (public.check_is_platform_admin());
DROP POLICY IF EXISTS "Admins read touches" ON public.referral_touches;
CREATE POLICY "Admins read touches" ON public.referral_touches FOR SELECT TO authenticated USING (public.check_is_platform_admin());
DROP POLICY IF EXISTS "Admins read attributions" ON public.customer_attributions;
CREATE POLICY "Admins read attributions" ON public.customer_attributions FOR SELECT TO authenticated USING (public.check_is_platform_admin());
DROP POLICY IF EXISTS "Admins read acquisition events" ON public.acquisition_events;
CREATE POLICY "Admins read acquisition events" ON public.acquisition_events FOR SELECT TO authenticated USING (public.check_is_platform_admin());

COMMIT;
