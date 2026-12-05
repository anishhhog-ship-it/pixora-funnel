import assert from 'node:assert/strict';
import { cleanCityName, extractFirstUrl, isGoogleMapsHost, parseGoogleMapsUrl, placeIdFromFeatureId } from '../src/services/googleMapsLink';

// Google's documented example: Google Sydney
assert.equal(placeIdFromFeatureId('0x6b12ae37b47f5b37:0x8eaddfcd1b32ca52'), 'ChIJN1t_tDeuEmsRUsoyG83frY4');
assert.equal(placeIdFromFeatureId('0x0:0x8eaddfcd1b32ca52'), null, 'a cid-only id is not a place');
assert.equal(placeIdFromFeatureId('nonsense'), null);

// What a share link expands to
const expanded = 'https://www.google.com/maps/place/Coffee+Island+%7C+Eros+Cinema+Churchgate/@18.93227,72.827869,733m/data=!3m2!1e3!4b1!4m6!3m5!1s0x3be7d10011613227:0x794ca4cffcdbaa6d!8m2!3d18.93227!4d72.827869!16s%2Fg%2F11ykvmvtwc?entry=tts';
const info = parseGoogleMapsUrl(expanded);
assert.equal(info.name, 'Coffee Island | Eros Cinema Churchgate');
assert.equal(info.featureId, '0x3be7d10011613227:0x794ca4cffcdbaa6d');
assert.equal(info.placeId, 'ChIJJzJhEQDR5zsRbarb_M-kTHk');
assert.equal(info.lat, 18.93227);
assert.equal(info.lng, 72.827869);

const noPin = parseGoogleMapsUrl('https://www.google.com/maps/place/Decor+Walls+Home+Solutions/data=!4m2!3m1!1s0x3bae15df95b6af93:0x6b444890ab41c867!18m1!1e1?utm_source=mstt_1');
assert.equal(noPin.name, 'Decor Walls Home Solutions');
assert.equal(noPin.placeId, 'ChIJk6-2ld8VrjsRZ8hBq5BIRGs');
assert.equal(noPin.lat, null);

assert.equal(parseGoogleMapsUrl('https://www.google.com/maps?cid=10281119596374313554').cid, '10281119596374313554');
assert.equal(parseGoogleMapsUrl('https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4').placeId, 'ChIJN1t_tDeuEmsRUsoyG83frY4');
assert.equal(parseGoogleMapsUrl('https://g.page/r/CVKqMvzP3a2OEAE/review').reviewLink, 'https://g.page/r/CVKqMvzP3a2OEAE/review');
assert.equal(parseGoogleMapsUrl('https://evil.example/maps/place/X/data=!1s0x6b12ae37b47f5b37:0x8eaddfcd1b32ca52').placeId, '', 'other hosts are ignored');

// Pasted text from the Google Maps app
assert.equal(extractFirstUrl('Coffee Island\nChurchgate, Mumbai\nhttps://maps.app.goo.gl/46EdWvobGv9RKqqs7?g_st=ac'), 'https://maps.app.goo.gl/46EdWvobGv9RKqqs7?g_st=ac');
assert.equal(extractFirstUrl('maps.app.goo.gl/abc123'), 'https://maps.app.goo.gl/abc123');
assert.equal(extractFirstUrl('no link here'), '');

// Only Google hosts are followed
for (const ok of ['maps.app.goo.gl', 'www.google.com', 'maps.google.co.in', 'search.google.com', 'g.page']) assert.equal(isGoogleMapsHost(ok), true, ok);
for (const bad of ['google.com.evil.io', 'evilgoogle.com', 'goo.gl.evil.io', 'localhost', '169.254.169.254']) assert.equal(isGoogleMapsHost(bad), false, bad);

assert.equal(cleanCityName('Jaipur Municipal Corporation'), 'Jaipur');
assert.equal(cleanCityName('Mumbai'), 'Mumbai');
assert.equal(cleanCityName('Mumbai City'), 'Mumbai');

console.log('google maps link: ok');
