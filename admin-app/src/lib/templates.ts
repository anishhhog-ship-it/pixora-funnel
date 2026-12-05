import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * WhatsApp offer messages, saved on this phone. Placeholders:
 *   {name} first name (or "there"), {business} business name, {link} go-live link.
 */
export interface Template { id: string; title: string; text: string }

export const DEFAULT_TEMPLATES: Template[] = [
  {
    id: 'reminder',
    title: 'Go-live reminder',
    text: 'Hi {name}! Your Pixora review page for {business} is ready. Go live today so your customers can start leaving Google reviews: {link}',
  },
  {
    id: 'offer',
    title: "Today's offer",
    text: "Hi {name}, Anish from Pixora here. I have a special offer for {business} today. Reply YES and I'll share it, or go live now: {link}",
  },
  {
    id: 'help',
    title: 'Offer to help',
    text: 'Hi {name}, this is Anish from Pixora. Need help finishing your review page for {business}? Reply here and I will set it up with you in 5 minutes.',
  },
  {
    id: 'checkout',
    title: "Payment didn't finish",
    text: "Hi {name}, I noticed your payment for {business} didn't go through. Any problem? You can finish it here: {link}. Reply if you need help.",
  },
];

const KEY = 'pixora_admin_templates_v1';

export async function loadTemplates(): Promise<Template[]> {
  try {
    const raw = Platform.OS === 'web' ? (typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)) : await SecureStore.getItemAsync(KEY);
    if (!raw) return DEFAULT_TEMPLATES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((t) => typeof t?.id === 'string' && typeof t?.text === 'string')) return parsed;
  } catch {
    // fall back to the defaults
  }
  return DEFAULT_TEMPLATES;
}

export async function saveTemplates(list: Template[]): Promise<void> {
  const raw = JSON.stringify(list.map((t) => ({ id: t.id, title: t.title.slice(0, 40), text: t.text.slice(0, 600) })));
  if (Platform.OS === 'web') {
    try { localStorage.setItem(KEY, raw); } catch { /* storage blocked */ }
    return;
  }
  await SecureStore.setItemAsync(KEY, raw);
}

export function firstName(name: string | null | undefined, business: string | null | undefined): string {
  const n = (name || '').trim();
  if (!n || n === business || n === 'Website visitor' || n.includes('@')) return 'there';
  return n.split(/\s+/)[0];
}

export function fillTemplate(text: string, values: { name: string; business: string | null; link: string }): string {
  return text
    .replace(/\{name\}/g, values.name)
    .replace(/\{business\}/g, values.business || 'your business')
    .replace(/\{link\}/g, values.link)
    .trim();
}

export function whatsappUrl(digits: string, text: string): string {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
