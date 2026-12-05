-- Free preview: new self-serve businesses start as an unpublished draft.
--
-- Before: an owner-created business was forced to plan_status 'trial' with a
-- 24-hour expiry and was live for customers during that window.
-- After: it is forced to plan_status 'draft' with no expiry. The public page
-- shows "not live yet" to customers and a preview to the signed-in owner.
-- Paying (activate_paid_sales_order) sets plan_status 'active', unchanged.
--
-- Only the INSERT branch changes. The UPDATE branch still stops owners from
-- changing owner_id, plan_status, status, plan_price, lifetime_slot_number or
-- extending trial_expires_at. Service-role inserts (sales demos, server
-- provisioning) are untouched and keep setting their own status.
-- Existing rows are not modified.

CREATE OR REPLACE FUNCTION public.guard_business_entitlement_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
    -- Free preview: unpublished until paid, no time limit.
    NEW.plan_status := 'draft';
    NEW.status := 'draft';
    NEW.lifetime_slot_number := NULL;
    NEW.trial_expires_at := NULL;
    RETURN NEW;
  END IF;

  NEW.owner_id := OLD.owner_id;
  NEW.plan_status := OLD.plan_status;
  NEW.status := OLD.status;
  NEW.plan_price := OLD.plan_price;
  NEW.lifetime_slot_number := OLD.lifetime_slot_number;

  IF NEW.trial_expires_at IS DISTINCT FROM OLD.trial_expires_at THEN
    IF OLD.trial_expires_at IS NULL THEN
      IF OLD.plan_status = 'trial' THEN
        v_trial_cap := COALESCE(OLD.created_at, now()) + interval '24 hours';
        NEW.trial_expires_at := LEAST(COALESCE(NEW.trial_expires_at, v_trial_cap), v_trial_cap);
      ELSE
        NEW.trial_expires_at := OLD.trial_expires_at;
      END IF;
    ELSE
      NEW.trial_expires_at := LEAST(COALESCE(NEW.trial_expires_at, OLD.trial_expires_at), OLD.trial_expires_at);
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
