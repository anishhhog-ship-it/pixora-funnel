-- ============================================================================
-- PIXORA FUNNEL — AGENCY PARTNER PROGRAM: CORE (PHASE 1)
-- Migration: 20261201000000_partner_program_core.sql
-- ============================================================================
-- Additive and idempotent. Creates:
--   1. Price components on commercial_plans (software vs NFC, GST mode).
--   2. partners + partner_members (agency identity, invite-by-email login).
--   3. partner_program_settings_versions (effective-dated, audited rules).
--   4. RLS: partner members read only their own agency; admins read all;
--      all writes go through server routes (service role).
-- Ledgers, attribution and events come in later phase migrations.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Plan price components (all amounts in paise)
-- ----------------------------------------------------------------------------
-- price_paise stays the list price. Components split it into the
-- commissionable software part and the non-commissionable NFC/fulfilment part.
--   gst_mode 'none'      : no GST charged
--   gst_mode 'inclusive' : price_paise already includes GST at gst_rate_bps
--   gst_mode 'exclusive' : GST at gst_rate_bps is added on top at checkout
ALTER TABLE public.commercial_plans ADD COLUMN IF NOT EXISTS software_component_paise BIGINT;
ALTER TABLE public.commercial_plans ADD COLUMN IF NOT EXISTS nfc_component_paise BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.commercial_plans ADD COLUMN IF NOT EXISTS gst_mode TEXT NOT NULL DEFAULT 'none';
ALTER TABLE public.commercial_plans ADD COLUMN IF NOT EXISTS gst_rate_bps INTEGER NOT NULL DEFAULT 0;

UPDATE public.commercial_plans SET software_component_paise = 259900, nfc_component_paise = 0
 WHERE slug = 'lifetime_software' AND software_component_paise IS NULL;
UPDATE public.commercial_plans SET software_component_paise = 259900, nfc_component_paise = 40000
 WHERE slug = 'lifetime_software_nfc' AND software_component_paise IS NULL;
