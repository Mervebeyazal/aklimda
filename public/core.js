// Saf çekirdek: DOM, ağ ve saat yok. Aynı durum + aynı işlem = aynı sonuç.
export const COLS = 12;
export const COLORS = ['sari', 'mavi', 'yesil', 'mor', 'mercan', 'gri'];

// Bileşen kataloğu: varsayılan boyut (ızgara birimi) ve renk.
export const CATALOG = {
  not: { w: 4, h: 4, kod: 'NT', color: 'sari', ad: 'Not' },
  liste: { w: 4, h: 6, kod: 'LS', color: 'mavi', ad: 'Liste' },
  sayac: { w: 4, h: 5, kod: 'SY', color: 'mor', ad: 'Sayaç' },
  gerisayim: { w: 4, h: 5, kod: 'GS', color: 'mercan', ad: 'Geri sayım' },
  hava: { w: 4, h: 5, kod: 'HV', color: 'mavi', ad: 'Hava durumu' },
  saat: { w: 4, h: 4, kod: 'ST', color: 'gri', ad: 'Saat' },
  grafik: { w: 4, h: 6, kod: 'GR', color: 'yesil', ad: 'Grafik' },
  link: { w: 4, h: 3, kod: 'BG', color: 'gri', ad: 'Bağlantı' },
  odak: { w: 4, h: 6, kod: 'OD', color: 'yesil', ad: 'Odak süresi' },
  aliskanlik: { w: 4, h: 4, kod: 'AL', color: 'mor', ad: 'Alışkanlık' },
};
export const TYPES = Object.keys(CATALOG);
export const MIN = { w: 2, h: 3 };
export const EMPTY = { seq: 0, boxes: [] };
const MAX_BOXES = 60;
const MAX_ROW = 400;

const text = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').trim().slice(0, n);
const num = (v, d = 0) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
const int = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(num(v, d))));

export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function safeUrl(v) {
  let s = text(v, 500);
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    return ['http:', 'https:'].includes(u.protocol) && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}

const cleanItems = (v) => (Array.isArray(v) ? v : []).slice(0, 40)
  .map((i) => (i && typeof i === 'object' ? { t: text(i.t ?? i.text, 160), d: i.d === true } : { t: text(i, 160), d: false }))
  .filter((i) => i.t);

// Modelden gelen hiçbir şeye güvenilmez: her kutu bu kapıdan geçer.
// Katalogda olmayan tür reddedilir, bilinmeyen alanlar atılır, uzunluklar sınırlanır.
export function cleanBox(b) {
  if (!b || typeof b !== 'object' || !Object.hasOwn(CATALOG, b.type)) return null;
  const c = CATALOG[b.type];
  const box = { type: b.type, title: text(b.title, 60) || c.ad, color: COLORS.includes(b.color) ? b.color : c.color };
  switch (b.type) {
    case 'not': box.text = text(b.text, 3000); break;
    case 'liste': box.items = cleanItems(b.items); break;
    case 'sayac':
      box.value = int(b.value, -99999, 99999, 0);
      box.target = b.target ? int(b.target, 0, 99999, 0) : 0;
      break;
    case 'gerisayim':
      if (b.date && !isDate(b.date)) return null;
      box.date = b.date || '';
      box.time = /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time) ? b.time : '';
      box.progress = b.progress === true;
      box.start = isDate(b.start) ? b.start : '';
      break;
    case 'hava': box.city = text(b.city, 60); break;
    case 'grafik': {
      const pts = (Array.isArray(b.points) ? b.points : []).slice(0, 24)
        .map((p) => ({ l: text(p?.l ?? p?.label, 16), v: num(p?.v ?? p?.value, NaN) }))
        .filter((p) => p.l && Number.isFinite(p.v) && p.v >= 0);
      if (!pts.length) return null;
      box.points = pts; break;
    }
    case 'link': box.url = safeUrl(b.url); if (!box.url) return null; break;
    case 'odak': box.minutes = int(b.minutes, 1, 180, 25); break;
    case 'aliskanlik': box.marks = (Array.isArray(b.marks) ? b.marks : []).filter(isDate).slice(-400); break;
  }
  return box;
}

/* ---------- Izgara ---------- */

export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const fit = (g) => {
  const w = int(g.w, MIN.w, COLS, 3), h = int(g.h, MIN.h, 20, 4);
  return { w, h, x: int(g.x, 0, COLS - w, 0), y: int(g.y, 0, MAX_ROW, 0) };
};

export function freeSpot(boxes, w, h) {
  for (let y = 0; ; y++) for (let x = 0; x + w <= COLS; x++) {
    if (!boxes.some((b) => overlaps({ x, y, w, h }, b))) return { x, y };
  }
}

