-- ============================================================================
-- PIXORA FUNNEL — CASHFREE SELF-SERVE PAYMENTS
-- Migration: 20261130010000_cashfree_payments.sql
-- ============================================================================
-- Additive and idempotent. Reuses public.sales_orders as the single order and
-- payment record (sales-recorded and self-serve online orders alike).
--
--  1. Gateway columns on sales_orders (+ unique gateway order id).
--  2. activate_paid_sales_order(): the ONLY path that unlocks a business after
--     an online payment. Row-locked and idempotent: calling it twice for the
--     same order never double-activates, double-counts or duplicates NFC orders.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Gateway columns
-- ----------------------------------------------------------------------------
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'sales';
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS gateway TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS gateway_order_id TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS gateway_cf_order_id TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS gateway_payment_id TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS gateway_status TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS gateway_last_checked_at TIMESTAMPTZ;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS verification_reason TEXT;
ALTER TABLE public.sales_orders ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_channel_check') THEN
    ALTER TABLE public.sales_orders
      ADD CONSTRAINT sales_orders_channel_check CHECK (channel IN ('sales', 'self_serve'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_orders_gateway_check') THEN
    ALTER TABLE public.sales_orders
      ADD CONSTRAINT sales_orders_gateway_check CHECK (gateway IS NULL OR gateway IN ('cashfree'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_orders_gateway_order
  ON public.sales_orders (gateway, gateway_order_id)
  WHERE gateway_order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sales_orders_business ON public.sales_orders (business_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_customer ON public.sales_orders (customer_id);

-- Webhook deduplication log (used by the Cashfree webhook route).
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT UNIQUE NOT NULL,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed', 'ignored')),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read webhook events" ON public.webhook_events;
CREATE POLICY "Admins read webhook events" ON public.webhook_events FOR SELECT TO authenticated USING (public.check_is_platform_admin());

-- Owners can read their own business's orders (dashboard order history).
DO $$
BEGIN
  IF to_regprocedure('public.check_is_business_member(uuid)') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'sales_orders'
         AND policyname = 'Business members view own orders'
     ) THEN
    CREATE POLICY "Business members view own orders" ON public.sales_orders
      FOR SELECT TO authenticated
      USING (business_id IS NOT NULL AND public.check_is_business_member(business_id));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Idempotent activation after a verified payment
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.activate_paid_sales_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.sales_orders%ROWTYPE;
  v_business public.businesses%ROWTYPE;
  v_snapshot jsonb;
  v_is_lifetime boolean;
  v_includes_nfc boolean;
  v_expires timestamptz;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_order FROM public.sales_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  -- Already done: return the same answer, change nothing.
  IF v_order.conversion_status = 'converted' THEN
    RETURN jsonb_build_object('status', 'already_active', 'order_id', v_order.id, 'business_id', v_order.business_id);
  END IF;

  IF v_order.payment_status <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Order payment is not verified (status %)', v_order.payment_status;
  END IF;
  IF v_order.business_id IS NULL THEN
    RAISE EXCEPTION 'Order has no business';
  END IF;

  SELECT * INTO v_business FROM public.businesses WHERE id = v_order.business_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found';
  END IF;

  v_snapshot := COALESCE(v_order.plan_snapshot, '{}'::jsonb);
  v_is_lifetime := COALESCE((v_snapshot ->> 'isLifetime')::boolean, true);
  v_includes_nfc := COALESCE((v_snapshot ->> 'includesNfc')::boolean, false);
  v_expires := CASE
    WHEN v_is_lifetime THEN NULL
    ELSE v_now + make_interval(years => GREATEST(1, COALESCE((v_snapshot ->> 'durationYears')::integer, 1)))
  END;

  UPDATE public.businesses
     SET status = 'active', plan_status = 'active', trial_expires_at = NULL, updated_at = v_now
   WHERE id = v_business.id;

  UPDATE public.funnels SET status = 'active', updated_at = v_now WHERE business_id = v_business.id;
  UPDATE public.qr_codes SET status = 'active', updated_at = v_now WHERE business_id = v_business.id;

  IF to_regclass('public.trials') IS NOT NULL THEN
    UPDATE public.trials SET status = 'cancelled' WHERE business_id = v_business.id AND status = 'active';
  END IF;

  -- Two subscription layouts exist in the wild; write whichever this DB has.
  IF to_regclass('public.subscriptions') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'subscriptions' AND column_name = 'current_period_start') THEN
    UPDATE public.subscriptions
       SET status = 'active', plan_slug = v_order.plan_slug,
           current_period_start = COALESCE(current_period_start, v_now),
           current_period_end = v_expires, cancel_at_period_end = false, updated_at = v_now
     WHERE business_id = v_business.id;
    IF NOT FOUND THEN
      INSERT INTO public.subscriptions (business_id, plan_slug, status, current_period_start, current_period_end, cancel_at_period_end)
      VALUES (v_business.id, v_order.plan_slug, 'active', v_now, v_expires, false);
    END IF;
  ELSIF to_regclass('public.subscriptions') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'subscriptions' AND column_name = 'is_lifetime') THEN
    EXECUTE 'UPDATE public.subscriptions SET status = ''active'', is_lifetime = $1, starts_at = COALESCE(starts_at, $2), expires_at = $3, payment_reference = $4, payment_amount_inr = $5, updated_at = $2 WHERE business_id = $6'
      USING v_is_lifetime, v_now, v_expires, COALESCE(v_order.gateway_payment_id, v_order.transaction_reference, v_order.order_no), v_order.amount_paise / 100.0, v_business.id;
  END IF;

  IF v_includes_nfc AND NOT EXISTS (SELECT 1 FROM public.nfc_orders WHERE sales_order_id = v_order.id) THEN
    INSERT INTO public.nfc_orders (
      sales_order_id, business_id, recipient_name, shipping_address, city, state, pincode, contact_phone, notes
    ) VALUES (
      v_order.id, v_business.id,
      COALESCE(NULLIF(v_snapshot ->> 'customerName', ''), v_business.name),
      COALESCE(NULLIF(v_snapshot ->> 'shippingAddress', ''), 'Address pending'),
      COALESCE(NULLIF(v_snapshot ->> 'shippingCity', ''), COALESCE(v_business.city, 'Pending')),
      COALESCE(NULLIF(v_snapshot ->> 'shippingState', ''), 'Pending'),
      COALESCE(NULLIF(v_snapshot ->> 'shippingPincode', ''), '000000'),
      COALESCE(NULLIF(v_snapshot ->> 'customerPhone', ''), COALESCE(v_business.phone, 'Pending')),
      CASE WHEN COALESCE(v_snapshot ->> 'shippingAddress', '') = ''
           THEN 'Shipping details missing at checkout — contact customer' ELSE NULL END
    );
  END IF;

  UPDATE public.sales_demos SET status = 'converted', updated_at = v_now
   WHERE business_id = v_business.id AND status <> 'converted';

  UPDATE public.sales_orders
     SET conversion_status = 'converted', converted_at = v_now, activated_at = v_now, updated_at = v_now
   WHERE id = v_order.id;

  INSERT INTO public.sales_audit_logs (staff_id, staff_email, action, target_type, target_id, details)
  VALUES (NULL, 'system:payments', 'ORDER_PAID_ACTIVATED', 'sales_orders', v_order.id::text,
          jsonb_build_object('business_id', v_business.id, 'order_no', v_order.order_no,
                             'gateway', v_order.gateway, 'gateway_payment_id', v_order.gateway_payment_id,
                             'amount_paise', v_order.amount_paise, 'channel', v_order.channel));

  RETURN jsonb_build_object('status', 'activated', 'order_id', v_order.id, 'business_id', v_business.id, 'slug', v_business.slug);
END;
$$;

REVOKE ALL ON FUNCTION public.activate_paid_sales_order(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.activate_paid_sales_order(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.activate_paid_sales_order(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.activate_paid_sales_order(uuid) TO service_role;

COMMIT;
