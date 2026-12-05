import { NextResponse } from 'next/server';
import { publicPixelId } from '@/services/metaConnection';

export const dynamic = 'force-dynamic';

/**
 * GET /api/track/config → { pixelId }
 * The public Meta Pixel ID for the website (set in the owner app or in hosting
 * settings). No secrets. Cached briefly at the edge.
 */
export async function GET() {
  const pixelId = await publicPixelId().catch(() => '');
  return NextResponse.json(
    { pixelId: pixelId || null },
    { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' } },
  );
}
