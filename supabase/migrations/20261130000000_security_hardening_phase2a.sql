-- ============================================================================
-- PIXORA FUNNEL — SECURITY HARDENING (PHASE 2A)
-- Migration: 20261130000000_security_hardening_phase2a.sql
-- ============================================================================
-- Additive and idempotent. No rows are deleted or rewritten.
--
--  1. Stop any signed-in user from calling link_client_user_account() to take
--     ownership of (and activate) any business.
--  2. Protect paid-entitlement and ownership columns on public.businesses from
--     direct browser writes (anon/authenticated roles), while the service role,
--     SECURITY DEFINER functions and platform admins keep working.
--  3. Remove "anyone can read/write/delete" policies on funnel/review session
--     tables, platform_stats and legacy orders. The app only touches these
--     through server routes that use the service role.
--  4. Stop public calls to increment_platform_stat() (it inflated metrics).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. link_client_user_account: service role only
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.link_client_user_account(uuid,uuid,text,text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.link_client_user_account(uuid, uuid, text, text) FROM PUBLIC;
    REVOKE ALL ON FUNCTION public.link_client_user_account(uuid, uuid, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.link_client_user_account(uuid, uuid, text, text) FROM authenticated;
    GRANT EXECUTE ON FUNCTION public.link_client_user_account(uuid, uuid, text, text) TO service_role;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Guard entitlement / ownership columns on businesses
-- ----------------------------------------------------------------------------
-- Privileged callers: service_role JWT, direct DB sessions (migrations, SQL
-- editor, SECURITY DEFINER functions run as their owner), and active platform
-- admins. Everyone else (anon / authenticated via PostgREST):
--   INSERT: always starts as an unpaid 24-hour trial owned by the caller.
--   UPDATE: plan_status, status, owner_id, plan_price, lifetime_slot_number are
--           kept at their old values; trial_expires_at can never be extended.
-- Protected values are silently kept instead of raising, so existing profile
-- saves from the dashboard keep working while the escalation is neutralised.
CREATE OR REPLACE FUNCTION public.guard_business_entitlement_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_claims text;
  v_is_admin boolean := false;
  v_trial_cap timestamptz;
BEGIN
  v_role := nullif(current_setting('request.jwt.claim.role', true), '');
  IF v_role IS NULL THEN
    v_claims := nullif(current_setting('request.jwt.claims', true), '');
    IF v_claims IS NOT NULL THEN
      v_role := v_claims::jsonb ->> 'role';
    END IF;
  END IF;

  -- Not an API request (no JWT role), service role, or running as a
  -- privileged database role (e.g. inside a SECURITY DEFINER function).
  IF v_role IS NULL
     OR v_role = 'service_role'
     OR current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF to_regprocedure('public.check_is_platform_admin()') IS NOT NULL THEN
    EXECUTE 'SELECT public.check_is_platform_admin()' INTO v_is_admin;
  END IF;
  IF COALESCE(v_is_admin, false) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NULL THEN
      RAISE EXCEPTION 'Sign in to create a business' USING ERRCODE = '42501';
    END IF;
    IF NEW.owner_id IS NOT NULL
       AND NEW.owner_id <> auth.uid()
       AND NOT EXISTS (
         SELECT 1 FROM public.profiles p
         WHERE p.id = NEW.owner_id AND p.auth_user_id = auth.uid()
       ) THEN
      RAISE EXCEPTION 'A business can only be created for your own account' USING ERRCODE = '42501';
    END IF;
    NEW.plan_status := 'trial';
    NEW.status := 'trial';
    NEW.lifetime_slot_number := NULL;
    NEW.trial_expires_at := LEAST(
      COALESCE(NEW.trial_expires_at, now() + interval '24 hours'),
      now() + interval '24 hours'
    );
    RETURN NEW;
  END IF;

  -- UPDATE
  NEW.owner_id := OLD.owner_id;
  NEW.plan_status := OLD.plan_status;
  NEW.status := OLD.status;
  NEW.plan_price := OLD.plan_price;
  NEW.lifetime_slot_number := OLD.lifetime_slot_number;

  IF NEW.trial_expires_at IS DISTINCT FROM OLD.trial_expires_at THEN
    IF OLD.trial_expires_at IS NULL THEN
      -- Paid rows have NULL; never let a browser re-add or move an expiry.
      -- Only a still-unpaid row with a missing expiry may be repaired, capped
      -- at 24 hours after creation.
      IF OLD.plan_status = 'trial' THEN
        v_trial_cap := COALESCE(OLD.created_at, now()) + interval '24 hours';
        NEW.trial_expires_at := LEAST(COALESCE(NEW.trial_expires_at, v_trial_cap), v_trial_cap);
      ELSE
        NEW.trial_expires_at := OLD.trial_expires_at;
      END IF;
    ELSE
      -- Allowed to shorten, never to extend.
      NEW.trial_expires_at := LEAST(COALESCE(NEW.trial_expires_at, OLD.trial_expires_at), OLD.trial_expires_at);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.businesses') IS NOT NULL
     AND (SELECT count(*) FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'businesses'
            AND column_name IN ('owner_id','plan_status','status','plan_price','lifetime_slot_number','trial_expires_at','created_at')) = 7 THEN
    DROP TRIGGER IF EXISTS trg_guard_business_entitlement_columns ON public.businesses;
    CREATE TRIGGER trg_guard_business_entitlement_columns
      BEFORE INSERT OR UPDATE ON public.businesses
      FOR EACH ROW EXECUTE FUNCTION public.guard_business_entitlement_columns();
  ELSE
    RAISE NOTICE 'businesses table is missing expected columns; entitlement guard trigger NOT installed';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Remove anonymous read/write/delete policies (server routes use service role)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.funnel_sessions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Anyone can manage funnel sessions" ON public.funnel_sessions;
    DROP POLICY IF EXISTS "Public can create and update funnel sessions" ON public.funnel_sessions;
  END IF;

  IF to_regclass('public.review_sessions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Anyone can insert review sessions" ON public.review_sessions;
    DROP POLICY IF EXISTS "Public can insert review sessions" ON public.review_sessions;
    DROP POLICY IF EXISTS "Public can select review session by id" ON public.review_sessions;
  END IF;

  IF to_regclass('public.review_suggestions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Anyone can read/write review suggestions" ON public.review_suggestions;
    DROP POLICY IF EXISTS "Public can view and select review suggestions for session" ON public.review_suggestions;
  END IF;

  IF to_regclass('public.platform_stats') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Authenticated can update platform stats" ON public.platform_stats;
  END IF;

  IF to_regclass('public.orders') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can insert orders" ON public.orders;
  END IF;

  IF to_regclass('public.order_items') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users can insert order items" ON public.order_items;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. increment_platform_stat: no public execution
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.increment_platform_stat(text,integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.increment_platform_stat(text, integer) FROM PUBLIC;
    REVOKE ALL ON FUNCTION public.increment_platform_stat(text, integer) FROM anon;
    REVOKE ALL ON FUNCTION public.increment_platform_stat(text, integer) FROM authenticated;
    GRANT EXECUTE ON FUNCTION public.increment_platform_stat(text, integer) TO service_role;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. Close remaining write holes found on the live database (2026-11-30)
-- ----------------------------------------------------------------------------
-- Any signed-in user could add themselves as a member of ANY business.
-- Memberships are created only by server routes (service role).
DROP POLICY IF EXISTS "Users can insert membership during creation" ON public.business_members;

-- Salespeople could UPDATE their own orders (e.g. payment status) from the
-- browser. Orders are written only by server routes; staff keep read access.
DO $$
BEGIN
  IF to_regclass('public.sales_orders') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Staff access sales orders" ON public.sales_orders;
    DROP POLICY IF EXISTS "Staff read sales orders" ON public.sales_orders;
    IF to_regprocedure('public.sales_current_staff_id()') IS NOT NULL AND to_regprocedure('public.sales_current_is_admin()') IS NOT NULL THEN
      CREATE POLICY "Staff read sales orders" ON public.sales_orders FOR SELECT TO authenticated
        USING ((sales_staff_id = public.sales_current_staff_id()) OR public.sales_current_is_admin() OR public.check_is_platform_admin());
    END IF;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. Tables/columns the application writes to that the live DB lacks
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level TEXT NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error', 'fatal')),
  source TEXT NOT NULL,
  message TEXT NOT NULL,
  context JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view system logs" ON public.system_logs;
CREATE POLICY "Admins can view system logs" ON public.system_logs FOR SELECT TO authenticated USING (public.check_is_platform_admin());

ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS before_state JSONB;
ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS request_ip TEXT;
ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS user_agent TEXT;

COMMIT;
