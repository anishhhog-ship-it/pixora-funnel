import { NextRequest, NextResponse } from 'next/server';
import { requireSalesSession, salesDb, databaseFailure, boundedText, isUuid } from '@/services/salesServer';
import {
  canResetExistingClient,
  findAuthUserByEmail,
  salesCanManageBusiness,
} from '@/services/clientAccountService';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://funnel.pixoraautomations.com';

/**
 * POST /api/sales/users
 * Lets sales staff generate or reset the login for a client of a business they
 * are responsible for, and link that login to the business.
 *
 * SECURITY rules (server-enforced):
 * - businessId is required; salespeople may only use businesses they demoed or sold.
 * - Never resets the password of an admin/staff account or of a user linked to
 *   a different business.
 * - Only admins/sales managers may hand a business that already has a different
 *   owner to a new login.
 */
export async function POST(req: NextRequest) {
  const access = await requireSalesSession(req);
  if ('response' in access) return access.response;
  const { session } = access;

  try {
    const body = await req.json();
    const email = boundedText(body.email, 320)?.toLowerCase().trim();
    const password = boundedText(body.password, 120);
    const fullName = boundedText(body.fullName, 160) || 'Business Owner';
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Valid client email address is required' }, { status: 400 });
    }
    if (!password || password.length < 8) {
      return NextResponse.json({ success: false, error: 'Password must be at least 8 characters' }, { status: 400 });
    }
    if (!businessId || !isUuid(businessId)) {
      return NextResponse.json({ success: false, error: 'A valid business is required' }, { status: 400 });
    }

    const db = salesDb();

    const { data: biz, error: bizErr } = await db
      .from('businesses')
      .select('id,slug,owner_id,plan_status')
      .eq('id', businessId)
      .maybeSingle();
    if (bizErr) return databaseFailure('Unable to load business');
    if (!biz) return NextResponse.json({ success: false, error: 'Business not found' }, { status: 404 });

    if (!(await salesCanManageBusiness(db, session, businessId))) {
      return NextResponse.json({ success: false, error: 'You can only create logins for businesses you demoed or sold.' }, { status: 403 });
    }

    // 1. Find or create the auth user, refusing unsafe password resets.
    let authUserId: string;
    const existingUser = await findAuthUserByEmail(db, email);

    if (existingUser) {
      const decision = await canResetExistingClient(db, existingUser, businessId);
      if (!decision.allowed) {
        return NextResponse.json({ success: false, error: decision.reason }, { status: 409 });
      }
      authUserId = existingUser.id;
      const { error: updateErr } = await db.auth.admin.updateUserById(authUserId, {
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role: 'business_owner' },
      });
      if (updateErr) {
        console.error('Failed to update client password:', updateErr);
        return databaseFailure('Failed to update user password');
      }
    } else {
      const { data: newUser, error: createErr } = await db.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role: 'business_owner' },
      });
      if (createErr || !newUser.user) {
        console.error('Failed to create auth user:', createErr);
        return databaseFailure(createErr?.message || 'Failed to generate user account');
      }
      authUserId = newUser.user.id;
    }

    // Business already owned by someone else: only managers/admins may reassign.
    const ownerIds = new Set<string>([authUserId]);
    const { data: ownProfiles } = await db.from('profiles').select('id').eq('auth_user_id', authUserId);
    for (const p of ownProfiles || []) if (p?.id) ownerIds.add(p.id);
    if (biz.owner_id && !ownerIds.has(biz.owner_id) && session.role === 'salesperson') {
      return NextResponse.json({
        success: false,
        error: 'This business already has an owner login. Ask a sales manager to change it.',
      }, { status: 403 });
    }

    // 2. Link business to user. Activation only follows a verified payment.
    const { data: paidOrder } = await db
      .from('sales_orders')
      .select('id')
      .eq('business_id', businessId)
      .eq('payment_status', 'VERIFIED')
      .limit(1)
      .maybeSingle();
    const canActivate = biz.plan_status === 'active' || Boolean(paidOrder);

    const { error: linkErr } = await db.from('businesses').update({
      owner_id: authUserId,
      email,
      ...(canActivate ? { status: 'active', plan_status: 'active', trial_expires_at: null } : {}),
      updated_at: new Date().toISOString(),
    }).eq('id', businessId);
    if (linkErr) {
      console.error('Failed to link business owner:', linkErr);
      return databaseFailure('Failed to link the login to this business');
    }

    const { error: memberErr } = await db.from('business_members').upsert(
      { business_id: businessId, user_id: authUserId, role: 'owner', updated_at: new Date().toISOString() },
      { onConflict: 'business_id,user_id' },
    );
    if (memberErr) console.warn('business_members upsert warning:', memberErr.message);

    await db.from('sales_orders').update({ customer_id: authUserId }).eq('business_id', businessId);

    // 3. Audit log (never logs the password).
    await db.from('sales_audit_logs').insert({
      staff_id: session.staffId,
      staff_email: session.email,
      action: existingUser ? 'CLIENT_PASSWORD_RESET' : 'CLIENT_CREDENTIALS_GENERATED',
      target_type: 'auth_users',
      target_id: authUserId,
      details: { email, businessId, businessSlug: biz.slug },
    });

    return NextResponse.json({
      success: true,
      message: existingUser ? 'Client password reset' : 'Client login created',
      credentials: {
        email,
        password,
        loginUrl: `${APP_URL}/login`,
        authUserId,
        businessId,
        businessSlug: biz.slug,
      },
    });
  } catch (err: any) {
    console.error('User generation error:', err);
    return databaseFailure('Failed to generate client user account');
  }
}
