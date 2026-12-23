import { COLS, CATALOG, EMPTY, MIN, apply, cleanBox, cleanState, place, propose } from './core.js';
import { ground, localPlan } from './rules.js';
import { WIDGETS, h, today } from './widgets.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const ROW = 40;
let state = EMPTY, user = '', pending = [], undo = [], target = null, busy = null, log = [];
const nodes = new Map();

/* ---------- Durum ---------- */

const persist = () => store.save({ ...state, log }).catch(() => tell('Kaydedilemedi: tarayıcının depolama alanı dolu ya da kapalı.', true));
function set(next, { history = true } = {}) {
  if (history) { undo.push(state); if (undo.length > 40) undo.shift(); }
  state = next; persist(); render();
}
const patchBox = (id, p, focus) => {
  set({ ...state, boxes: state.boxes.map((b) => (b.id === id ? { ...b, ...cleanBox({ ...b, ...p }), ...('endsAt' in p ? { endsAt: p.endsAt, left: p.left } : {}) } : b)) });
  if (focus) nodes.get(id)?.el.querySelector(focus)?.focus();
};
const view = () => pending.filter((o) => o.op !== 'delete').reduce(apply, state);

// Defter: ne istendi, ne karar verildi. Tuvalle birlikte saklanır, geri alma defteri silmez.
function note(who, m) {
  log = [...log, { t: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }), who, m }].slice(-60);
  persist(); renderLog();
}
function renderLog() {
  $('log').replaceChildren(...log.map((l) => h('li', { cls: l.who }, h('time', {}, l.t), h('span', {}, l.m))));
  $('log').scrollTop = $('log').scrollHeight;
}

function tell(msg, bad = false) { $('say').textContent = msg; $('say').classList.toggle('bad', bad); }

/* ---------- Çizim ---------- */

const narrow = () => $('canvas').clientWidth < 640;

function render() {
  const { boxes } = view(), one = narrow();
  const canvas = $('canvas');
  canvas.classList.toggle('one', one);
  const order = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  for (const [id, n] of nodes) if (!boxes.some((b) => b.id === id)) { n.stop(); n.el.remove(); nodes.delete(id); }
  for (const b of order) {
    const wait = pending.find((o) => o.id === b.id);
    const { x, y, w, h: rows, ...content } = b;
    const sig = JSON.stringify([content, wait?.op, target === b.id]);
    let n = nodes.get(b.id);
    if (!n || n.sig !== sig) {
      const typing = n?.el.contains(document.activeElement) && document.activeElement.matches('textarea');
      if (!(typing && n)) {
        const made = card(b, wait);
        if (n) { n.stop(); n.el.replaceWith(made.el); } else canvas.append(made.el);
        nodes.set(b.id, (n = { ...made, sig }));
      }
    }
    setGeo(n.el, b, one);
  }
  if (one) order.forEach((b) => canvas.append(nodes.get(b.id).el));
  const rowsUsed = Math.max(0, ...boxes.map((b) => b.y + b.h));
  $('floor').style.top = one ? '' : `calc(${rowsUsed + 3} * var(--row))`;
  $('blank').hidden = boxes.length > 0;
  $('ideas').hidden = boxes.length > 0;
  $('undo').disabled = !undo.length;
  renderAsk();
}

function setGeo(el, b, one) {
  if (one) { el.style.cssText = `min-height:calc(${b.h} * var(--row))`; return; }
  el.style.cssText = `left:calc(${b.x} * 100% / ${COLS});top:calc(${b.y} * var(--row));width:calc(${b.w} * 100% / ${COLS});height:calc(${b.h} * var(--row))`;
}

const ASK = { create: ['Saklayayım mı?', 'Evet', 'Hayır'], update: ['Böyle kalsın mı?', 'Evet', 'Hayır'], delete: ['Sileyim mi?', 'Evet, sil', 'Hayır'] };

