import { API_URL, DEMO } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { demoGet, demoPost } from '@/lib/demoData';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function token(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new ApiError('Your session has ended. Sign in again.', 401);
  return t;
}

function friendly(status: number, message?: string): string {
  if (status === 401) return 'Your session has ended. Sign in again.';
  if (status === 403) return 'Only the super admin account can use this app.';
  if (message && !/^(unauthori[sz]ed|internal server error)$/i.test(message)) return message;
  return 'Something went wrong. Pull down to try again.';
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  if (DEMO) return (method === 'GET' ? demoGet(path) : demoPost(path, body)) as Promise<T>;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { Accept: 'application/json', Authorization: `Bearer ${await token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('No internet connection. Check your network and pull down to try again.', 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) throw new ApiError(friendly(res.status, json?.error), res.status);
  return json as T;
}

export const ownerGet = <T,>(path: string) => call<T>('GET', path);
export const ownerPost = <T,>(path: string, body: unknown) => call<T>('POST', path, body);
