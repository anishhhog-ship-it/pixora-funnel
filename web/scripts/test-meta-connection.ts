import assert from 'node:assert/strict';
import { decryptSecret, encryptSecret, friendlyMetaError, looksLikeToken, tokenHint } from '../src/services/metaConnection';

// A throwaway key so the test never needs real secrets (the key is read at call time).
process.env.OWNER_SECRETS_KEY = 'test-only-key-for-meta-connection-0123456789';

// Round trip, random IV each time, tamper-proof.
const token = 'EAAB' + 'x'.repeat(180) + 'Z9Qa';
const a = encryptSecret(token);
const b = encryptSecret(token);
assert.notEqual(a, b, 'each encryption uses a fresh IV');
assert.ok(!a.includes(token), 'ciphertext does not contain the token');
assert.equal(decryptSecret(a), token);
const parts = a.split('.');
parts[3] = Buffer.from('tampered').toString('base64');
assert.equal(decryptSecret(parts.join('.')), '', 'tampered ciphertext is rejected');
assert.equal(decryptSecret(null), '');
assert.equal(decryptSecret('garbage'), '');

// A different server key cannot read it.
process.env.OWNER_SECRETS_KEY = 'another-key-entirely-9876543210-abcdefghij';
assert.equal(decryptSecret(a), '');
process.env.OWNER_SECRETS_KEY = 'test-only-key-for-meta-connection-0123456789';
assert.equal(decryptSecret(a), token);

// Token shape and hint
assert.equal(looksLikeToken(token), true);
assert.equal(looksLikeToken('EAA short'), false);
assert.equal(looksLikeToken('has spaces in the middle of a long token string here'), false);
assert.equal(looksLikeToken(123), false);
assert.equal(tokenHint(token), '…Z9Qa');

// Friendly errors
assert.match(friendlyMetaError('Error validating access token: Session has expired'), /did not accept this token/);
assert.match(friendlyMetaError('(#200) Ad account owner has NOT grant ads_read'), /cannot read that ad account/);
assert.equal(friendlyMetaError('Something else'), 'Something else');

console.log('meta connection tests passed');
