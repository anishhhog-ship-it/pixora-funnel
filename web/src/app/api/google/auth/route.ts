import { NextRequest, NextResponse } from 'next/server';
import { signOAuthState } from '@/lib/encryption';
import { authorizeBusinessRequest } from '@/services/businessAuthorization';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const businessId = searchParams.get('businessId');
    const requestedReturnUrl = searchParams.get('returnUrl') || '/dashboard/settings';
    const returnUrl = requestedReturnUrl.startsWith('/') && !requestedReturnUrl.startsWith('//')
      ? requestedReturnUrl
      : '/dashboard/settings';

    if (!businessId) {
      return NextResponse.json(
        { success: false, error: 'Missing businessId parameter for Google Business Profile connection' },
        { status: 400 }
      );
    }

    // SECURITY: only an owner/member (or platform admin) of this business may
    // start a Google connection for it. The browser fetches this route with its
    // bearer token (format=json) and then navigates to the returned authUrl.
    const wantsJson = searchParams.get('format') === 'json';
    const access = await authorizeBusinessRequest(req, businessId);
    if (!access.ok) {
      if (wantsJson) return access.response;
      const deniedUrl = new URL(returnUrl, req.nextUrl.origin);
      deniedUrl.searchParams.set('google_status', 'requires_auth');
      deniedUrl.searchParams.set('google_message', 'Sign in as the business owner to connect Google.');
      return NextResponse.redirect(deniedUrl.toString());
    }

    const clientId = process.env.GOOGLE_CLIENT_ID || '';

    if (!clientId) {
      const targetUrl = new URL(returnUrl, req.nextUrl.origin);
      targetUrl.searchParams.set('google_status', 'credentials_missing');
      targetUrl.searchParams.set('google_message', 'Server Google OAuth credentials are not configured.');
      if (wantsJson) return NextResponse.json({ success: false, redirectUrl: targetUrl.toString(), error: 'Google OAuth is not configured.' }, { status: 503 });
      return NextResponse.redirect(targetUrl.toString());
    }

    const defaultRedirect = `${req.nextUrl.origin}/api/google/callback`;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || defaultRedirect;

    // Sign the OAuth state with HMAC to prevent tampering and CSRF
    const statePayload = {
      businessId,
      userId: access.userId,
      returnUrl,
      timestamp: Date.now(),
    };
    const state = signOAuthState(statePayload);

    // Build Google OAuth 2.0 authorization URL with mandatory Business Profile management scope
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set(
      'scope',
      'https://www.googleapis.com/auth/business.manage openid email profile'
    );
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('include_granted_scopes', 'true');
    authUrl.searchParams.set('state', state);

    if (wantsJson) return NextResponse.json({ success: true, authUrl: authUrl.toString() });
    return NextResponse.redirect(authUrl.toString());
  } catch (error: any) {
    console.error('Error initiating Google OAuth:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to initiate Google OAuth' },
      { status: 500 }
    );
  }
}
