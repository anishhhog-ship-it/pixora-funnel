import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';

export const dynamic = 'force-dynamic';

/** GET /api/owner/me — lets the owner app check the signed-in account is the super admin. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ success: true, email: auth.admin.email, role: auth.admin.role });
}
