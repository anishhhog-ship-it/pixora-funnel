import {
  CHAT_KNOWLEDGE,
  FALLBACK_ANSWER,
  GREETING_ANSWER,
  THANKS_ANSWER,
  ACT,
  type ChatAction,
  type ChatEntry,
} from '@/data/chatKnowledge';

/**
 * Free, instant answers from the knowledge base (no AI, no API cost).
 * Works with English and Hindi typed in Latin letters, and forgives small
 * spelling mistakes.
 */

export interface BotReply {
  answer: string;
  actions: ChatAction[];
  suggestions: Array<{ id: string; question: string }>;
  entryId: string | null;
  /** 0..1, how sure the match is. */
  confidence: number;
  kind: 'answer' | 'greeting' | 'thanks' | 'fallback';
}

const STOP = new Set([
  'a', 'an', 'the', 'is', 'are', 'am', 'was', 'be', 'to', 'of', 'in', 'on', 'for', 'and', 'or', 'it', 'its', 'i', 'me', 'my', 'we', 'you', 'your',
  'do', 'does', 'can', 'could', 'will', 'would', 'should', 'please', 'pls', 'plz', 'with', 'this', 'that', 'there', 'any', 'about', 'tell', 'want',
  'hai', 'h', 'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'mai', 'main', 'hum', 'aap', 'ap', 'tum', 'kya', 'ye', 'yeh', 'wo', 'woh', 'bhi', 'to', 'toh', 'na', 'ho', 'hota', 'hoga', 'sir', 'bhai', 'ji',
]);

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/₹/g, ' rupees ')
    .replace(/[^a-z0-9ऀ-ॿ\s']/g, ' ')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(text: string): string[] {
  return normalizeText(text).split(' ').filter((t) => t && !STOP.has(t));
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function wordMatches(word: string, keyword: string): boolean {
  if (word === keyword) return true;
  // "reviews" ~ "review", "deliver" ~ "delivery" (but not "what" ~ "whatsapp").
  if (keyword.length >= 4 && word.startsWith(keyword)) return true;
  if (word.length >= 4 && keyword.startsWith(word) && keyword.length - word.length <= 2) return true;
  return keyword.length >= 5 && word.length >= 5 && editDistanceAtMostOne(word, keyword);
}

export function scoreEntry(entry: ChatEntry, message: string): number {
  const norm = ` ${normalizeText(message)} `;
  const words = tokens(message);
  let score = 0;
  for (const kw of entry.keywords) {
    const k = normalizeText(kw);
    if (!k) continue;
    if (k.includes(' ')) {
      const meaningful = k.split(' ').filter((p) => !STOP.has(p)).length;
      if (norm.includes(` ${k} `)) score += meaningful ? 2 + meaningful : 0.5;
      else {
        const parts = k.split(' ').filter((p) => !STOP.has(p));
        if (parts.length > 1 && parts.every((p) => words.some((w) => wordMatches(w, p)))) score += 2;
      }
    } else if (words.some((w) => wordMatches(w, k))) {
      score += STOP.has(k) ? 0.5 : 1.5;
    }
  }
  return score;
}

const GREETING_RE = /^(hi+|hey+|hello+|helo|hii+|namaste|namaskar|good (morning|afternoon|evening)|hola|yo)\b[\s!.]*$/i;
const THANKS_RE = /^(thanks?|thank you|thx|ty|dhanyavad|dhanyawad|shukriya|ok(ay)? thanks?|great|nice|cool|ok|okay|done)[\s!.]*$/i;

function suggestionsFor(ids: string[], exclude: string | null) {
  return ids
    .filter((id) => id !== exclude)
    .map((id) => CHAT_KNOWLEDGE.find((e) => e.id === id))
    .filter((e): e is ChatEntry => Boolean(e))
    .slice(0, 3)
    .map((e) => ({ id: e.id, question: e.question }));
}

/** Best answer from the knowledge base for one message. */
export function answerFromKnowledge(message: string): BotReply {
  const text = message.trim();
  if (GREETING_RE.test(text)) {
    return { answer: GREETING_ANSWER, actions: [], suggestions: suggestionsFor(['price', 'how', 'free'], null), entryId: null, confidence: 1, kind: 'greeting' };
  }
  if (THANKS_RE.test(text)) {
    return { answer: THANKS_ANSWER, actions: [], suggestions: suggestionsFor(['setup', 'price'], null), entryId: null, confidence: 1, kind: 'thanks' };
  }

  const ranked = CHAT_KNOWLEDGE.map((entry) => ({ entry, score: scoreEntry(entry, text) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best || best.score < 1.5) {
    return { answer: FALLBACK_ANSWER, actions: [ACT.whatsapp], suggestions: suggestionsFor(['price', 'how', 'contact'], null), entryId: null, confidence: 0, kind: 'fallback' };
  }
  const confidence = Math.min(1, best.score / 5);
  return {
    answer: best.entry.answer,
    actions: best.entry.actions || [],
    suggestions: suggestionsFor(best.entry.next || ranked.slice(1, 4).map((r) => r.entry.id), best.entry.id),
    entryId: best.entry.id,
    confidence,
    kind: 'answer',
  };
}

/** An Indian mobile number written anywhere in a message, as "91XXXXXXXXXX". */
export function findPhoneInMessage(message: string): string | null {
  const match = message.replace(/[\s\-().]/g, '').match(/(?:\+?91|0)?([6-9]\d{9})(?!\d)/);
  return match ? `91${match[1]}` : null;
}
