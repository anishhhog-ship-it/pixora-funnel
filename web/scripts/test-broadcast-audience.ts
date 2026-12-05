import assert from 'node:assert/strict';
import { categoryMatches, cleanLink, inAudience, isExpoPushToken, parseBroadcast } from '../src/services/broadcastAudience';

// Message checks
assert.equal(parseBroadcast({ title: 'Hi', message: 'Hello there' }).ok, false, 'title too short');
assert.equal(parseBroadcast({ title: 'Big offer', message: 'Hey' }).ok, false, 'message too short');
assert.equal(parseBroadcast({ title: 'Big offer', message: 'Start selling online', link: 'javascript:alert(1)' }).ok, false, 'bad link');
const ok = parseBroadcast({ title: 'Ready to sell online?', message: 'Start your e-commerce journey. We have an offer for you.', link: '/dashboard/store', audience: { category: 'Home decor', plan: 'live', joinedWithinDays: '30' } });
assert.ok(ok.ok);
if (ok.ok) {
  assert.equal(ok.value.audience.plan, 'live');
  assert.equal(ok.value.audience.joinedWithinDays, 30);
}
assert.equal(cleanLink('https://example.com/a'), 'https://example.com/a');
assert.equal(cleanLink('http://example.com'), '', 'https only');
assert.equal(cleanLink('//evil.com'), '');

// Business type matching
assert.equal(categoryMatches('Home Decor & Furnishing', 'home decor'), true);
assert.equal(categoryMatches('Curtain and carpet store', 'Home decor'), true, 'same family');
assert.equal(categoryMatches('Café & Coffee Roastery', 'cafe'), true, 'built-in type');
assert.equal(categoryMatches('Restaurant & Fine Dining', 'Home decor'), false);
assert.equal(categoryMatches('Anything', ''), true, 'empty = everyone');
assert.equal(categoryMatches(null, 'cafe'), false);

// Audience filters
const now = Date.parse('2026-12-05T00:00:00Z');
const row = { category: 'Home decor store', city: 'Jaipur', plan_status: 'active', created_at: '2026-11-20T00:00:00Z' };
assert.equal(inAudience(row, { category: 'home decor', city: 'jaipur', plan: 'live', joinedWithinDays: 30 }, now), true);
assert.equal(inAudience(row, { category: '', city: '', plan: 'preview', joinedWithinDays: 0 }, now), false, 'plan');
assert.equal(inAudience(row, { category: '', city: 'Pune', plan: 'all', joinedWithinDays: 0 }, now), false, 'city');
assert.equal(inAudience(row, { category: '', city: '', plan: 'all', joinedWithinDays: 7 }, now), false, 'joined too long ago');

assert.equal(isExpoPushToken('ExponentPushToken[abcdefghijk12345]'), true);
assert.equal(isExpoPushToken('not-a-token'), false);

console.log('broadcast audience: ok');
