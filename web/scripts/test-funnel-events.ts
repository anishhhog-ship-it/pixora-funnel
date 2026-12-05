import assert from 'node:assert/strict';
import { browserName, deviceType, isAutomatedVisitor, parseFunnelEvent } from '../src/services/funnelEvents';

// Accepted events keep only their own details
assert.deepEqual(parseFunnelEvent({ type: 'rating_selected', slug: 'Chai-Corner', rating: 5, businessId: 'someone-else', topic: 'x' }), { type: 'rating_selected', slug: 'chai-corner', details: { rating: 5 } });
assert.deepEqual(parseFunnelEvent({ type: 'google_clicked', slug: 'a', rating: 4, copied: true, googleUrl: 'https://evil' }), { type: 'google_clicked', slug: 'a', details: { rating: 4, copied: true } });
assert.deepEqual(parseFunnelEvent({ type: 'topic_selected', slug: 'a', topic: `  Fabric   ${'x'.repeat(200)}` })?.details.topic?.toString().length, 60);
assert.deepEqual(parseFunnelEvent({ type: 'funnel_loaded', slug: 'a', rating: 5 })?.details, {});
assert.deepEqual(parseFunnelEvent({ type: 'rating_selected', slug: 'a', rating: 9 })?.details, {});

// Refused
assert.equal(parseFunnelEvent({ type: 'admin_login', slug: 'a' }), null);
assert.equal(parseFunnelEvent({ type: 'toString', slug: 'a' }), null);
assert.equal(parseFunnelEvent({ type: 'menu_view', slug: '../x' }), null);
assert.equal(parseFunnelEvent({ type: 'menu_view' }), null);
assert.equal(parseFunnelEvent(null), null);

// Link previews and scripts are not visitors
for (const ua of [
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'WhatsApp/2.23.20.0',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
  'curl/8.4.0', '', null,
]) assert.equal(isAutomatedVisitor(ua), true, String(ua));
const instagram = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0';
const android = 'Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
assert.equal(isAutomatedVisitor(instagram), false);
assert.equal(isAutomatedVisitor(android), false);
assert.equal(deviceType(instagram), 'mobile');
assert.equal(deviceType('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), 'tablet');
assert.equal(browserName(instagram), 'Instagram');
assert.equal(browserName(android), 'Chrome');
console.log('funnel events: ok');
