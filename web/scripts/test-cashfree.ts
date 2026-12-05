import assert from 'node:assert/strict';
import {
  computeWebhookSignature,
  newGatewayOrderId,
  normalizeIndianPhone,
  verifyWebhookSignature,
} from '../src/services/cashfreeUtils.ts';

const secret = 'test_secret_key';
const ts = '1732950000';
const body = '{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"order":{"order_id":"PXCF_ABC123DEF456"}}}';

// Reference value computed independently with:
// printf '%s' "$ts$body" | openssl dgst -sha256 -hmac test_secret_key -binary | openssl base64
const reference = 'C9yXXVN067Nczix6wmBgWO4cIxXw4SrSiSFGi80Ixd0=';
assert.equal(computeWebhookSignature(secret, ts, body), reference);

assert.equal(verifyWebhookSignature(secret, ts, reference, body), true);
assert.equal(verifyWebhookSignature(secret, ts, reference, body.replace('PXCF_ABC', 'PXCF_XYZ')), false, 'tampered body');
assert.equal(verifyWebhookSignature(secret, '1732950001', reference, body), false, 'tampered timestamp');
assert.equal(verifyWebhookSignature('wrong_secret', ts, reference, body), false, 'wrong secret');
assert.equal(verifyWebhookSignature(secret, null, reference, body), false, 'missing timestamp');
assert.equal(verifyWebhookSignature(secret, ts, null, body), false, 'missing signature');
assert.equal(verifyWebhookSignature(secret, ts, 'short', body), false, 'length mismatch');

assert.equal(normalizeIndianPhone('98765 43210'), '9876543210');
assert.equal(normalizeIndianPhone('+91 98765-43210'), '9876543210');
assert.equal(normalizeIndianPhone('09876543210'), '9876543210');
assert.equal(normalizeIndianPhone('12345 67890'), null, 'must start 6-9');
assert.equal(normalizeIndianPhone('98765'), null);
assert.equal(normalizeIndianPhone(9876543210 as unknown), null, 'non-string');

const ids = new Set<string>();
for (let i = 0; i < 1000; i += 1) {
  const id = newGatewayOrderId();
  assert.match(id, /^PXCF_[A-Z0-9]{20}$/, 'status route accepts this format');
  assert.ok(id.length >= 3 && id.length <= 45, 'Cashfree order_id length');
  ids.add(id);
}
assert.equal(ids.size, 1000, 'order ids are unique');

console.log('cashfree helpers: ok');
