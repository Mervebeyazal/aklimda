// Golden seti gerçek modelde çalıştırır ve docs/AI_DEGERLENDIRME.md yazar. .env içinde GROQ_API_KEY gerekir.
import { readFile, writeFile } from 'node:fs/promises';
import { cleanState, EMPTY, propose } from '../public/core.js';
import { ground } from '../public/rules.js';
import { matches } from '../test/golden/karsilastir.js';
try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* ortam değişkeni de olur */ }
const { default: handler } = await import('../api/plan.js');
if (!process.env.GROQ_API_KEY && !process.env.LLM_API_KEY) { console.error('Anahtar yok: .env.example dosyasını .env olarak kopyalayıp GROQ_API_KEY değerini doldur.'); process.exit(1); }

const golden = JSON.parse(await readFile(new URL('../test/golden/niyetler.json', import.meta.url)));
const board = cleanState({ seq: 3, boxes: golden.tuval });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Model başlığı farklı yazabilir; başlık ve konum alanlar puanına katılmaz.
const fields = (w) => { if (Array.isArray(w)) return w.map(fields); if (!w || typeof w !== 'object') return w; const { title, geo, ...rest } = w; if (w.type === 'liste' && !w.items?.length) delete rest.items; return rest.box ? { ...rest, box: fields(rest.box) } : rest; };
let n = 0;
async function ask(input, state) {
  for (let i = 0; ; i++) {
    const res = { setHeader() {}, status(s) { this.code = s; return this; }, json(o) { this.body = o; return this; } };
    const t = performance.now();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': 'eval' + n++ }, body: { input, today: golden.today, boxes: state.boxes.map(({ niyet, ...b }) => b) } }, res);
    if (res.code !== 429 || i === 4) return { ...res, ms: Math.round(performance.now() - t) };
    await wait(15000);
  }
}
const rows = [];
for (const [state, list] of [[EMPTY, golden.olustur], [board, golden.degistir]]) for (const { niyet, beklenen } of list) {
  const r = await ask(niyet, state), ops = r.code === 200 ? propose(state, ground(r.body, niyet, golden.today), niyet) : [];
  const want = Array.isArray(beklenen) ? beklenen.map((box) => ({ op: 'create', box })) : [beklenen];
  const kind = ops.length === want.length && want.every((w, i) => w.op === ops[i].op && (w.id === undefined || w.id === ops[i].id) && (!w.box?.type || w.box.type === ops[i].box?.type));
  rows.push({ niyet, kind, field: kind && matches(fields(want), ops), ms: r.ms, tok: r.body?.usage?.total_tokens || 0, got: r.code === 200 ? ops.map((o) => o.op + (o.box ? ':' + o.box.type : '')).join(', ') || 'işlem yok' : 'HTTP ' + r.code });
  console.log(kind ? '✓' : '✗', niyet, '→', rows.at(-1).got); await wait(1500);
}
const pct = (k) => `${rows.filter((r) => r[k]).length}/${rows.length}`;
const ms = rows.map((r) => r.ms).sort((a, b) => a - b), tok = rows.reduce((s, r) => s + r.tok, 0);
await writeFile(new URL('../docs/AI_DEGERLENDIRME.md', import.meta.url), `# Yapay zekâ modu değerlendirmesi

\`npm run eval\` çıktısı, ${new Date().toISOString().slice(0, 16)} UTC, model: ${process.env.LLM_MODEL || 'openai/gpt-oss-120b'}

- Doğru işlem ve tür: **${pct('kind')}**
- Alanlar da doğru: **${pct('field')}** (başlık metni sayılmaz)
- Süre: ortanca ${ms[ms.length >> 1]} ms, en uzun ${ms.at(-1)} ms
- Niyet başına ortalama token: ${Math.round(tok / rows.length)}

| Niyet | Tür | Alanlar | Model ne yaptı |
|---|---|---|---|
${rows.map((r) => `| ${r.niyet} | ${r.kind ? '✓' : '✗'} | ${r.field ? '✓' : '✗'} | ${r.got} |`).join('\n')}
`);
console.log(`\nTür ${pct('kind')}, alanlar ${pct('field')}. Rapor: docs/AI_DEGERLENDIRME.md`);
