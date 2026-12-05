/**
 * Text for an error that a person can act on. Framework internals
 * (minified React errors, server digests, raw network failures) become plain words.
 */
export function readableError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!message) return fallback;
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) return 'Check your internet connection and try again.';
  if (/^unauthori[sz]ed$/i.test(message.trim())) return 'Your session has ended or this account has no access. Sign in again.';
  if (/minified react error|server components render|digest|NEXT_[A-Z_]+|unexpected token|is not valid json|cannot read properties/i.test(message)) return fallback;
  return message;
}
