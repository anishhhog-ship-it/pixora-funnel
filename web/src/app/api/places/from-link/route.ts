import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/services/businessAuthorization';
import { readGoogleMapsLink } from '@/services/googleMapsLinkReader';

export const dynamic = 'force-dynamic';

/**
 * POST /api/places/from-link  { link }
 * Reads the business behind a Google Maps share link: its name, Google place
 * ID (for the review link) and city. Free: no paid Google API is called.
 */
export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') {
    return NextResponse.json({ success: false, error: 'Not allowed.' }, { status: 403 });
  }
  const signedIn = await requireSignedInUser(req);
  if (!signedIn.ok) return signedIn.response;

  const body = await req.json().catch(() => null);
  const result = await readGoogleMapsLink(typeof body?.link === 'string' ? body.link : '');
  if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: result.status });
  return NextResponse.json({ success: true, place: result.listing });
}
