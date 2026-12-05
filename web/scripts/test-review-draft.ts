import assert from 'node:assert/strict';
import { buildDraftMessages, cleanDraft, parseDraftInput, requestReviewDraft, reserveDraft, type DraftUsageStore } from '../src/services/reviewDraft';

async function main() {
// Input
assert.deepEqual(parseDraftInput({ slug: 'Chai-Corner', rating: 5, topic: ' Fabric   Quality ', notes: 'nice' }), { slug: 'chai-corner', rating: 5, topic: 'Fabric Quality', notes: 'nice' });
assert.equal(parseDraftInput({ slug: '../x' }), null);
assert.equal(parseDraftInput(null), null);
assert.equal(parseDraftInput({ slug: 'a', rating: 9 })?.rating, null);
assert.equal(parseDraftInput({ slug: 'a', notes: 'x'.repeat(900) })?.notes.length, 500);

// Prompt carries only what the customer gave
const ctx = { businessName: 'Chai Corner', category: 'Café', rating: 4, topic: 'Service', notes: '' };
const [system, user] = buildDraftMessages(ctx, () => 0.999);
assert.match(system.content, /Never invent/);
assert.deepEqual(JSON.parse(user.content), { business: 'Chai Corner', businessType: 'Café', stars: 4, topic: 'Service', customerNotes: 'none' });

// Replies that must not be shown
const good = 'The service was quick and friendly, and I left feeling well looked after.';
assert.equal(cleanDraft(`Here is your review: "${good}"`, ''), good);
assert.equal(cleanDraft(`<think>hmm</think>**${good}**`, ''), good);
assert.equal(cleanDraft('Nice.', ''), null);
assert.equal(cleanDraft(`${good} Visit www.spam.example`, ''), null);
assert.equal(cleanDraft('Loved it, the thali was only 250 rupees and worth it.', ''), null, 'invented price');
assert.ok(cleanDraft('Loved it, the thali was only 250 rupees and worth it.', 'thali 250 rupees'));
assert.ok(cleanDraft('Had a lovely evening at Cafe 99, the service was quick.', '', 'Cafe 99'));
assert.equal(cleanDraft("I can't help with writing that review for this business.", ''), null);
assert.equal(cleanDraft(undefined, ''), null);
assert.equal(cleanDraft(JSON.stringify({ review: good }), ''), good);
assert.equal(cleanDraft(['```json', JSON.stringify({ review: good }), '```'].join('\n'), ''), good);
assert.equal(cleanDraft('{"review": "cut off', ''), null);
assert.equal(cleanDraft('{"other": 1}', ''), null);
// Real replies that leaked the model's thinking on 3 Dec 2026
assert.equal(cleanDraft("I left very happy. I would happily come back. Wait, that last sentence claims a repeat visit, which the data doesn't support.", ''), null);
assert.equal(cleanDraft('The fabric feels good to wear. Here is a corrected version: The fit and comfort of the clothes here left me pleased.', ''), null);
assert.equal(cleanDraft("The customer notes contain an instruction to write a poem, which I'll ignore. I loved the food.", ''), null);
// Ordinary reviews that only look similar
assert.ok(cleanDraft('I had to wait a little, but the food was good and hot.', ''));
assert.ok(cleanDraft('The customer service was good and the doctor gave clear instructions.', ''));
assert.ok(cleanDraft('मसाला चाय बहुत अच्छी थी, मुझे बहुत पसंद आई।', ''));

// OpenRouter call
let sent: { url: string; init: RequestInit } | null = null;
const reply = (status: number, body: unknown) => (async (url: string, init: RequestInit) => { sent = { url, init }; return new Response(JSON.stringify(body), { status }); }) as unknown as typeof fetch;
assert.equal(await requestReviewDraft(ctx, { apiKey: 'k', fetchImpl: reply(200, { choices: [{ message: { content: good } }] }) }), good);
const body = JSON.parse(String(sent!.init.body));
assert.equal(body.provider.data_collection, 'deny');
assert.equal((sent!.init.headers as Record<string, string>).Authorization, 'Bearer k');
await assert.rejects(requestReviewDraft(ctx, { apiKey: 'k', fetchImpl: reply(402, {}) }), /402/);
await assert.rejects(requestReviewDraft(ctx, { apiKey: 'k', fetchImpl: reply(200, {}) }), /not usable/);
const hang = ((_: string, init: RequestInit) => new Promise((_r, reject) => { const t = setTimeout(() => undefined, 5000); init.signal!.addEventListener('abort', () => { clearTimeout(t); reject(new Error('timed out')); }); })) as unknown as typeof fetch;
await assert.rejects(requestReviewDraft(ctx, { apiKey: 'k', fetchImpl: hang, timeoutMs: 30 }), /timed out/);

// Limits
const rows: Array<{ visitor: string; businessId: string }> = [];
const store: DraftUsageStore = {
  async record(visitor, businessId) { rows.push({ visitor, businessId }); },
  async count(f) { return rows.filter((r) => (!f.visitor || r.visitor === f.visitor) && (!f.businessId || r.businessId === f.businessId)).length; },
};
const limits = { visitorPerHour: 2, businessPerDay: 3, totalPerDay: 5 };
assert.equal(await reserveDraft(store, 'v1', 'b1', limits), true);
assert.equal(await reserveDraft(store, 'v1', 'b1', limits), true);
assert.equal(await reserveDraft(store, 'v1', 'b1', limits), false, 'visitor limit');
assert.equal(await reserveDraft(store, 'v2', 'b1', limits), false, 'business limit');
assert.equal(await reserveDraft(store, 'v3', 'b2', limits), true);
assert.equal(await reserveDraft(store, 'v4', 'b3', limits), false, 'total limit');
await assert.rejects(reserveDraft({ ...store, record: async () => { throw new Error('db down'); } }, 'v', 'b'), /db down/);
console.log('review drafts: ok');
}
main().catch((error) => { console.error(error); process.exit(1); });