function card(b, wait) {
  const timers = [];
  const ctx = { patch: (p, focus) => patchBox(b.id, p, focus), every: (fn) => timers.push(setInterval(fn, 1000)) };
  const bar = h('header', { cls: 'bar', tabindex: wait ? null : '0', role: wait ? null : 'group', 'aria-label': wait ? null : `${b.title}, ${CATALOG[b.type].ad}. Ok tuşları taşır, Shift ve ok tuşları boyutlandırır.` }, h('h2', {}, b.title));
  if (!wait) bar.append(
    h('button', { cls: 'tool', type: 'button', 'aria-label': b.title + ' kutusunu iyileştir', title: 'İyileştir', onclick: () => pick(b.id) }, '✎'),
    h('button', { cls: 'tool', type: 'button', 'aria-label': b.title + ' kutusunu sil', title: 'Sil', onclick: () => remove(b.id) }, '×'));
  const body = h('div', { cls: 'body' }, WIDGETS[b.type](b, ctx));
  if (wait) body.inert = true;
  const el = h('article', { cls: `box${wait ? ' wait ' + wait.op : ''}${target === b.id ? ' picked' : ''}`, 'data-id': b.id, 'data-type': b.type, 'data-color': b.color }, h('div', { cls: 'spine', 'aria-hidden': 'true' }, CATALOG[b.type].kod + b.id.slice(1).padStart(2, '0')), h('div', { cls: 'in' }, bar, body));
  const [spine, inner] = el.children;
  if (wait) {
    const [q, yes, no] = ASK[wait.op];
    inner.append(h('div', { cls: 'ask' }, h('span', {}, q), h('button', { cls: 'yes', type: 'button', onclick: () => decide([wait], true) }, yes), h('button', { type: 'button', onclick: () => decide([wait], false) }, no)));
  } else {
    const grip = h('span', { cls: 'grip', 'aria-hidden': 'true', title: 'Boyutlandır' });
    inner.append(grip);
    drag(bar, b.id, false); drag(spine, b.id, false); drag(grip, b.id, true); keys(bar, b.id);
  }
  return { el, stop: () => timers.forEach(clearInterval) };
}

/* ---------- Onay ---------- */

function decide(ops, yes) {
  const names = ops.map((o) => `“${(o.box || state.boxes.find((b) => b.id === o.id)).title}”`).join(', ');
  pending = pending.filter((o) => !ops.includes(o));
  note('pano', `${names} ${!yes ? (ops[0].op === 'create' ? 'panoya alınmadı' : 'olduğu gibi kaldı') : ops.length > 1 ? 'panoya işlendi' : { create: 'saklandı', update: 'değişti', delete: 'silindi' }[ops[0].op]}.`);
  if (yes) {
    const start = { ...ops.reduce(apply, state) };
    start.boxes = start.boxes.map((b) => (b.type === 'gerisayim' && b.date && !b.start ? { ...b, start: today() } : b));
    set(start); tell(ops.length > 1 ? `${ops.length} değişiklik panoda.` : ops[0].op === 'delete' ? 'Silindi. Geri al ile dönebilirsin.' : "Panoda.");
  } else { render(); tell('Vazgeçtim, pano aynı kaldı.'); }
  if (!pending.length) $('q').focus();
}

function renderAsk() {
  $('all').hidden = pending.length < 2;
  $('all').firstElementChild.textContent = `${pending.length} öneri var.`;
  const t = state.boxes.find((b) => b.id === target);
  if (!t) target = null;
  $('target').hidden = !t;
  if (t) {
    $('target-name').textContent = t.title;
    $('trail').replaceChildren(...t.niyet.map((n) => h('li', {}, n)));
  }
  $('q').placeholder = t ? 'Bu kutuda ne değişsin?' : 'Aklında ne var?';
}

function pick(id) { target = target === id ? null : id; render(); $('q').focus(); }
function remove(id) { const b = state.boxes.find((x) => x.id === id); set(apply(state, { op: 'delete', id })); note('pano', `“${b.title}” silindi.`); tell(`“${b.title}” silindi. Geri al ile dönebilirsin.`); }

/* ---------- Taşı ve boyutlandır ---------- */

