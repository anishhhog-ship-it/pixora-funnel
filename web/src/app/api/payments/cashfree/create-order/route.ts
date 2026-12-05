import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { authorizeBusinessRequest } from '@/services/businessAuthorization';
import { resolvePricingPlanSlug } from '@/config/pricing';
import { boundedText, isUuid } from '@/services/salesValidation';
import {
  CashfreeError,
  createCashfreeOrder,
  getCashfreeConfig,
  newGatewayOrderId,
  normalizeIndianPhone,
} from '@/services/cashfreeService';
import { computeCheckoutAmounts, type GstMode } from '@/services/partnerProgram/rules';
import { attributeOrder, attributionContextForUser, claimAttributionForUser, recordAcquisitionEvent, readAttributionCookies } from '@/services/partnerProgram/attribution';

export const dynamic = 'force-dynamic';

/**
 * POST /api/payments/cashfree/create-order
 * Body: { businessId, planSlug, phone, shipping?: { name, address, city, state, pincode } }
 * Creates a PENDING order (server-priced) and a Cashfree order; returns the
 * payment_session_id for the browser checkout. Nothing is unlocked here.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const planSlug = resolvePricingPlanSlug(body.planSlug);
    const phone = normalizeIndianPhone(body.phone);

    if (!isUuid(businessId)) {
      return NextResponse.json({ success: false, error: 'Choose your business before paying.' }, { status: 400 });
    }
    if (!planSlug) {
      return NextResponse.json({ success: false, error: 'Choose a valid plan.' }, { status: 400 });
    }
    if (!phone) {
      return NextResponse.json({ success: false, error: 'Enter a valid 10-digit Indian mobile number.' }, { status: 400 });
    }

    const access = await authorizeBusinessRequest(req, businessId);
    if (!access.ok) return access.response;

    const config = getCashfreeConfig();
    const db = getSupabaseAdminClient() as any;

    const [{ data: plan, error: planErr }, { data: business, error: bizErr }, { data: authUser }] = await Promise.all([
      db.from('commercial_plans')
        .select('slug, name, price_paise, is_lifetime, includes_nfc, duration_years, is_active, software_component_paise, nfc_component_paise, gst_mode, gst_rate_bps')
        .eq('slug', planSlug)
        .eq('is_active', true)
        .maybeSingle(),
      db.from('businesses').select('id, name, slug, plan_status').eq('id', businessId).maybeSingle(),
      db.auth.admin.getUserById(access.userId),
    ]);
    if (planErr || bizErr) {
      return NextResponse.json({ success: false, error: 'Could not load plan details. Please try again.' }, { status: 500 });
    }
    if (!plan || !(Number(plan.price_paise) >= 100)) {
      return NextResponse.json({ success: false, error: 'This plan is not available right now.' }, { status: 409 });
    }
    if (!business) {
      return NextResponse.json({ success: false, error: 'Business not found.' }, { status: 404 });
    }
    if (business.plan_status === 'active') {
      return NextResponse.json({ success: false, error: 'This business is already unlocked.' }, { status: 409 });
    }

    const shippingInput = body.shipping && typeof body.shipping === 'object' ? body.shipping : {};
    const shipping = {
      name: boundedText(shippingInput.name, 120),
      address: boundedText(shippingInput.address, 400),
      city: boundedText(shippingInput.city, 80),
      state: boundedText(shippingInput.state, 80),
      pincode: typeof shippingInput.pincode === 'string' && /^\d{6}$/.test(shippingInput.pincode.trim())
        ? shippingInput.pincode.trim()
        : null,
    };
    if (plan.includes_nfc && (!shipping.name || !shipping.address || shipping.address.length < 8 || !shipping.city || !shipping.state || !shipping.pincode)) {
      return NextResponse.json({
        success: false,
        error: 'Enter the full delivery address (name, address, city, state and 6-digit pincode) for your NFC card.',
      }, { status: 400 });
    }

    const email = (authUser?.user?.email || '').toLowerCase() || undefined;
    const customerName = shipping.name || authUser?.user?.user_metadata?.full_name || business.name;
    const gatewayOrderId = newGatewayOrderId();

    // Server-side price breakdown (software / NFC / GST). Stored on the order
    // so commission is always computed from what was actually charged.
    const nfcComponent = Number(plan.nfc_component_paise ?? 0);
    const pricing = computeCheckoutAmounts({
      softwareComponentPaise: Number(plan.software_component_paise ?? Number(plan.price_paise) - nfcComponent),
      nfcComponentPaise: nfcComponent,
      gstMode: (['none', 'inclusive', 'exclusive'].includes(plan.gst_mode) ? plan.gst_mode : 'none') as GstMode,
      gstRateBps: Number(plan.gst_rate_bps ?? 0),
    });
    const amountPaise = pricing.chargedPaise;

    const snapshot = {
      name: plan.name,
      slug: plan.slug,
      pricePaise: amountPaise,
      listPaise: pricing.listPaise,
      discountPaise: pricing.discountPaise,
      taxableValuePaise: pricing.taxableValuePaise,
      gstPaise: pricing.gstPaise,
      gstMode: plan.gst_mode || 'none',
      gstRateBps: Number(plan.gst_rate_bps ?? 0),
      softwareNetPaise: pricing.softwareNetPaise,
      nfcNetPaise: pricing.nfcNetPaise,
      durationYears: plan.duration_years,
      isLifetime: Boolean(plan.is_lifetime),
      includesNfc: Boolean(plan.includes_nfc),
      customerName,
      customerEmail: email || null,
      customerPhone: phone,
      ...(plan.includes_nfc ? {
        shippingAddress: shipping.address,
        shippingCity: shipping.city,
        shippingState: shipping.state,
        shippingPincode: shipping.pincode,
      } : {}),
    };

    const { data: order, error: orderErr } = await db.from('sales_orders').insert({
      order_no: gatewayOrderId,
      channel: 'self_serve',
      gateway: 'cashfree',
      gateway_order_id: gatewayOrderId,
      business_id: business.id,
      customer_id: access.userId,
      plan_slug: plan.slug,
      plan_snapshot: snapshot,
      amount_paise: amountPaise,
      payment_method: 'Online Gateway',
      payment_status: 'PENDING',
      conversion_status: 'pending',
      idempotency_key: `cashfree:${gatewayOrderId}`,
      // Sandbox payments are never commissionable.
      is_test: config.mode !== 'production',
    }).select('id').single();
    if (orderErr || !order) {
      console.error('Cashfree order row insert failed:', orderErr?.message);
      return NextResponse.json({ success: false, error: 'Could not start the payment. Please try again.' }, { status: 500 });
    }

    // Partner attribution comes from the customer's locked record in the DB.
    try {
      if (authUser?.user) await claimAttributionForUser(req, authUser.user);
      await attributeOrder(db, { orderId: order.id, userId: access.userId, businessId: business.id });
      const ctx = await attributionContextForUser(db, access.userId);
      await recordAcquisitionEvent({
        eventId: `payment_order_created:${order.id}`,
        type: 'payment_order_created',
        visitorId: readAttributionCookies(req).visitorId,
        authUserId: access.userId,
        partnerId: ctx.partnerId,
        touchId: ctx.touchId,
        campaignId: ctx.campaignId,
        businessId: business.id,
        orderId: order.id,
        properties: { plan: plan.slug, amountPaise, isTest: config.mode !== 'production' },
      }, db);
    } catch (attrErr) {
      console.warn('order attribution failed (order continues):', (attrErr as Error)?.message);
    }

    const origin = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, '');
    const returnUrl = `${origin}/payment/return?order_id=${gatewayOrderId}`;
    const notifyUrl = origin.startsWith('https://') ? `${origin}/api/payments/cashfree/webhook` : undefined;

    try {
      const cfOrder = await createCashfreeOrder(config, {
        orderId: gatewayOrderId,
        amountPaise,
        customerId: access.userId.replace(/-/g, ''),
        customerPhone: phone,
        customerEmail: email,
        customerName,
        returnUrl,
        notifyUrl,
        note: `${plan.name} — ${business.name}`,
        tags: { business_id: business.id, plan: plan.slug },
      });
      if (!cfOrder.payment_session_id) throw new CashfreeError('Payment gateway did not return a session.', 502);

      await db.from('sales_orders').update({
        gateway_cf_order_id: cfOrder.cf_order_id != null ? String(cfOrder.cf_order_id) : null,
        gateway_status: cfOrder.order_status,
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);

      return NextResponse.json({
        success: true,
        orderId: gatewayOrderId,
        paymentSessionId: cfOrder.payment_session_id,
        mode: config.mode,
        amountPaise,
        planName: plan.name,
      });
    } catch (gatewayErr) {
      await db.from('sales_orders').update({
        payment_status: 'CANCELLED',
        verification_reason: `Gateway order creation failed: ${(gatewayErr as Error).message}`.slice(0, 500),
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);
      throw gatewayErr;
    }
  } catch (err) {
    if (err instanceof CashfreeError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error('create-order error:', err);
    return NextResponse.json({ success: false, error: 'Could not start the payment. Please try again.' }, { status: 500 });
  }
}
