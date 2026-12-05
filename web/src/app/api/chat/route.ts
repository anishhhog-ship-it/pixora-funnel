/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { answerFromKnowledge, findPhoneInMessage } from '@/services/chatbot';
import { aiAnswer, aiSaysUnsure, type ChatTurn } from '@/services/chatAi';
import { LEAD_SAVED_ANSWER, ACT } from '@/data/chatKnowledge';
import { MARKETING_VISITOR_COOKIE, readMarketingVisitorId } from '@/services/marketingAttribution';
import { alertOwners } from '@/services/ownerAlerts';
import { formatWhatsApp } from '@/services/marketingSource';

export const dynamic = 'force-dynamic';

type Db = any;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PER_HOUR = 40;

/**
 * POST /api/chat { conversationId?, message, page? }
 * Website chatbot. Answers from the built-in knowledge base (free, instant);
 * when a free AI key is set and the question isn't a clear match, the AI
 * answers using the same facts. A WhatsApp number typed in the chat is saved
 * for the owner app. Every message is kept so the owner can read them.
 */
export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return NextResponse.json({ success: false }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const message = typeof body.message === 'string' ? body.message.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
  if (!message) return NextResponse.json({ success: false, error: 'Type a question.' }, { status: 400 });
  const page = typeof body.page === 'string' && body.page.startsWith('/') ? body.page.slice(0, 120) : null;

  const db = getSupabaseAdminClient() as Db;
  let visitorId = readMarketingVisitorId(req);
  const newVisitor = !visitorId;
  if (!visitorId) visitorId = randomUUID();

  // Conversation (must belong to this visitor).
  let conversation: { id: string; message_count: number; whatsapp: string | null } | null = null;
  if (typeof body.conversationId === 'string' && UUID_RE.test(body.conversationId) && !newVisitor) {
    const { data } = await db.from('chat_conversations').select('id, message_count, whatsapp, visitor_id').eq('id', body.conversationId).maybeSingle();
    if (data && data.visitor_id === visitorId) conversation = data;
  }

  // Simple abuse limit per visitor.
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const { data: recentConvos } = await db.from('chat_conversations').select('id').eq('visitor_id', visitorId).gte('last_message_at', hourAgo).limit(20);
  const recentIds = (recentConvos || []).map((c: { id: string }) => c.id);
  if (recentIds.length) {
    const { count } = await db.from('chat_messages').select('id', { count: 'exact', head: true }).in('conversation_id', recentIds).eq('role', 'user').gte('created_at', hourAgo);
    if ((count || 0) >= MAX_PER_HOUR) {
      return NextResponse.json({ success: true, conversationId: conversation?.id || null, answer: 'You have sent a lot of messages. Please WhatsApp us and we will help you directly.', actions: [ACT.whatsapp], suggestions: [], source: 'kb' });
    }
  }

  if (!conversation) {
    const { data, error } = await db.from('chat_conversations').insert({ visitor_id: visitorId, page }).select('id, message_count, whatsapp').single();
    if (error) {
      console.warn('chat conversation not saved:', error.message);
    } else {
      conversation = data;
    }
  }

  // History for the AI (last few turns).
  let history: ChatTurn[] = [];
  if (conversation && conversation.message_count > 0) {
    const { data } = await db.from('chat_messages').select('role, content').eq('conversation_id', conversation.id).order('id', { ascending: false }).limit(6);
    history = (data || []).reverse();
  }

  let answer: string;
  let actions = [] as Array<{ label: string; href: string }>;
  let suggestions = [] as Array<{ id: string; question: string }>;
  let source: 'kb' | 'ai' | 'fallback' = 'kb';
  let needsReply = false;

  const phone = findPhoneInMessage(message);
  if (phone) {
    answer = LEAD_SAVED_ANSWER;
    actions = [ACT.start];
    if (conversation && conversation.whatsapp !== phone) {
      const { data: existing } = await db.from('recovery_leads').select('id').eq('whatsapp', phone).limit(1);
      if (!existing?.length) {
        await db.from('recovery_leads').insert({ whatsapp: phone, source: 'chatbot', name: null, note: `Chatbot: ${history.find((h) => h.role === 'user')?.content?.slice(0, 160) || message.slice(0, 160)}` });
      }
      await alertOwners({ title: 'New chatbot lead', body: `${formatWhatsApp(phone)} wants a call back on WhatsApp.`, screen: 'chats' }, db);
    }
    needsReply = true;
  } else {
    const kb = answerFromKnowledge(message);
    answer = kb.answer;
    actions = kb.actions;
    suggestions = kb.suggestions;
    source = kb.kind === 'fallback' ? 'fallback' : 'kb';
    if (kb.kind === 'fallback' || (kb.kind === 'answer' && kb.confidence < 0.6)) {
      const ai = await aiAnswer(history, message, page);
      if (ai) {
        answer = ai;
        source = 'ai';
        if (kb.kind === 'fallback') actions = aiSaysUnsure(ai) ? [ACT.whatsapp] : [];
        needsReply = aiSaysUnsure(ai);
      } else {
        needsReply = kb.kind === 'fallback';
      }
    }
  }

  if (conversation) {
    const now = new Date().toISOString();
    await db.from('chat_messages').insert([
      { conversation_id: conversation.id, role: 'user', content: message },
      { conversation_id: conversation.id, role: 'bot', content: answer, answer_source: source },
    ]);
    const update: Record<string, unknown> = { last_message_at: now, message_count: conversation.message_count + 2 };
    if (phone) update.whatsapp = phone;
    if (needsReply) update.needs_reply = true;
    await db.from('chat_conversations').update(update).eq('id', conversation.id);
  }

  const res = NextResponse.json({ success: true, conversationId: conversation?.id || null, answer, actions, suggestions, source });
  if (newVisitor) {
    res.cookies.set(MARKETING_VISITOR_COOKIE, visitorId, { httpOnly: true, secure: req.nextUrl.protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 365 * 24 * 60 * 60 });
  }
  return res;
}