function drag(handle, id, resize) {
  handle.addEventListener('pointerdown', (e) => {
    if (e.button || narrow() || e.target.closest('button') || pending.length) return;
    const from = state.boxes.find((b) => b.id === id), base = state, el = nodes.get(id).el;
    const cw = $('canvas').clientWidth / COLS, r = el.getBoundingClientRect();
    let last = '';
    handle.setPointerCapture(e.pointerId); el.classList.add('held');
    const move = (m) => {
      const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY;
      const geo = resize ? { w: from.w + Math.round(dx / cw), h: from.h + Math.round(dy / ROW) } : { x: from.x + Math.round(dx / cw), y: from.y + Math.round(dy / ROW) };
      if (resize) { geo.w = Math.min(COLS - from.x, Math.max(MIN.w, geo.w)); }
      const k = JSON.stringify(geo);
      if (k !== last) { last = k; state = { ...base, boxes: place(base.boxes, id, geo) }; render(); el.classList.add('held'); }
      if (resize) { el.style.width = r.width + dx + 'px'; el.style.height = r.height + dy + 'px'; }
      else el.style.transform = `translate(${dx - (state.boxes.find((b) => b.id === id).x - from.x) * cw}px, ${dy - (state.boxes.find((b) => b.id === id).y - from.y) * ROW}px)`;
    };
    const end = () => {
      handle.removeEventListener('pointermove', move); el.classList.remove('held');
      const next = state; state = base;
      if (next !== base) set(next); else render();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', end, { once: true });
  });
}

function keys(bar, id) {
  bar.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.target !== bar || pending.length) return;
    if (e.key === 'Delete') return remove(id);
    if (!d) return;
    e.preventDefault();
    const b = state.boxes.find((x) => x.id === id);
    set({ ...state, boxes: place(state.boxes, id, e.shiftKey ? { w: Math.min(COLS - b.x, b.w + d[0]), h: b.h + d[1] } : { x: b.x + d[0], y: b.y + d[1] }) });
  });
}

/* ---------- Niyet ---------- */

function mode(text, kind) { $('mode').textContent = text; $('mode').dataset.kind = kind; }

async function askModel(input, signal) {
  const boxes = state.boxes.map(({ niyet, endsAt, left, start, ...b }) => b);
  const r = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input, today: today(), target, boxes }), signal });
  if (!r.ok) throw Object.assign(new Error('api'), { status: r.status });
  return r.json();
}

async function intend(input) {
  busy?.abort(); busy = new AbortController();
  const mine = busy, timer = setTimeout(() => mine.abort('süre'), 15000);
  note('sen', input); pending = []; render(); $('ask').classList.add('busy'); tell('Düşünüyorum…');
  let plan, ops = [], warn = '';
  try {
    plan = await askModel(input, mine.signal);
    if (mine !== busy) return;
    ops = propose(state, ground(plan, input, today()), input); mode('Yapay zekâ', 'ai');
    if (!ops.length && (!plan?.say || plan.ops?.length)) { warn = 'Yapay zekâdan kullanılamayan bir yanıt geldi, yerel kurallarla denedim. '; plan = null; }
  } catch (e) {
    if (mine !== busy) return;
    plan = null;
    const off = [404, 405, 501, 503].includes(e.status);
    warn = off ? '' : e.status === 429 ? 'Yapay zekâ şu an yoğun, yerel kurallarla denedim. ' : mine.signal.aborted ? 'Yapay zekâ zamanında yanıt vermedi, yerel kurallarla denedim. ' : 'Yapay zekâya ulaşamadım, yerel kurallarla denedim. ';
  } finally { clearTimeout(timer); }
  if (!plan) {
    mode('Yerel kurallar (yapay zekâ kapalı)', 'local');
    plan = localPlan(input, state, { today: today(), picked: target });
    ops = propose(state, plan, input);
  }
  $('ask').classList.remove('busy'); busy = null;

  // Taşıma ve boyut geri alınabilir, bu yüzden sorulmadan uygulanır.
  const moves = ops.filter((o) => o.op === 'layout');
  pending = ops.filter((o) => o.op !== 'layout');
  if (moves.length) set(moves.reduce(apply, state)); else render();
  if (pending.length) { target = null; render(); nodes.get(pending[0].id)?.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  $('q').value = '';
  const said = String(plan.say || '').slice(0, 240);
  tell(warn + (said || (pending.length > 1 ? 'Şunları önerdim. Tek tek ya da hepsini birden sakla.' : pending.length ? 'Önizlemeyi panoya koydum.' : moves.length ? 'Yerleşimi değiştirdim.' : 'Bunu yapamadım, başka türlü söyler misin?')), !!warn);
}

/* ---------- Oturum ---------- */

function open({ name, state: s, fresh }) {
  user = name; state = s; undo = []; pending = []; target = null; log = s.log || []; renderLog();
  $('login').hidden = true; $('app').hidden = false; $('who').textContent = name;
  mode('', ''); tell(fresh ? 'Panon hazır. Aklında ne var?' : ''); render(); $('q').focus();
}

$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('enter'); btn.disabled = true; $('login-msg').textContent = 'Açılıyor…';
  try { open(await store.login($('name').value, $('pass').value)); $('login-msg').textContent = ''; }
  catch (err) { $('login-msg').textContent = err.message === 'parola' ? 'Bu ad kayıtlı ama parola tutmuyor.' : err.message === 'bozuk' ? 'Bu adın kaydı bozulmuş. Başka bir adla gir.' : 'Tarayıcı kayda izin vermedi. Gizli modu kapatıp dene.'; }
  $('pass').value = ''; btn.disabled = false;
});
$('name').addEventListener('input', () => { $('login-msg').textContent = !$('name').value.trim() ? '' : store.known($('name').value) ? 'Tekrar hoş geldin. Parolanı yaz.' : 'Yeni ad: boş bir pano açılacak.'; });

