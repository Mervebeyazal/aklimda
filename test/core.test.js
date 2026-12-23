import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apply, cleanBox, cleanState, COLS, EMPTY, freeSpot, isDate, overlaps, place, propose, safeUrl, TYPES } from '../public/core.js';
import { findDate, fold, ground, localPlan } from '../public/rules.js';
import { matches } from './golden/karsilastir.js';

const golden = JSON.parse(readFileSync(new URL('./golden/niyetler.json', import.meta.url)));
const board = cleanState({ seq: 3, boxes: golden.tuval });
const ask = (niyet, state = EMPTY, picked) => propose(state, localPlan(niyet, state, { today: golden.today, picked }), niyet);
const run = (niyetler, state = EMPTY) => niyetler.reduce((s, n) => ask(n, s).reduce(apply, s), state);
const noOverlap = (boxes) => boxes.every((a, i) => boxes.slice(i + 1).every((b) => !overlaps(a, b)));

test('golden: yeni kutu niyetleri', async (t) => {
  for (const { niyet, beklenen } of golden.olustur) await t.test(niyet, () => {
    const ops = ask(niyet);
    assert.ok(ops.every((o) => o.op === 'create'));
    assert.ok(matches(beklenen, ops.map((o) => o.box)), JSON.stringify(ops.map((o) => o.box)));
  });
});

test('golden: var olan kutuyu değiştiren niyetler', async (t) => {
  for (const { niyet, beklenen } of golden.degistir) await t.test(niyet, () => {
    const ops = ask(niyet, board);
    assert.equal(ops.length, 1);
    assert.ok(matches(beklenen, ops[0]), JSON.stringify(ops[0]));
  });
});

test('metamorfik: boşluk, büyük harf ve son noktalama sonucu değiştirmez', () => {
  const shape = (ops) => ops.map(({ op, id, geo, box }) => ({ op, id, geo, box: box && { ...box, niyet: 0, title: fold(box.title), text: fold(box.text ?? ''), city: fold(box.city ?? '') } }));
  const variants = [(s) => `  ${s}  `, (s) => s.replace(/ /g, '   '), (s) => s.toLocaleUpperCase('tr'), (s) => s.toLocaleLowerCase('tr'), (s) => s + '!!', (s) => s.normalize('NFD')];
  const list = ['Final 15 Ocak geri sayım koy', 'İstanbul hava durumu', 'Kahve sayacı ekle', 'Pomodoro 50 dk', 'su sayacını sil', 'finali büyüt', 'su sayacını mavi yap', 'geri sayıma ilerleme çubuğu ekle'];
  for (const n of list) for (const v of variants) assert.deepEqual(shape(ask(v(n), board)), shape(ask(n, board)), v(n));
});

test('metamorfik: ilgisiz bir kutu eklemek hedefi değiştirmez', () => {
  const more = run(['İstanbul hava durumu'], board);
  for (const { niyet, beklenen } of golden.degistir) assert.equal(ask(niyet, more)[0].id, beklenen.id, niyet);
});

test('determinizm: aynı durum ve aynı niyet hep aynı sonucu verir', () => {
  for (const { niyet } of golden.olustur) assert.deepEqual(ask(niyet), ask(niyet));
});

test('şema kapısı: katalog dışı ve zararlı çıktı kutu olmaz', () => {
  for (const bad of [null, 'x', {}, { type: 'script' }, { type: '__proto__' }, { type: 'constructor' }, { type: 'gerisayim', date: 'yarın' }, { type: 'gerisayim', date: '2027-02-30' }, { type: 'link', url: 'javascript:alert(1)' }, { type: 'link', url: 'data:text/html,x' }, { type: 'grafik', points: [] }]) assert.equal(cleanBox(bad), null, JSON.stringify(bad));
  const b = cleanBox({ type: 'not', title: 'a'.repeat(999), text: '<img src=x onerror=alert(1)>', onclick: 'x', color: 'url(x)' });
  assert.equal(b.title.length, 60); assert.equal(b.onclick, undefined); assert.equal(b.color, 'sari');
  assert.equal(b.text, '<img src=x onerror=alert(1)>', 'metin olduğu gibi kalır, HTML olarak basılmaz');
});

test('şema kapısı: bozuk model planı tuvali değiştirmez', () => {
  for (const plan of [null, {}, { ops: 'x' }, { ops: [null, 5, { op: 'uçur' }] }, { ops: [{ op: 'update', id: 'k99', box: { title: 'x' } }] }, { ops: [{ op: 'delete', id: 'yok' }] }, { ops: [{ op: 'create' }] }]) assert.deepEqual(propose(board, plan), []);
  assert.equal(propose(board, { ops: [{ op: 'update', id: 'k1', box: { type: 'not' } }] })[0].box.type, 'gerisayim', 'tür sonradan değişmez');
});

