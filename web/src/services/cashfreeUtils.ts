import { createHmac, randomUUID, timingSafeEqual } from 'crypto';

/** Pure Cashfree helpers (no app imports, so they can be unit-tested with plain Node). */

/** Cashfree webhook signature: base64(HMAC-SHA256(secret, timestamp + rawBody)). */
export function computeWebhookSignature(secretKey: string, timestamp: string, rawBody: string): string {
  return createHmac('sha256', secretKey).update(timestamp + rawBody).digest('base64');
}

export function verifyWebhookSignature(secretKey: string, timestamp: string | null, signature: string | null, rawBody: string): boolean {
  if (!timestamp || !signature) return false;
  const expected = Buffer.from(computeWebhookSignature(secretKey, timestamp, rawBody));
  const provided = Buffer.from(signature);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

/** Cashfree order ids: alphanumeric, '_' or '-', 3-45 chars. */
export function newGatewayOrderId(): string {
  return `PXCF_${randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase()}`;
}

/** Indian mobile -> 10 digits, or null if it is not one. */
export function normalizeIndianPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

