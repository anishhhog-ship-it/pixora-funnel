'use client';

import { FormEvent, KeyboardEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CHAT_KNOWLEDGE, STARTER_QUESTIONS, ACT, type ChatAction } from '@/data/chatKnowledge';
import { isMarketingTrackedPath, pixelTrack } from '@/lib/metaPixel';

interface Suggestion { id: string; question: string }

interface Msg {
  role: 'user' | 'bot';
  text: string;
  actions?: ChatAction[];
  suggestions?: Suggestion[];
  /** The question to send again after a network error. */
  retry?: string;
  /** Show the "call me back on WhatsApp" chip under this answer. */
  offerCallback?: boolean;
  /** Arrived just now: type it out once. */
  fresh?: boolean;
}

const STORE_KEY = 'px_chat_v1';
const TEASER_KEY = 'px_chat_teaser';
const HIDDEN_ON = ['/payment', '/reset-password', '/verify', '/admin-login'];
const CALLBACK_ID = '__callback';
const CALLBACK_CHIP: Suggestion = { id: CALLBACK_ID, question: 'Call me back on WhatsApp' };

const WELCOME: Msg = {
  role: 'bot',
  text: 'Hi! I’m the Pixora assistant. Ask me anything about **price**, **setup**, **NFC cards** or how reviews work. I reply in English or Hinglish.',
  suggestions: STARTER_QUESTIONS.map((id) => CHAT_KNOWLEDGE.find((e) => e.id === id)).filter(Boolean).map((e) => ({ id: e!.id, question: e!.question })),
  offerCallback: true,
};

function loadStored(): { id: string | null; messages: Msg[] } {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.messages) && parsed.messages.length) {
        return { id: typeof parsed.id === 'string' ? parsed.id : null, messages: parsed.messages.slice(-40).map((m: Msg) => ({ ...m, fresh: false })) };
      }
    }
  } catch { /* storage blocked */ }
  return { id: null, messages: [WELCOME] };
}

