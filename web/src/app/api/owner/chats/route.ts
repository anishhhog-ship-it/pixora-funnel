/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { ownerDb } from '@/services/ownerData';
import { formatWhatsApp } from '@/services/marketingSource';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/owner/chats            → latest website chatbot conversations
 * GET /api/owner/chats?id=<uuid>  → one conversation's messages
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  const db = ownerDb();
  const id = req.nextUrl.searchParams.get('id') || '';
  try {
    if (id) {
      if (!UUID_RE.test(id)) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
      const [{ data: convo }, { data: messages }] = await Promise.all([
        db.from('chat_conversations').select('*').eq('id', id).maybeSingle(),
        db.from('chat_messages').select('role, content, answer_source, created_at').eq('conversation_id', id).order('id', { ascending: true }).limit(200),
      ]);
      if (!convo) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
      if (convo.needs_reply && req.nextUrl.searchParams.get('seen') === '1') {
        await db.from('chat_conversations').update({ needs_reply: false }).eq('id', id);
      }
      return NextResponse.json({ success: true, conversation: { ...convo, whatsappDisplay: formatWhatsApp(convo.whatsapp) }, messages: messages || [] });
    }

    const { data: convos, error } = await db.from('chat_conversations').select('*').order('last_message_at', { ascending: false }).limit(60);
    if (error) throw new Error(error.message);
    const ids = (convos || []).map((c: any) => c.id);
    const firstQuestion = new Map<string, string>();
    if (ids.length) {
      const { data: msgs } = await db.from('chat_messages').select('conversation_id, content, id').in('conversation_id', ids).eq('role', 'user').order('id', { ascending: true }).limit(1000);
      for (const m of msgs || []) if (!firstQuestion.has(m.conversation_id)) firstQuestion.set(m.conversation_id, m.content);
    }
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const [{ count: week }, { count: unanswered }] = await Promise.all([
      db.from('chat_conversations').select('id', { count: 'exact', head: true }).gte('started_at', since),
      db.from('chat_conversations').select('id', { count: 'exact', head: true }).eq('needs_reply', true),
    ]);
    return NextResponse.json({
      success: true,
      stats: { lastWeek: week || 0, needReply: unanswered || 0, withWhatsApp: (convos || []).filter((c: any) => c.whatsapp).length },
      conversations: (convos || []).map((c: any) => ({
        id: c.id,
        page: c.page,
        startedAt: c.started_at,
        lastMessageAt: c.last_message_at,
        messages: c.message_count,
        whatsapp: c.whatsapp,
        whatsappDisplay: formatWhatsApp(c.whatsapp),
        needsReply: c.needs_reply,
        firstQuestion: firstQuestion.get(c.id) || '',
      })),
    });
  } catch (err) {
    console.error('owner chats failed:', (err as Error)?.message);
    return NextResponse.json({ success: false, error: 'Could not load chats. Pull down to try again.' }, { status: 500 });
  }
}