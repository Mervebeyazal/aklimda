import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import handler, { SYSTEM } from '../api/plan.js';
import { TYPES } from '../public/core.js';

const realFetch = globalThis.fetch;
let ip = 0, sent;
beforeEach(() => { process.env.GROQ_API_KEY = 'test'; delete process.env.LLM_API_KEY; sent = []; ip++; });
after(() => { globalThis.fetch = realFetch; delete process.env.GROQ_API_KEY; });

const model = (...answers) => { globalThis.fetch = async (url, o) => { sent.push({ url, body: JSON.parse(o.body), auth: o.headers.Authorization }); const a = answers.length > 1 ? answers.shift() : answers[0]; if (a instanceof Error) throw a; return typeof a === 'number' ? { ok: false, status: a } : { ok: true, json: async () => ({ choices: [{ message: { content: a } }], usage: { total_tokens: 9 } }) }; }; };
const post = async (body, method = 'POST') => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(s) { this.code = s; return this; }, json(o) { this.body = o; return this; } };
  await handler({ method, headers: { 'x-forwarded-for': String(ip) }, body: { today: '2026-12-22', boxes: [], ...body } }, res);
  return res;
};
const good = '{"ops":[{"op":"create","box":{"type":"saat"}}],"say":""}';

test('geçerli yanıt iletilir; model sabit, temperature 0', async () => {
  model(good); const r = await post({ input: 'saat' });
  assert.equal(r.code, 200); assert.equal(r.body.ops[0].box.type, 'saat');
  assert.equal(sent[0].body.temperature, 0); assert.equal(sent[0].body.seed, 42); assert.equal(sent[0].auth, 'Bearer test');
});
test('bozuk JSON ve katalog dışı tür bir kez yeniden denenir', async () => {
  model('{bozuk', good); assert.equal((await post({ input: 'saat' })).code, 200); assert.equal(sent.length, 2);
  sent = []; model('{"ops":[{"op":"create","box":{"type":"html"}}]}'); assert.equal((await post({ input: 'saat' })).code, 502); assert.equal(sent.length, 2);
});
test('hata kodları: anahtar yok 503, yoğunluk 429, zaman aşımı 504, sağlayıcı hatası 502', async () => {
  model(429); assert.equal((await post({ input: 'a' })).code, 429);
  model(500); assert.equal((await post({ input: 'a' })).code, 502);
  model(new Error('timeout')); assert.equal((await post({ input: 'a' })).code, 504);
  delete process.env.GROQ_API_KEY; assert.equal((await post({ input: 'a' })).code, 503);
});
test('girdi denetimi', async () => {
  model(good);
  assert.equal((await post({}, 'GET')).code, 405);
  for (const input of [undefined, '', '   ', 'a'.repeat(501), 5]) assert.equal((await post({ input })).code, 400);
  assert.equal((await post({ input: 'a', today: 'x' })).code, 400);
  assert.equal((await post({ input: 'a', boxes: [{ t: 'x'.repeat(40000) }] })).code, 413);
  assert.equal(sent.length, 0);
});
test('dakikada 20 istekten fazlası reddedilir', async () => {
  model(good); let last; for (let i = 0; i < 21; i++) last = await post({ input: 'a' });
  assert.equal(last.code, 429);
});
test('istem, katalogdaki her türü anlatır', () => { for (const t of TYPES) assert.match(SYSTEM, new RegExp(`\\b${t}:`)); });

test('bir kutu katalog dışıysa yalnızca o atılır, ikinci deneme farklı tohum kullanır', async () => {
  model('{"ops":[{"op":"create","box":{"type":"takvim"}},{"op":"create","box":{"type":"saat"}}]}');
  const r = await post({ input: 'plan' }); assert.equal(r.code, 200); assert.deepEqual(r.body.ops.map((o) => o.box.type), ['saat']); assert.equal(sent.length, 1);
  sent = []; model('{bozuk', good); await post({ input: 'a' }); assert.notEqual(sent[0].body.seed, sent[1].body.seed);
});
