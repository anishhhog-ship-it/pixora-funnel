import assert from 'node:assert/strict';
import {
  REFERRAL_COOKIE,
  VISITOR_COOKIE,
  newVisitorId,
  parseTrackingParams,
  privacyHash,
  safeLandingPath,
  signCookieValue,
  verifyCookieValue,
} from '../src/services/partnerProgram/attributionCookie.ts';

const secret = 'a'.repeat(40);
const id = newVisitorId();

// --- signed cookies -----------------------------------------------------------
const signedVid = signCookieValue(secret, VISITOR_COOKIE, id);
assert.equal(verifyCookieValue(secret, VISITOR_COOKIE, signedVid), id, 'round trip');
assert.equal(verifyCookieValue('b'.repeat(40), VISITOR_COOKIE, signedVid), null, 'wrong secret');
assert.equal(verifyCookieValue(secret, REFERRAL_COOKIE, signedVid), null, 'px_vid value cannot be replayed as px_ref');
const otherId = newVisitorId();
assert.equal(verifyCookieValue(secret, VISITOR_COOKIE, `${otherId}.${signedVid.split('.').pop()}`), null, 'swapped value with old MAC');
assert.equal(verifyCookieValue(secret, VISITOR_COOKIE, `not-a-uuid.${signedVid.split('.').pop()}`), null, 'non-uuid rejected');
assert.equal(verifyCookieValue(secret, VISITOR_COOKIE, id), null, 'unsigned rejected');
assert.equal(verifyCookieValue(secret, VISITOR_COOKIE, null), null);
assert.equal(verifyCookieValue(secret, VISITOR_COOKIE, 'x'.repeat(500)), null, 'oversized rejected');

// --- tracking params ----------------------------------------------------------
const p = parseTrackingParams(new URLSearchParams('partner=px001&utm_source=facebook&utm_campaign=jaipur_salons&campaign_id=120211&adset_id=120212&ad_id=120213&fbclid=abc&pxl=' + id));
assert.ok(p);
assert.equal(p.partnerCode, 'PX001', 'code normalised to upper case');
assert.equal(p.utmCampaign, 'jaipur_salons');
assert.equal(p.metaCampaignId, '120211');
assert.equal(p.linkId, id);
assert.equal(parseTrackingParams(new URLSearchParams('utm_source=x')), null, 'no partner -> none');
assert.equal(parseTrackingParams(new URLSearchParams('partner=PX1')), null, 'malformed code');
assert.equal(parseTrackingParams(new URLSearchParams("partner=PX001'--")), null, 'injection-ish code rejected');
assert.equal(parseTrackingParams(new URLSearchParams('partner=PX001&pxl=nope'))?.linkId, null, 'bad link id dropped');
assert.equal(parseTrackingParams(new URLSearchParams(`partner=PX001&utm_term=${'z'.repeat(500)}`))?.utmTerm?.length, 120, 'params truncated');

// --- open redirect protection ---------------------------------------------------
assert.equal(safeLandingPath('/pricing'), '/pricing');
assert.equal(safeLandingPath('//evil.com'), '/');
assert.equal(safeLandingPath('https://evil.com'), '/');
assert.equal(safeLandingPath('/\\evil.com'), '/');
assert.equal(safeLandingPath(null), '/');

// --- privacy hash -------------------------------------------------------------
assert.equal(privacyHash(secret, null), null);
assert.equal(privacyHash(secret, '1.2.3.4'), privacyHash(secret, '1.2.3.4'), 'stable');
assert.notEqual(privacyHash(secret, '1.2.3.4'), privacyHash('c'.repeat(40), '1.2.3.4'), 'salted');
assert.equal(privacyHash(secret, '1.2.3.4')?.includes('1.2.3.4'), false, 'not reversible text');

console.log('attribution cookies and params: ok');
