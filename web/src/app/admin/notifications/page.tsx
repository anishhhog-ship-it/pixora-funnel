'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Send, Smartphone, Users } from 'lucide-react';
import { adminFetch } from '@/lib/adminClient';
import { businessTypeSuggestions } from '@/config/businessCategories';
import { readableError } from '@/lib/readableError';

type Plan = 'all' | 'preview' | 'live';

interface Broadcast {
  id: string;
  title: string;
  message: string;
  link: string | null;
  audience: { category?: string; city?: string; plan?: Plan; joinedWithinDays?: number };
  business_count: number;
  push_sent: number;
  push_failed: number;
  created_by_email: string | null;
  created_at: string;
}

const TEMPLATES = [
  { label: 'E-commerce offer', title: 'Ready to start selling online?', message: 'Start your e-commerce journey with Pixora. We have a special offer for you this week.', link: '/dashboard/store' },
  { label: 'Go live reminder', title: 'Your review page is ready', message: 'Your free preview is waiting. Go live today and start collecting Google reviews.', link: '/dashboard' },
  { label: 'NFC cards', title: 'Tap-to-review NFC cards', message: 'Let customers review you with one tap. Order NFC cards and stands for your counter.', link: '/dashboard/store' },
];

const input = 'h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100';
const label = 'mb-1.5 block text-sm font-semibold text-slate-800';

export default function AdminNotificationsPage() {
  const types = useMemo(() => businessTypeSuggestions(), []);
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [plan, setPlan] = useState<Plan>('all');
  const [days, setDays] = useState('0');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [link, setLink] = useState('');

  const [preview, setPreview] = useState<{ count: number; devices: number; sample: string[] } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Broadcast[]>([]);

  const loadHistory = useCallback(() => {
    adminFetch<{ broadcasts: Broadcast[] }>('/api/admin/broadcasts?list=1').then((d) => setHistory(d.broadcasts)).catch(() => undefined);
  }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  const audienceQuery = () => new URLSearchParams({ category, city, plan, days }).toString();

  const runPreview = async () => {
    setPreviewing(true);
    setError(null);
    try {
      setPreview(await adminFetch(`/api/admin/broadcasts?${audienceQuery()}`));
    } catch (e) {
      setError(readableError(e, 'Could not count the audience.'));
    } finally {
      setPreviewing(false);
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (!preview) return setError('Check the audience first.');
    if (!window.confirm(`Send "${title}" to ${preview.count} business${preview.count === 1 ? '' : 'es'}?`)) return;
    setSending(true);
    try {
      const r = await adminFetch<{ businesses: number; pushSent: number; pushFailed: number }>('/api/admin/broadcasts', {
        method: 'POST',
        body: JSON.stringify({ title, message, link, audience: { category, city, plan, joinedWithinDays: Number(days) } }),
      });
      setResult(`Sent to ${r.businesses} inbox${r.businesses === 1 ? '' : 'es'}. Phone push: ${r.pushSent} delivered${r.pushFailed ? `, ${r.pushFailed} failed` : ''}.`);
      setTitle(''); setMessage(''); setLink('');
      loadHistory();
    } catch (err) {
      setError(readableError(err, 'Could not send.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
        <p className="mt-1 text-sm text-slate-500">Send a message to a chosen group of businesses. It appears in their dashboard inbox and as a push on phones with the Pixora app. Free to send.</p>
      </div>

      <form onSubmit={send} className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900"><Users className="h-4 w-4 text-emerald-700" />Who gets it</h2>
          <div>
            <label className={label} htmlFor="bc-type">Business type</label>
            <input id="bc-type" className={input} list="bc-types" placeholder="All types (e.g. Home decor, Restaurant)" value={category} onChange={(e) => { setCategory(e.target.value); setPreview(null); }} />
            <datalist id="bc-types">{types.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
          <div>
            <label className={label} htmlFor="bc-city">City</label>
            <input id="bc-city" className={input} placeholder="All cities" value={city} onChange={(e) => { setCity(e.target.value); setPreview(null); }} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="bc-plan">Plan</label>
              <select id="bc-plan" className={input} value={plan} onChange={(e) => { setPlan(e.target.value as Plan); setPreview(null); }}>
                <option value="all">Everyone</option>
                <option value="preview">Free preview (not live)</option>
                <option value="live">Live (paid)</option>
              </select>
            </div>
            <div>
              <label className={label} htmlFor="bc-days">Joined</label>
              <select id="bc-days" className={input} value={days} onChange={(e) => { setDays(e.target.value); setPreview(null); }}>
                <option value="0">Any time</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </select>
            </div>
          </div>
          <button type="button" onClick={runPreview} disabled={previewing} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
            {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}Check audience
          </button>
          {preview && (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
              <p className="font-semibold">{preview.count} business{preview.count === 1 ? '' : 'es'} match</p>
              <p className="mt-1 flex items-center gap-1.5 text-emerald-900"><Smartphone className="h-3.5 w-3.5" />{preview.devices} phone{preview.devices === 1 ? '' : 's'} with the app will get a push</p>
              {preview.sample.length > 0 && <p className="mt-1 text-xs text-emerald-800">e.g. {preview.sample.join(', ')}</p>}
            </div>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900"><Send className="h-4 w-4 text-emerald-700" />Message</h2>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map((t) => (
              <button key={t.label} type="button" onClick={() => { setTitle(t.title); setMessage(t.message); setLink(t.link); }} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">{t.label}</button>
            ))}
          </div>
          <div>
            <label className={label} htmlFor="bc-title">Title</label>
            <input id="bc-title" className={input} maxLength={80} placeholder="Ready to start selling online?" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="bc-msg">Message <span className="font-normal text-slate-400">({message.length}/240)</span></label>
            <textarea id="bc-msg" className={`${input} h-28 py-3`} maxLength={240} placeholder="Start your e-commerce journey. We have an offer for you." value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="bc-link">Link <span className="font-normal text-slate-400">(optional)</span></label>
            <input id="bc-link" className={input} placeholder="/dashboard/store or https://…" value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
          {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {result && <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 className="h-4 w-4" />{result}</p>}
          <button type="submit" disabled={sending || !preview || !title.trim() || !message.trim()} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-black text-[15px] font-semibold text-white hover:bg-slate-900 disabled:opacity-50">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send to {preview ? preview.count : '…'} business{preview?.count === 1 ? '' : 'es'}
          </button>
        </section>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">Sent</h2>
        {history.length === 0 ? <p className="mt-2 text-sm text-slate-500">Nothing sent yet.</p> : (
          <ul className="mt-3 divide-y divide-slate-100">
            {history.map((b) => (
              <li key={b.id} className="py-3">
                <p className="text-sm font-semibold text-slate-900">{b.title}</p>
                <p className="text-sm text-slate-600">{b.message}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {new Date(b.created_at).toLocaleString('en-IN')} · {b.business_count} businesses · {b.push_sent} pushes
                  {b.audience.category ? ` · ${b.audience.category}` : ''}{b.audience.city ? ` · ${b.audience.city}` : ''}{b.audience.plan && b.audience.plan !== 'all' ? ` · ${b.audience.plan}` : ''}
                  {b.created_by_email ? ` · by ${b.created_by_email}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
