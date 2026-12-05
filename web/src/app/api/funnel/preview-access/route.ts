import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { authorizeBusinessRequest } from '@/services/businessAuthorization';

export const dynamic = 'force-dynamic';

/**
 * GET /api/funnel/preview-access?slug=…
 * Says whether the signed-in user may see the unpublished preview of this
 * review page (owner, team member or platform admin). Anyone else gets
 * { owner: false }, so the answer never reveals more than the public page.
 */
export async function GET(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get('slug') || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) return NextResponse.json({ owner: false }, { status: 400 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generated types do not cover every column used here
  const db = getSupabaseAdminClient() as any;
  const { data: business } = await db.from('businesses').select('id').eq('slug', slug).maybeSingle();
  if (!business?.id) return NextResponse.json({ owner: false });

  const access = await authorizeBusinessRequest(req, business.id);
  return NextResponse.json({ owner: access.ok }, { headers: { 'Cache-Control': 'private, no-store' } });
}
