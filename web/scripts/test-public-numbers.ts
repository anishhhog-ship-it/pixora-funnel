import assert from 'node:assert/strict';
import { todayInIndia, validatePublicNumbers } from '../src/services/publicNumbersRules';

const now = new Date('2026-12-02T06:00:00Z');

// Headline numbers only; ranking hidden.
let r = validatePublicNumbers({ liveFunnels: '499', reviewsDelivered: '43,892' }, now);
assert.deepEqual(r.errors, []);
assert.deepEqual(r.value, { liveFunnels: 499, reviewsDelivered: 43892, rankedFirstCount: null, rankedFirstSearch: null, rankedFirstCheckedOn: null });

// All three ranking fields -> shown.
r = validatePublicNumbers({ liveFunnels: 499, reviewsDelivered: 43892, rankedFirstCount: '40', rankedFirstSearch: '  restaurants   near me, Jaipur ', rankedFirstCheckedOn: '2026-12-01' }, now);
assert.deepEqual(r.errors, []);
assert.equal(r.value?.rankedFirstCount, 40);
assert.equal(r.value?.rankedFirstSearch, 'restaurants near me, Jaipur');

// Partial ranking is rejected (no unproven #1 claim).
r = validatePublicNumbers({ liveFunnels: 1, reviewsDelivered: 1, rankedFirstCount: 40 }, now);
assert.equal(r.value, undefined);
assert.match(r.errors.join(' '), /all three/);
r = validatePublicNumbers({ liveFunnels: 1, reviewsDelivered: 1, rankedFirstSearch: 'cafes Jaipur', rankedFirstCheckedOn: '2026-12-01' }, now);
assert.equal(r.value, undefined);

// Future date, bad date, negative, fractional, missing headline numbers.
assert.match(validatePublicNumbers({ liveFunnels: 1, reviewsDelivered: 1, rankedFirstCount: 2, rankedFirstSearch: 'cafes Jaipur', rankedFirstCheckedOn: '2026-12-03' }, now).errors.join(' '), /future/);
assert.match(validatePublicNumbers({ liveFunnels: 1, reviewsDelivered: 1, rankedFirstCount: 2, rankedFirstSearch: 'cafes Jaipur', rankedFirstCheckedOn: '2026-13-40' }, now).errors.join(' '), /valid date/);
assert.ok(validatePublicNumbers({ liveFunnels: -1, reviewsDelivered: 1 }, now).errors.length > 0);
assert.ok(validatePublicNumbers({ liveFunnels: 1.5, reviewsDelivered: 1 }, now).errors.length > 0);
assert.ok(validatePublicNumbers({ reviewsDelivered: 1 }, now).errors.length > 0);
assert.ok(validatePublicNumbers(null, now).errors.length > 0);

// Same day in India counts as today (06:00 UTC = 11:30 IST on 2 Dec).
assert.equal(todayInIndia(now), '2026-12-02');
assert.deepEqual(validatePublicNumbers({ liveFunnels: 1, reviewsDelivered: 1, rankedFirstCount: 2, rankedFirstSearch: 'cafes Jaipur', rankedFirstCheckedOn: '2026-12-02' }, now).errors, []);
// 20:00 UTC on 1 Dec is already 2 Dec in India.
assert.equal(todayInIndia(new Date('2026-12-01T20:00:00Z')), '2026-12-02');

console.log('public numbers validation: ok');
