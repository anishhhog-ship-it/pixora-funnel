import assert from 'node:assert/strict';
import { boundedText, escapeIlike, isAllowedGoogleMapsUrl, isAllowedGoogleReviewUrl, isHttpsUrl, isUuid, quotePostgrestValue } from '../src/services/salesValidation.ts';

assert.equal(isUuid('00000000-0000-4000-8000-000000000000'), true);
assert.equal(isUuid('not-an-id'), false);
assert.equal(boundedText('  customer  ', 20), 'customer');
assert.equal(boundedText('too long', 3), null);
assert.equal(isHttpsUrl('https://maps.google.com'), true);
assert.equal(isHttpsUrl('javascript:alert(1)'), false);
assert.equal(isAllowedGoogleMapsUrl('https://www.google.com/maps/place/Example/data=!abc'), true);
assert.equal(isAllowedGoogleMapsUrl('https://maps.app.goo.gl/example'), true);
assert.equal(isAllowedGoogleMapsUrl('https://goo.gl/maps/example'), true);
assert.equal(isAllowedGoogleMapsUrl('https://example.com/redirect'), false);
assert.equal(isAllowedGoogleMapsUrl('http://127.0.0.1/maps/place/test'), false);
assert.equal(isAllowedGoogleReviewUrl('https://search.google.com/local/writereview?placeid=ChIJexample'), true);
assert.equal(isAllowedGoogleReviewUrl('https://example.com/?placeid=ChIJexample'), false);
// PostgREST filter quoting: commas/parentheses stay inside one quoted value.
assert.equal(quotePostgrestValue('a,b),id.eq.1'), '"a,b),id.eq.1"');
assert.equal(quotePostgrestValue('x"y\\z'), '"x\\"y\\\\z"');
// ILIKE wildcards are matched literally.
assert.equal(escapeIlike('a_b%c\\d'), 'a\\_b\\%c\\\\d');
console.log('sales validation helpers: ok');