/* ── Light formatting: **bold**, numbered and bullet lists, links ───────── */

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*\n]+)\*\*|(https?:\/\/[^\s<>()]+)/g;
  let last = 0;
  let i = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) {
      out.push(<b key={`${key}b${i++}`}>{m[1]}</b>);
      last = m.index + m[0].length;
    } else {
      const url = m[2].replace(/[.,!?;:]+$/, '');
      out.push(<a key={`${key}a${i++}`} href={url} target="_blank" rel="noopener noreferrer">{url.replace(/^https?:\/\/(www\.)?/, '')}</a>);
      last = m.index + url.length;
    }
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function Rich({ text }: { text: string }) {
  // While an answer is typing out, hide a "**" that has not been closed yet.
  const marks = text.split('**').length - 1;
  const clean = marks % 2 ? text.slice(0, text.lastIndexOf('**')) + text.slice(text.lastIndexOf('**') + 2) : text;
  const blocks: ReactNode[] = [];
  let list: { type: 'ol' | 'ul'; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (!para.length) return;
    const k = `p${blocks.length}`;
    blocks.push(<p key={k}>{para.flatMap((line, j) => (j ? [<br key={`${k}br${j}`} />, ...inline(line, `${k}l${j}`)] : inline(line, `${k}l${j}`)))}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const k = `l${blocks.length}`;
    const items = list.items.map((it, j) => <li key={`${k}i${j}`}>{inline(it, `${k}i${j}`)}</li>);
    blocks.push(list.type === 'ol' ? <ol key={k}>{items}</ol> : <ul key={k}>{items}</ul>);
    list = null;
  };
  for (const line of clean.split('\n')) {
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const ul = line.match(/^\s*[-•*]\s+(.*)$/);
    if (ol || ul) {
      flushPara();
      const type = ol ? 'ol' : 'ul';
      if (list && list.type !== type) flushList();
      if (!list) list = { type, items: [] };
      list.items.push((ol || ul)![1]);
    } else if (!line.trim()) {
      flushList();
      flushPara();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushList();
  flushPara();
  return <>{blocks}</>;
}

/** Types a new answer out word by word (instant with reduced motion). */
function BotText({ text, animate, onProgress, onDone }: { text: string; animate: boolean; onProgress: () => void; onDone: () => void }) {
  const [shown, setShown] = useState(animate ? 0 : text.length);
  const progress = useRef(onProgress);
  const done = useRef(onDone);
  useEffect(() => { progress.current = onProgress; done.current = onDone; });

  useEffect(() => {
    if (!animate) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let n = 0;
    const step = reduce ? text.length : Math.max(3, Math.ceil(text.length / 70));
    const id = window.setInterval(() => {
      n = Math.min(text.length, n + step);
      while (n < text.length && !/\s/.test(text[n])) n++;
      setShown(n);
      progress.current();
      if (n >= text.length) {
        window.clearInterval(id);
        done.current();
      }
    }, 18);
    return () => window.clearInterval(id);
  }, [animate, text]);

  return <Rich text={animate ? text.slice(0, shown) : text} />;
}

function ChatIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5v-8Z" fill="currentColor" />
      <circle cx="8.5" cy="9.5" r="1.2" fill="#000" /><circle cx="12" cy="9.5" r="1.2" fill="#000" /><circle cx="15.5" cy="9.5" r="1.2" fill="#000" />
    </svg>
  );
}

/**
 * Floating "Ask Pixora" chat on the website, onboarding and client
 * dashboard. Answers come from /api/chat (built-in knowledge, optional free
 * AI). Not shown on customer review pages, staff portals or payment pages.
 */
export default function PixoraChat() {
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [phoneMode, setPhoneMode] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);

  const visible = isMarketingTrackedPath(pathname) && !HIDDEN_ON.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ id: conversationId, messages: messages.slice(-40).map((m) => ({ ...m, fresh: undefined })) }));
    } catch { /* storage blocked */ }
  }, [messages, conversationId, loaded]);

  const scrollToEnd = useCallback((force = false) => {
    const list = listRef.current;
    if (list && (force || nearBottom.current)) list.scrollTop = list.scrollHeight;
  }, []);

  useEffect(() => { scrollToEnd(); }, [messages, busy, scrollToEnd]);
  useEffect(() => { if (open) scrollToEnd(true); }, [open, scrollToEnd]);

  // A small "Questions? Ask me" bubble once per visit, after some reading time.
  // Not while someone is filling in onboarding or working in their dashboard.
  // No pop-up teaser where people are busy following steps (setup, dashboard, app install).
  const teaserAllowed = visible && !pathname.startsWith('/onboarding') && !pathname.startsWith('/dashboard') && !pathname.startsWith('/download');
  useEffect(() => {
    if (!teaserAllowed || open) return;
    let seen = false;
    try { seen = Boolean(sessionStorage.getItem(TEASER_KEY) || sessionStorage.getItem(STORE_KEY)); } catch { seen = true; }
    if (seen) return;
    const show = window.setTimeout(() => setTeaser(true), 14000);
    return () => window.clearTimeout(show);
  }, [teaserAllowed, open]);

  const dismissTeaser = () => {
    setTeaser(false);
    try { sessionStorage.setItem(TEASER_KEY, '1'); } catch { /* storage blocked */ }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    const isPhone = window.matchMedia('(max-width: 640px)').matches;
    if (isPhone) document.documentElement.style.overflow = 'hidden';
    else inputRef.current?.focus();

    // Phones: keep the box above the on-screen keyboard.
    const vv = window.visualViewport;
    const panel = panelRef.current;
    const fit = () => {
      if (!vv || !panel || !window.matchMedia('(max-width: 640px)').matches) return;
      panel.style.top = `${vv.offsetTop}px`;
      panel.style.height = `${vv.height}px`;
      panel.style.bottom = 'auto';
      scrollToEnd();
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    return () => {
      window.removeEventListener('keydown', onKey);
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
      document.documentElement.style.overflow = '';
      if (panel) { panel.style.top = ''; panel.style.height = ''; panel.style.bottom = ''; }
    };
  }, [open, scrollToEnd]);

  if (!visible) return null;

  const openChat = () => {
    if (!loaded) {
      const stored = loadStored();
      setMessages(stored.messages);
      setConversationId(stored.id);
      setLoaded(true);
    }
    dismissTeaser();
    nearBottom.current = true;
    setOpen(true);
  };

  const newChat = () => {
    setMessages([WELCOME]);
    setConversationId(null);
    setPhoneMode(false);
    setInput('');
    try { sessionStorage.removeItem(STORE_KEY); } catch { /* storage blocked */ }
  };

  const askForNumber = () => {
    setMessages((m) => [
      ...m.map((x) => ({ ...x, suggestions: undefined, offerCallback: false })),
      { role: 'user', text: CALLBACK_CHIP.question },
      { role: 'bot', text: 'Sure! Type your **WhatsApp number** below and our team will message you there.', fresh: true },
    ]);
    setPhoneMode(true);
    nearBottom.current = true;
    window.setTimeout(() => inputRef.current?.focus(), 50);
  };

  const ask = async (text: string) => {
    const question = text.replace(/\s+/g, ' ').trim();
    if (!question || busy) return;
    setInput('');
    setPhoneMode(false);
    nearBottom.current = true;
    setMessages((m) => [...m.filter((x) => !x.retry).map((x) => ({ ...x, suggestions: undefined, offerCallback: false })), { role: 'user', text: question }]);
    setBusy(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ conversationId, message: question, page: pathname }),
      });
      const json = await res.json().catch(() => null);
      if (!json?.success) throw new Error(json?.error || 'failed');
      if (json.conversationId) setConversationId(json.conversationId);
      if (/LEAD|WhatsApp you shortly/i.test(json.answer || '')) pixelTrack('Contact', { content_name: 'chatbot_whatsapp' });
      const unsure = Array.isArray(json.actions) && json.actions.some((a: ChatAction) => a.href === ACT.whatsapp.href);
      setMessages((m) => [...m, { role: 'bot', text: json.answer, actions: json.actions, suggestions: json.suggestions, offerCallback: unsure, fresh: true }]);
    } catch {
      setMessages((m) => [...m, { role: 'bot', text: 'Sorry, I couldn’t connect. Check your internet and try again.', retry: question, fresh: true }]);
    } finally {
      setBusy(false);
    }
  };

  const retry = (question: string) => {
    setMessages((m) => {
      const lastUser = m.map((x) => x.role).lastIndexOf('user');
      return m.filter((x, i) => !x.retry && i !== lastUser);
    });
    void ask(question);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(input);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void ask(input);
    }
  };

  const markShown = (index: number) => setMessages((m) => m.map((x, i) => (i === index && x.fresh ? { ...x, fresh: false } : x)));
  const typing = messages.some((m) => m.fresh);

  return (
    <>
      {!open && (
        <div className="pxc-dock">
          {teaser && (
            <div className="pxc-teaser" role="status">
              <button type="button" className="pxc-teaser-t" onClick={openChat}>
                <b>Questions about Pixora?</b>
                <span>Price, setup, NFC cards. I reply instantly.</span>
              </button>
              <button type="button" className="pxc-teaser-x" onClick={dismissTeaser} aria-label="Hide">
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
              </button>
            </div>
          )}
          <button type="button" className="pxc-fab" onClick={openChat} aria-label="Ask Pixora: chat with our assistant">
            <ChatIcon />
            <span>Ask Pixora</span>
          </button>
        </div>
      )}

      {open && (
        <div className="pxc-panel" ref={panelRef} role="dialog" aria-modal="false" aria-labelledby="pxc-title">
          <header className="pxc-head">
            <div className="pxc-ava" aria-hidden="true"><ChatIcon /></div>
            <div className="pxc-who">
              <b id="pxc-title">Pixora assistant</b>
              <small><i aria-hidden="true" />{busy || typing ? 'Typing…' : 'Online · replies instantly'}</small>
            </div>
            <button type="button" className="pxc-hb" onClick={newChat} aria-label="Start a new chat" title="New chat">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button type="button" className="pxc-hb" onClick={() => setOpen(false)} aria-label="Close chat">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            </button>
          </header>

          <div
            className="pxc-list"
            ref={listRef}
            aria-live="polite"
            aria-busy={busy || typing}
            onScroll={(e) => { const el = e.currentTarget; nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
          >
            <p className="pxc-day">Pixora Funnel · Ask anything</p>
            {messages.map((m, i) => {
              const last = i === messages.length - 1;
              const prevSame = i > 0 && messages[i - 1].role === m.role;
              const chips = m.role === 'bot' && last && !m.fresh && !busy
                ? [...(m.suggestions || []), ...(m.offerCallback ? [CALLBACK_CHIP] : [])]
                : [];
              return (
                <div key={i} className="pxc-row" data-role={m.role} data-cont={prevSame ? '1' : undefined}>
                  {m.role === 'bot' && <span className="pxc-mini" aria-hidden="true">{prevSame ? null : <ChatIcon />}</span>}
                  <div className="pxc-col">
                    <div className="pxc-bubble">
                      {m.role === 'bot'
                        ? <BotText text={m.text} animate={Boolean(m.fresh)} onProgress={() => scrollToEnd()} onDone={() => markShown(i)} />
                        : m.text}
                    </div>
                    {m.role === 'bot' && !m.fresh && m.retry && (
                      <div className="pxc-acts">
                        <button type="button" className="pxc-act" onClick={() => retry(m.retry!)}>Try again</button>
                        <a className="pxc-act pxc-act-2" href={ACT.whatsapp.href} target="_blank" rel="noopener noreferrer">WhatsApp us</a>
                      </div>
                    )}
                    {m.role === 'bot' && !m.fresh && m.actions && m.actions.length > 0 && (
                      <div className="pxc-acts">
                        {m.actions.map((a) => (
                          <a key={a.href + a.label} href={a.href} className="pxc-act" {...(a.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{a.label}</a>
                        ))}
                      </div>
                    )}
                    {chips.length > 0 && (
                      <div className="pxc-chips">
                        {chips.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            className="pxc-chip"
                            data-kind={s.id === CALLBACK_ID ? 'wa' : undefined}
                            onClick={() => (s.id === CALLBACK_ID ? askForNumber() : void ask(s.question))}
                          >
                            {s.question}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {busy && (
              <div className="pxc-row" data-role="bot">
                <span className="pxc-mini" aria-hidden="true"><ChatIcon /></span>
                <div className="pxc-col"><div className="pxc-bubble pxc-typing" aria-label="Typing"><span /><span /><span /></div></div>
              </div>
            )}
          </div>

          <form className="pxc-form" onSubmit={submit}>
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              maxLength={500}
              inputMode={phoneMode ? 'tel' : 'text'}
              placeholder={phoneMode ? 'Your WhatsApp number, e.g. 98765 43210' : 'Type your question…'}
              aria-label={phoneMode ? 'Your WhatsApp number' : 'Your question'}
              enterKeyHint="send"
            />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Send">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l15-7-6 15-2-6-7-2z" fill="currentColor" /></svg>
            </button>
          </form>
          <p className="pxc-foot">
            Prefer a person? <a href={ACT.whatsapp.href} target="_blank" rel="noopener noreferrer">WhatsApp us</a>
          </p>
        </div>
      )}
    </>
  );
}