$('out').addEventListener('click', async () => { await store.logout(); location.reload(); });
$('undo').addEventListener('click', back);
function back() { if (!undo.length) return; pending = []; state = undo.pop(); persist(); render(); tell('Geri aldım.'); }
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.closest('input,textarea') && !$('app').hidden) { e.preventDefault(); back(); }
  if (e.key === 'Escape' && !$('app').hidden) { if (pending.length) decide([...pending], false); else if (target) pick(target); }
});

$('ask').addEventListener('submit', (e) => { e.preventDefault(); const v = $('q').value.trim(); if (v) intend(v); });
$('untarget').addEventListener('click', () => pick(target));
$('all-yes').addEventListener('click', () => decide([...pending], true));
$('all-no').addEventListener('click', () => decide([...pending], false));
$('ideas').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { $('q').value = b.textContent; $('q').focus(); } });

$('export').addEventListener('click', () => {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...state, log }, null, 2)], { type: 'application/json' })), download: `aklimda-${today()}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); $('menu').open = false;
});
$('import').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = ''; $('menu').open = false;
  if (!file) return;
  try { const s = cleanState(JSON.parse(await file.text())); if (!s) throw 0; pending = []; set(s); tell(`Yedekten ${s.boxes.length} kutu yüklendi.`); }
  catch { tell('Bu dosya bir Aklımda yedeği değil.', true); }
});

/* ---------- Ses ---------- */

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
$('mic').hidden = !SR;
let rec = null;
$('mic').addEventListener('click', () => {
  if (rec) return rec.stop();
  rec = new SR(); rec.lang = 'tr-TR'; rec.interimResults = true;
  let final = false;
  $('mic').setAttribute('aria-pressed', 'true'); tell('Dinliyorum…');
  rec.onresult = (e) => { const r = e.results[e.results.length - 1]; $('q').value = [...e.results].map((x) => x[0].transcript).join(''); final = r.isFinal; };
  rec.onerror = (e) => tell(e.error === 'not-allowed' ? 'Mikrofon izni verilmedi. Yazarak da söyleyebilirsin.' : 'Sesi alamadım. Tekrar dene ya da yaz.', true);
  rec.onend = () => { rec = null; $('mic').setAttribute('aria-pressed', 'false'); if (final && $('q').value.trim()) $('ask').requestSubmit(); };
  rec.start();
});

new ResizeObserver(() => { if (!$('app').hidden) render(); }).observe($('canvas'));
store.resume().then((s) => { if (s) open(s); else { $('login').hidden = false; $('name').focus(); } });
