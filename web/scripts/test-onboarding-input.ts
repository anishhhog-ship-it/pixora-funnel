import assert from 'node:assert/strict';
import { guessCity, isGoogleLink, parseOnboardingBusiness, slugBase } from '../src/services/onboardingInput';

const PLACE = 'ChIJN1t_tDeuEmsRUsoyG83frY4';

// Chosen from Google: review link is built from the place id on the server
const fromGoogle = parseOnboardingBusiness({ name: '  The Chai   Corner ', categoryId: 'cafe', city: 'Jaipur', placeId: PLACE, mapsUrl: 'https://maps.google.com/?cid=1' });
assert.ok(fromGoogle.ok);
if (fromGoogle.ok) {
  assert.equal(fromGoogle.value.name, 'The Chai Corner');
  assert.equal(fromGoogle.value.reviewUrl, `https://search.google.com/local/writereview?placeid=${PLACE}`);
}

// Added by hand: a pasted Google link is required and must be Google
const pasted = parseOnboardingBusiness({ name: 'Brew Lab', category: 'Cafe', city: 'Pune', reviewLink: 'maps.app.goo.gl/abc123' });
assert.ok(pasted.ok);
if (pasted.ok) assert.equal(pasted.value.reviewUrl, 'https://maps.app.goo.gl/abc123');
const notGoogle = parseOnboardingBusiness({ name: 'Brew Lab', category: 'Cafe', city: 'Pune', reviewLink: 'https://evil.example/google.com' });
assert.equal(notGoogle.ok, false);
assert.equal(parseOnboardingBusiness({ name: 'Brew Lab', category: 'Cafe', city: 'Pune' }).ok, false, 'needs Google place or link');
assert.equal(parseOnboardingBusiness({ name: 'B', category: 'Cafe', city: 'Pune', placeId: PLACE }).ok, false, 'name too short');
assert.equal(parseOnboardingBusiness({ name: 'Brew Lab', category: 'Cafe', city: '', placeId: PLACE }).ok, false, 'city required');
assert.equal(parseOnboardingBusiness({ name: 'Brew Lab', category: 'Cafe', city: 'Pune', placeId: 'bad id!' }).ok, false, 'bad place id ignored, so no link');
assert.equal(parseOnboardingBusiness(null).ok, false);
assert.equal(parseOnboardingBusiness({ name: 'Brew Lab', city: 'Pune', placeId: PLACE }).ok, false, 'business type required');
const typed = parseOnboardingBusiness({ name: 'Brew Lab', category: '  Home   decor store ', city: 'Pune', placeId: PLACE });
assert.ok(typed.ok && typed.value.category === 'Home decor store', 'any typed business type is kept');

// Google link hosts
for (const ok of ['https://www.google.com/maps/place/x', 'https://g.page/r/abc', 'https://maps.app.goo.gl/x', 'https://search.google.com/local/writereview?placeid=x', 'https://www.google.co.in/maps']) {
  assert.equal(isGoogleLink(ok), true, ok);
}
for (const bad of ['http://www.google.com/maps', 'https://google.com.evil.io/x', 'https://notgoogle.com', 'javascript:alert(1)', '']) {
  assert.equal(isGoogleLink(bad), false, bad);
}

// City from a Google address
assert.equal(guessCity('12, MG Road, Indiranagar, Bengaluru, Karnataka 560038, India'), 'Bengaluru');
assert.equal(guessCity('Shop 4, C-Scheme, Jaipur, Rajasthan 302001, India'), 'Jaipur');
assert.equal(guessCity('Connaught Place, New Delhi, Delhi, India'), 'New Delhi');
assert.equal(guessCity(''), '');

// Page address
assert.equal(slugBase('Café Délice & Co.'), 'cafe-delice-co');
assert.equal(slugBase('!!!'), 'business');

console.log('onboarding input: ok');
