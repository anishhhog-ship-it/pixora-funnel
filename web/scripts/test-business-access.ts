import assert from 'node:assert/strict';
import { isBusinessAccessExpired, isDraftBusiness, isPaidBusiness, resolveBusinessPlanStatus } from '../src/services/businessAccess';

const now = Date.parse('2026-12-04T10:00:00Z');
const past = '2026-12-01T10:00:00Z';
const future = '2026-12-05T10:00:00Z';

// Free preview: never expires, never counts as paid
const draft = { plan_status: 'draft', status: 'draft', trial_expires_at: null };
assert.equal(resolveBusinessPlanStatus(draft, now), 'draft');
assert.equal(isDraftBusiness(draft), true);
assert.equal(isPaidBusiness(draft, now), false);
assert.equal(isBusinessAccessExpired(draft, null, now), false);
assert.equal(isBusinessAccessExpired({ ...draft, trial_expires_at: past }, null, now), false, 'a stray old expiry does not expire a preview');

// Old 24-hour trials behave as before
assert.equal(resolveBusinessPlanStatus({ plan_status: 'trial', trial_expires_at: future }, now), 'trial');
assert.equal(resolveBusinessPlanStatus({ plan_status: 'trial', trial_expires_at: past }, now), 'expired');
assert.equal(isBusinessAccessExpired({ plan_status: 'trial', trial_expires_at: past }, null, now), true);

// Paid stays paid; unknown statuses fail closed
assert.equal(resolveBusinessPlanStatus({ plan_status: 'active' }, now), 'active');
assert.equal(isBusinessAccessExpired({ plan_status: 'active', trial_expires_at: past }, past, now), false);
assert.equal(resolveBusinessPlanStatus({ plan_status: 'something-else' }, now), 'expired');
assert.equal(isDraftBusiness({ plan_status: 'trial' }), false);
console.log('business access: ok');
