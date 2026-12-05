import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { ownerDb, profitFor } from '@/services/ownerData';
import { istDay, rangeBounds } from '@/services/ownerFinance';
import { SOURCE_LABEL, type TrafficSource } from '@/services/marketingSource';

export const dynamic = 'force-dynamic';

/**
 * GET /api/owner/sales?range=30d
 * Every paid sale in the range with its margin broken down, plus the
 * profit summary (revenue, each cost, net profit). Super admin only.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  try {
    const db = ownerDb();
    const r = rangeBounds(req.nextUrl.searchParams.get('range') || '30d');
    const { sales, summary, settings } = await profitFor(db, r.from, r.to, istDay(r.from), istDay(new Date(r.to.getTime() - 1)), r.days);
    const { perSale, ...totals } = summary;
    const byId = new Map(perSale.map((m) => [m.id, m]));
    return NextResponse.json({
      success: true,
      range: { key: r.key, days: r.days },
      settings,
      totals,
      sales: sales.map((sale) => ({
        id: sale.id,
        orderNo: sale.orderNo,
        business: sale.businessName,
        city: sale.city,
        plan: /nfc/i.test(sale.planSlug || '') ? 'Software + NFC' : 'Software',
        channel: sale.channel === 'sales' ? 'Sales team' : 'Website',
        paidOnline: sale.gateway === 'cashfree',
        source: sale.source,
        sourceLabel: SOURCE_LABEL[sale.source as TrafficSource] || (sale.source === 'sales_team' ? 'Sales team' : 'Direct'),
        paidAt: sale.paidAt,
        ...byId.get(sale.id),
      })),
    });
  } catch (err) {
    console.error('owner sales failed:', (err as Error)?.message);
    return NextResponse.json({ success: false, error: 'Could not load sales. Pull down to try again.' }, { status: 500 });
  }
}