test('ızgara: 2000 rastgele işlemden sonra kutular çakışmaz ve taşmaz', () => {
  let seed = 301; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  let s = EMPTY;
  for (let i = 0; i < 2000; i++) {
    const id = s.boxes.length ? s.boxes[rnd(s.boxes.length)].id : 'k0', r = rnd(10);
    const op = r < 3 && s.boxes.length < 25 ? { op: 'create', box: { type: TYPES[rnd(TYPES.length)], points: [{ l: 'a', v: 1 }], url: 'a.com' } } : r < 4 ? { op: 'delete', id } : { op: 'layout', id, dx: rnd(15) - 7, dy: rnd(15) - 7, dw: rnd(7) - 3, dh: rnd(7) - 3 };
    s = propose(s, { ops: [op] }).reduce(apply, s);
    assert.ok(noOverlap(s.boxes), `işlem ${i}`);
    assert.ok(s.boxes.every((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= COLS));
  }
});

test('ızgara: taşınan kutu istenen yere oturur, yer aranırken boşluk dolar', () => {
  const moved = place(board.boxes, 'k3', { x: 0, y: 0 });
  assert.deepEqual([moved[2].x, moved[2].y, moved[0].y], [0, 0, 4]);
  assert.deepEqual(freeSpot(board.boxes, 3, 4), { x: 9, y: 0 });
});

test('liste güncellenince işaretli maddeler işaretli kalır', () => {
  const s = { ...board, boxes: board.boxes.map((b) => (b.id === 'k2' ? { ...b, items: [{ t: 'oracle', d: true }, { t: 'golden', d: false }] } : b)) };
  assert.deepEqual(propose(s, { ops: [{ op: 'update', id: 'k2', box: { items: ['oracle', 'golden', 'yeni'] } }] })[0].box.items.map((i) => i.d), [true, false, false]);
});

test('kutu seçiliyken kısa istek o kutuya gider', () => {
  assert.equal(ask('büyüt', board, 'k2')[0].id, 'k2');
  assert.equal(ask('snapshot', board, 'k2')[0].box.items.at(-1).t, 'snapshot');
  assert.equal(ask('sil', board, 'k1')[0].op, 'delete');
});

test('kutu, kendisini oluşturan istekleri hatırlar', () => {
  const s = run(['Final 15 Ocak geri sayım koy', 'finale ilerleme çubuğu ekle']);
  assert.deepEqual(s.boxes[0].niyet, ['Final 15 Ocak geri sayım koy', 'finale ilerleme çubuğu ekle']);
});

test('kalıcılık: kaydedip okumak tuvali değiştirmez, bozuk kayıt ayıklanır', () => {
  assert.deepEqual(cleanState(JSON.parse(JSON.stringify(board))), board);
  assert.equal(cleanState({ boxes: 'x' }), null);
  assert.equal(cleanState({ seq: 1, boxes: [{ id: 'k1', type: 'yok' }, { id: '<b>', type: 'saat' }, { id: 'k2', type: 'saat' }, { id: 'k2', type: 'saat' }] }).boxes.length, 1);
});

test('tarih: sınır değerler', () => {
  const d = (s, t = '2026-12-22') => findDate(s, t)?.date ?? null;
  assert.equal(d('22 Aralık'), '2026-12-22'); assert.equal(d('21 Aralık'), '2027-12-21');
  assert.equal(d('31 Şubat'), null); assert.equal(d('29 Şubat 2028'), '2028-02-29'); assert.equal(d('29.02.2027'), null);
  assert.equal(d('yarın', '2026-12-31'), '2027-01-01'); assert.equal(d('salı'), '2026-12-29'); assert.equal(d('cumartesi'), '2026-12-26'); assert.equal(d('2 hafta sonra'), '2027-01-05');
  assert.equal(isDate('2027-13-01'), false);
  assert.equal(safeUrl('samsun.edu.tr'), 'https://samsun.edu.tr/');
});

test('model planı: söylenmeyen tarih ve şehir silinir, söylenen kalır', () => {
  const plan = (box, op = 'create') => ({ ops: [{ op, id: 'k1', box: { ...box } }] });
  const g = (p, s) => ground(p, s, golden.today).ops[0].box;
  const cd = { type: 'gerisayim', title: 'x', date: '2026-12-30', time: '00:00' };
  assert.deepEqual(g(plan(cd), 'Final haftamı planla'), { ...cd, date: '', time: '' });
  assert.equal(g(plan(cd), 'Final 15 Ocak geri sayım koy').date, '2027-01-15', 'yanlış hesaplanan tarih düzeltilir');
  assert.equal(g(plan({ ...cd, date: '2026-12-31' }), 'Yılbaşına geri sayım').date, '2026-12-31');
  assert.equal(g(plan(cd, 'update'), 'finali mavi yap').date, null, 'güncellemede eski tarih korunur');
  assert.equal(g(plan({ type: 'hava', city: 'İstanbul' }), 'Hava durumu').city, '');
  assert.equal(g(plan({ type: 'hava', city: 'Samsun' }), "SAMSUN'da hava nasıl").city, 'Samsun');
  assert.doesNotThrow(() => { ground(null, 'a', golden.today); ground({ ops: [null, 3] }, 'a', golden.today); });
});
