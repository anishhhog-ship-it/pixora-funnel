import { knowledgeAsText } from '@/data/chatKnowledge';

/**
 * Optional AI answers for the website chatbot, using FREE tiers only:
 *  - GEMINI_API_KEY      → Google AI Studio free tier (no card needed)
 *  - OPENROUTER_API_KEY  → only with a model whose id ends in ":free"
 *                          (set CHAT_AI_MODEL), so it never costs money.
 * Without either, the chatbot answers from its built-in knowledge base.
 * Any error or rate limit returns null and the knowledge base answers.
 */

export interface ChatTurn { role: 'user' | 'bot'; content: string }

const SYSTEM = (page?: string | null) => `You are the website assistant for Pixora Funnel by Pixora Automations (India).
Answer questions from business owners about Pixora Funnel only, using ONLY the facts below.
Rules:
- Reply in the same language and style as the user (English, Hindi or Hinglish).
- Keep it short and friendly: at most 4 short sentences, or a short list. You may use **bold** for one or two key words, "- " bullets or "1." steps. No headings, no tables, no emojis.
- End with one short helpful next step when it fits (for example making the free preview).
- Never invent prices, features, discounts, timelines or promises. If the facts don't cover it, say you're not sure and suggest leaving a WhatsApp number or tapping "WhatsApp us".
- Never claim Pixora posts reviews or guarantees a number of reviews.
- For anything unrelated to Pixora Funnel, politely say you can only help with Pixora Funnel.

${page ? `The visitor is reading this page of the website: ${page.replace(/[^\w\-/]/g, '').slice(0, 80)}\n` : ''}
FACTS:
${knowledgeAsText()}`;

export function chatAiProvider(): 'gemini' | 'openrouter' | null {
  if ((process.env.GEMINI_API_KEY || '').trim()) return 'gemini';
  const model = (process.env.CHAT_AI_MODEL || '').trim();
  if ((process.env.OPENROUTER_API_KEY || '').trim() && model.endsWith(':free')) return 'openrouter';
  return null;
}

function clip(text: string): string {
  // The chat shows **bold** and simple lists; drop headings and table pipes.
  return text.replace(/^#+\s*/gm, '').replace(/^\s*\|.*\|\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 900);
}

export async function aiAnswer(history: ChatTurn[], message: string, page?: string | null): Promise<string | null> {
  const provider = chatAiProvider();
  if (!provider) return null;
  const recent = history.slice(-6);
  try {
    if (provider === 'gemini') {
      const model = (process.env.CHAT_AI_MODEL || 'gemini-2.5-flash-lite').replace(/[^a-zA-Z0-9.\-_]/g, '');
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': (process.env.GEMINI_API_KEY || '').trim() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM(page) }] },
          contents: [
            ...recent.map((t) => ({ role: t.role === 'bot' ? 'model' : 'user', parts: [{ text: t.content }] })),
            { role: 'user', parts: [{ text: message }] },
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 350 },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      const text = json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
      return text ? clip(text) : null;
    }

    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${(process.env.OPENROUTER_API_KEY || '').trim()}`,
        'X-Title': 'Pixora Funnel assistant',
      },
      body: JSON.stringify({
        model: (process.env.CHAT_AI_MODEL || '').trim(),
        temperature: 0.3,
        max_tokens: 350,
        messages: [
          { role: 'system', content: SYSTEM(page) },
          ...recent.map((t) => ({ role: t.role === 'bot' ? 'assistant' : 'user', content: t.content })),
          { role: 'user', content: message },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const text = json?.choices?.[0]?.message?.content || '';
    return text ? clip(text) : null;
  } catch {
    return null;
  }
}

/** True when the AI said it doesn't know (so the owner should follow up). */
export function aiSaysUnsure(text: string): boolean {
  return /not sure|don't know|do not know|pata nahi|can only help with/i.test(text);
}