// Kutuyu yeni yerine koyar; altında kalanları aşağı iter. Kutular hiçbir zaman çakışmaz.
export function place(boxes, id, geo) {
  const me = boxes.find((b) => b.id === id);
  if (!me) return boxes;
  const moved = { ...me, ...fit({ ...me, ...geo }) };
  const done = [moved];
  for (const b of boxes.filter((o) => o.id !== id).sort((a, c) => a.y - c.y || a.x - c.x)) {
    const n = { ...b };
    for (let hit; (hit = done.find((d) => overlaps(d, n)));) n.y = hit.y + hit.h;
    done.push(n);
  }
  return boxes.map((b) => done.find((d) => d.id === b.id));
}

/* ---------- Plan ve durum ---------- */

const trail = (old, niyet) => [...(old || []), ...(niyet ? [text(niyet, 200)] : [])].slice(-12);

// Ham planı (model ya da yerel kural) güvenli, kimlikli öneri listesine çevirir.
export function propose(state, plan, niyet = '') {
  const out = [];
  let view = state;
  for (const op of (Array.isArray(plan?.ops) ? plan.ops : []).slice(0, 8)) {
    let ready = null;
    const old = view.boxes.find((b) => b.id === op?.id);
    if (op?.op === 'create' && view.boxes.length < MAX_BOXES) {
      const box = cleanBox(op.box);
      if (box) {
        const { w, h } = fit({ ...CATALOG[box.type], ...(op.box.w && { w: op.box.w }), ...(op.box.h && { h: op.box.h }) });
        ready = { op: 'create', id: `k${view.seq + 1}`, box: { ...box, ...freeSpot(view.boxes, w, h), w, h, niyet: trail([], niyet) } };
      }
    } else if (op?.op === 'update' && old) {
      const patch = Object.fromEntries(Object.entries(op.box || {}).filter(([k, v]) => v !== null && v !== undefined && k !== 'type'));
      if (old.type === 'liste' && patch.items) {
        const was = new Map(old.items.map((i) => [i.t, i.d]));
        patch.items = cleanItems(patch.items).map((i) => ({ t: i.t, d: i.d || was.get(i.t) === true }));
      }
      const box = cleanBox({ ...old, ...patch });
      if (box) ready = { op: 'update', id: old.id, box: { ...box, niyet: trail(old.niyet, niyet) } };
    } else if (op?.op === 'delete' && old) {
      ready = { op: 'delete', id: old.id };
    } else if (op?.op === 'layout' && old) {
      const geo = { x: old.x + num(op.dx), y: old.y + num(op.dy), w: old.w + num(op.dw), h: old.h + num(op.dh) };
      ready = { op: 'layout', id: old.id, geo: fit(geo) };
    }
    if (ready) { out.push(ready); view = apply(view, ready); }
  }
  return out;
}

export function apply(state, op) {
  const { seq, boxes } = state;
  switch (op?.op) {
    case 'create': {
      const next = { seq: Math.max(seq, Number(op.id.slice(1))), boxes: [...boxes, { id: op.id, ...op.box }] };
      return { ...next, boxes: place(next.boxes, op.id, {}) };
    }
    case 'update': return { seq, boxes: boxes.map((b) => (b.id === op.id ? { ...b, ...op.box } : b)) };
    case 'delete': return { seq, boxes: boxes.filter((b) => b.id !== op.id) };
    case 'layout': return { seq, boxes: place(boxes, op.id, op.geo) };
    default: return state;
  }
}

// Diskten ya da yedek dosyasından gelen tuval.
export function cleanState(s) {
  if (!s || !Array.isArray(s.boxes)) return null;
  let boxes = [];
  for (const raw of s.boxes.slice(0, MAX_BOXES)) {
    const box = cleanBox(raw);
    if (!box || !/^k\d{1,9}$/.test(raw.id) || boxes.some((b) => b.id === raw.id)) continue;
    const extra = raw.type === 'odak' ? { endsAt: num(raw.endsAt), left: num(raw.left) } : {};
    boxes.push({ id: raw.id, ...box, ...extra, ...fit(raw), niyet: (Array.isArray(raw.niyet) ? raw.niyet : []).map((n) => text(n, 200)).slice(-12) });
    boxes = place(boxes, raw.id, {});
  }
  return { seq: Math.max(0, int(s.seq, 0, 1e9, 0), ...boxes.map((b) => Number(b.id.slice(1)))), boxes, ...(Array.isArray(s.log) && { log: s.log.filter((l) => l && typeof l === 'object').slice(-60).map((l) => ({ t: text(l.t, 5), who: l.who === 'sen' ? 'sen' : 'pano', m: text(l.m, 300) })) }) };
}