UPDATE public.commercial_plans SET software_component_paise = price_paise - nfc_component_paise
 WHERE software_component_paise IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commercial_plans_gst_mode_check') THEN
    ALTER TABLE public.commercial_plans ADD CONSTRAINT commercial_plans_gst_mode_check
      CHECK (gst_mode IN ('none', 'inclusive', 'exclusive'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commercial_plans_gst_rate_check') THEN
    ALTER TABLE public.commercial_plans ADD CONSTRAINT commercial_plans_gst_rate_check
      CHECK (gst_rate_bps BETWEEN 0 AND 10000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commercial_plans_components_check') THEN
    ALTER TABLE public.commercial_plans ADD CONSTRAINT commercial_plans_components_check
      CHECK (software_component_paise IS NOT NULL
             AND software_component_paise >= 0 AND nfc_component_paise >= 0
             AND software_component_paise + nfc_component_paise = price_paise);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Partners (agencies) and their members
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^PX[0-9]{3,6}$'),
  legal_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  contact_name TEXT,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  city TEXT,
  status TEXT NOT NULL DEFAULT 'applied'
    CHECK (status IN ('applied', 'approved', 'active', 'paused', 'suspended', 'terminated')),
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  funding_status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (funding_status IN ('not_started', 'active', 'on_hold', 'paused')),
  compliance_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (compliance_status IN ('pending', 'compliant', 'warning', 'non_compliant')),
  meta_business_id TEXT,
  meta_ad_account_id TEXT,
  -- Tax & payout identity (sensitive; partners see their own, admins all)
  pan TEXT,
  gst_registered BOOLEAN NOT NULL DEFAULT false,
  gstin TEXT,
  bank_account_holder TEXT,
  bank_ifsc TEXT,
  bank_account_last4 TEXT,
  bank_account_encrypted TEXT,
  bank_verified BOOLEAN NOT NULL DEFAULT false,
  -- Per-agency overrides (NULL = use program settings)
  max_outstanding_fund_paise BIGINT CHECK (max_outstanding_fund_paise IS NULL OR max_outstanding_fund_paise >= 0),
  max_allowed_cpa_paise BIGINT CHECK (max_allowed_cpa_paise IS NULL OR max_allowed_cpa_paise >= 0),
  campaign_ceiling_paise BIGINT CHECK (campaign_ceiling_paise IS NULL OR campaign_ceiling_paise >= 0),
  notes TEXT,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT partners_gstin_when_registered CHECK (NOT gst_registered OR gstin IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_partners_status ON public.partners (status);

-- The partner code is a permanent public identifier used in tracking links.
CREATE OR REPLACE FUNCTION public.partners_code_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.code IS DISTINCT FROM OLD.code THEN
    RAISE EXCEPTION 'Partner code cannot be changed';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_partners_code_immutable ON public.partners;
CREATE TRIGGER trg_partners_code_immutable BEFORE UPDATE ON public.partners
  FOR EACH ROW EXECUTE FUNCTION public.partners_code_immutable();

CREATE TABLE IF NOT EXISTS public.partner_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_members_user ON public.partner_members (auth_user_id) WHERE auth_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_partner_members_email ON public.partner_members (partner_id, lower(email));

-- ----------------------------------------------------------------------------
-- 3. Versioned program settings (effective-dated, never edited in place)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_program_settings_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  effective_from TIMESTAMPTZ NOT NULL,
  config JSONB NOT NULL,
  reason TEXT NOT NULL CHECK (length(btrim(reason)) >= 3),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_partner_settings_effective ON public.partner_program_settings_versions (effective_from DESC);

CREATE OR REPLACE FUNCTION public.partner_settings_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Partner program settings are append-only; add a new version instead';
END;
$$;
DROP TRIGGER IF EXISTS trg_partner_settings_append_only ON public.partner_program_settings_versions;
CREATE TRIGGER trg_partner_settings_append_only BEFORE UPDATE OR DELETE ON public.partner_program_settings_versions
  FOR EACH ROW EXECUTE FUNCTION public.partner_settings_append_only();

-- Initial version (decided 2026-11-30). Tax rates are intentionally unset:
-- the company's CA must configure them before the first payout.
INSERT INTO public.partner_program_settings_versions (effective_from, config, reason)
SELECT now(), '{
  "commissionTiers": [
    {"fromSale": 1,  "toSale": 20,   "rateBps": 1000},
    {"fromSale": 21, "toSale": 50,   "rateBps": 1200},
    {"fromSale": 51, "toSale": null, "rateBps": 1500}
  ],
  "tierResetPeriod": "calendar_month",
  "timezone": "Asia/Kolkata",
  "attributionWindowDays": 30,
  "firstPurchaseWindowDays": 30,
  "commissionHoldDays": 14,
  "customerRefundPeriodDays": 0,
  "initialAdFundPaise": 100000,
  "trancheAdFundPaise": 100000,
  "maxOutstandingAdFundPaise": 200000,
  "maxAllowedCpaPaise": null,
  "payoutDayOfMonth": 15,
  "tax": {
    "gstOnCommissionRateBps": null,
    "tdsRateBps": null,
    "tdsAnnualThresholdPaise": null,
    "tdsProvision": null,
    "reviewedByCa": false
  }
}'::jsonb, 'Initial Agency Growth Partner Program rules (business decision 2026-11-30)'
WHERE NOT EXISTS (SELECT 1 FROM public.partner_program_settings_versions);

-- ----------------------------------------------------------------------------
-- 4. RLS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_partner_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT pm.partner_id FROM public.partner_members pm
  WHERE pm.auth_user_id = auth.uid() AND pm.status = 'active'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.current_partner_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_partner_id() TO authenticated, service_role;

ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_program_settings_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Partner members read own partner" ON public.partners;
CREATE POLICY "Partner members read own partner" ON public.partners
  FOR SELECT TO authenticated USING (id = public.current_partner_id());

DROP POLICY IF EXISTS "Admins read partners" ON public.partners;
CREATE POLICY "Admins read partners" ON public.partners
  FOR SELECT TO authenticated USING (public.check_is_platform_admin());

DROP POLICY IF EXISTS "Partner members read own team" ON public.partner_members;
CREATE POLICY "Partner members read own team" ON public.partner_members
  FOR SELECT TO authenticated USING (partner_id = public.current_partner_id());

DROP POLICY IF EXISTS "Admins read partner members" ON public.partner_members;
CREATE POLICY "Admins read partner members" ON public.partner_members
  FOR SELECT TO authenticated USING (public.check_is_platform_admin());

DROP POLICY IF EXISTS "Admins read partner settings" ON public.partner_program_settings_versions;
CREATE POLICY "Admins read partner settings" ON public.partner_program_settings_versions
  FOR SELECT TO authenticated USING (public.check_is_platform_admin());

-- No INSERT/UPDATE/DELETE policies: browser roles cannot write these tables.

COMMIT;
