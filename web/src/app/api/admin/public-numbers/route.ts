import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';
import { validatePublicNumbers } from '@/services/publicNumbersRules';

export const dynamic = 'force-dynamic';

const COLUMNS = 'live_funnels, reviews_delivered, ranked_first_count, ranked_first_search, ranked_first_checked_on, updated_at';

type Row = {
  live_funnels: number | null;
  reviews_delivered: number | null;
  ranked_first_count: number | null;
  ranked_first_search: string | null;
  ranked_first_checked_on: string | null;
  updated_at: string | null;
};

function toResponse(row: Row | null) {
  return {
    liveFunnels: row?.live_funnels ?? 0,
    reviewsDelivered: row?.reviews_delivered ?? 0,
    rankedFirstCount: row?.ranked_first_count ?? null,
    rankedFirstSearch: row?.ranked_first_search ?? null,
    rankedFirstCheckedOn: row?.ranked_first_checked_on ?? null,
    updatedAt: row?.updated_at ?? null,
  };
}

/** GET — the numbers shown in the home page "Live numbers" section. */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ranking columns are newer than the generated DB types
  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db.from('platform_stats').select(COLUMNS).eq('id', 1).maybeSingle();
  if (error) return NextResponse.json({ success: false, error: 'Could not load the home page numbers.' }, { status: 500 });
  return NextResponse.json({ success: true, numbers: toResponse(data) });
}

/** PUT — replace the home page numbers (super admin, reason required, audited). */
export async function PUT(req: NextRequest) {
  const guard = await requireAdmin(req, { superAdminOnly: true });
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const reason = requireReason(body?.reason);
  if (!reason) return NextResponse.json({ success: false, error: 'Add a reason of at least 5 characters, such as where the numbers come from.' }, { status: 400 });

  const { value, errors } = validatePublicNumbers(body);
  if (!value) return NextResponse.json({ success: false, error: errors.join(' ') }, { status: 400 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ranking columns are newer than the generated DB types
  const db = getSupabaseAdminClient() as any;
  const { data: before, error: readError } = await db.from('platform_stats').select(COLUMNS).eq('id', 1).maybeSingle();
  if (readError) return NextResponse.json({ success: false, error: 'Could not load the current numbers.' }, { status: 500 });

  const update = {
    live_funnels: value.liveFunnels,
    reviews_delivered: value.reviewsDelivered,
    ranked_first_count: value.rankedFirstCount,
    ranked_first_search: value.rankedFirstSearch,
    ranked_first_checked_on: value.rankedFirstCheckedOn,
    updated_at: new Date().toISOString(),
  };

  // Audit first so an unaudited change can never land (fail closed).
  try {
    await writeAdminAudit(guard.admin, {
      action: 'public_numbers.update',
      entityType: 'platform_stats',
      entityId: '1',
      before: toResponse(before),
      after: value,
      reason,
    }, req);
  } catch {
    return NextResponse.json({ success: false, error: 'Could not record the audit log, so nothing was changed.' }, { status: 500 });
  }

  const query = before
    ? db.from('platform_stats').update(update).eq('id', 1).select(COLUMNS).single()
    : db.from('platform_stats').insert({ id: 1, ...update }).select(COLUMNS).single();
  const { data, error } = await query;
  if (error) return NextResponse.json({ success: false, error: 'Could not save the numbers.' }, { status: 500 });

  revalidatePath('/');
  return NextResponse.json({ success: true, numbers: toResponse(data) });
}
