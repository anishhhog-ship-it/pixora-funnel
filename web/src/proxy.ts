import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Partner tracking entry point. Any page visited with ?partner=PX### is sent
 * through /api/track/click, which records the click server-side, sets the
 * signed first-party attribution cookies and redirects back to the clean page.
 * No database work happens here (Proxy should stay fast).
 */
export function proxy(request: NextRequest) {
  const { nextUrl } = request;
  if (request.method !== 'GET' || !nextUrl.searchParams.has('partner')) return NextResponse.next();

  const target = new URL('/api/track/click', nextUrl.origin);
  nextUrl.searchParams.forEach((value, key) => target.searchParams.append(key, value));
  target.searchParams.set('to', nextUrl.pathname);
  return NextResponse.redirect(target, 307);
}

export const config = {
  // Pages only: skip API routes, Next internals and static files.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)'],
};
