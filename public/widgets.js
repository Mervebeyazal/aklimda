// Katalogdaki her türün çizimi. Metinler yalnızca textContent ile basılır; HTML yorumlanmaz.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || (k in e && typeof v !== 'string')) e[k] = v;
    else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  }
  e.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  return e;
}
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, ...kids) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };
export const today = () => new Date().toLocaleDateString('sv');
const shift = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const nice = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const WMO = (c) => (c === 0 ? ['☀️', 'Açık'] : c <= 2 ? ['🌤️', 'Az bulutlu'] : c === 3 ? ['☁️', 'Kapalı'] : c <= 48 ? ['🌫️', 'Sisli'] : c <= 57 ? ['🌦️', 'Çisenti'] : c <= 67 ? ['🌧️', 'Yağmurlu'] : c <= 77 ? ['🌨️', 'Karlı'] : c <= 82 ? ['🌧️', 'Sağanak'] : c <= 86 ? ['🌨️', 'Kar sağanağı'] : ['⛈️', 'Fırtınalı']);
const weatherCache = new Map();
async function fetchWeather(city) {
  const hit = weatherCache.get(city);
  if (hit && Date.now() - hit.at < 15 * 60e3) return hit.data;
  const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('http ' + r.status); return r.json(); };
  const p = (await get('https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&name=' + encodeURIComponent(city))).results?.[0];
  if (!p) return null;
  const w = await get(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=4&timezone=auto`);
  const data = { place: p.name, now: w.current, daily: w.daily };
  weatherCache.set(city, { at: Date.now(), data });
  return data;
}

// Her çizim: (kutu, { patch, every }) -> düğümler. every(fn) saniyede bir çalışır ve kutu kapanınca durur.
export const WIDGETS = {
  not: (b, { patch }) => h('textarea', { cls: 'note', 'aria-label': b.title + ' metni', placeholder: 'Buraya yaz…', value: b.text, maxlength: '3000', onchange: (e) => patch({ text: e.target.value }) }),

  liste: (b, { patch }) => {
    const left = b.items.filter((i) => !i.d).length;
    return [
      h('ul', { cls: 'todo' }, b.items.map((it, n) => h('li', {},
        h('label', {}, h('input', { type: 'checkbox', checked: it.d, onchange: (e) => patch({ items: b.items.map((x, k) => (k === n ? { ...x, d: e.target.checked } : x)) }) }), h('span', {}, it.t)),
        h('button', { cls: 'mini', type: 'button', 'aria-label': it.t + ' maddesini sil', onclick: () => patch({ items: b.items.filter((_, k) => k !== n) }) }, '×')))),
      h('input', { cls: 'add', placeholder: 'Madde ekle', 'aria-label': b.title + ' listesine madde ekle', maxlength: '160', onkeydown: (e) => {
        if (e.key === 'Enter' && e.target.value.trim()) patch({ items: [...b.items, { t: e.target.value.trim(), d: false }] }, '.add');
      } }),
      b.items.length ? h('p', { cls: 'sub' }, left ? `${left} iş kaldı` : 'Hepsi bitti') : null,
    ];
  },

  sayac: (b, { patch }) => [
    h('div', { cls: 'row' },
      h('button', { cls: 'round', type: 'button', 'aria-label': 'Azalt', onclick: () => patch({ value: b.value - 1 }, '[aria-label=Azalt]') }, '−'),
      h('output', { cls: 'huge' }, String(b.value)),
      h('button', { cls: 'round', type: 'button', 'aria-label': 'Artır', onclick: () => patch({ value: b.value + 1 }, '[aria-label=Artır]') }, '+')),
    b.target ? [h('progress', { max: b.target, value: Math.max(0, Math.min(b.target, b.value)), 'aria-label': 'Hedefe ilerleme' }), h('p', { cls: 'sub' }, b.value >= b.target ? 'Hedefe ulaştın' : `Hedef ${b.target}`)] : null,
  ],

  gerisayim: (b, { patch, every }) => {
    if (!b.date) return h('label', { cls: 'ask-field' }, 'Hangi gün?', h('input', { type: 'date', onchange: (e) => e.target.value && patch({ date: e.target.value, start: today() }) }));
    const big = h('output', { cls: 'huge' }), unit = h('span', { cls: 'unit' });
    const bar = b.progress ? h('progress', { 'aria-label': 'Geçen süre' }) : null;
    const end = Date.parse(`${b.date}T${b.time || '00:00'}:00`);
    const tick = () => {
      const days = Math.round((Date.parse(b.date) - Date.parse(today())) / 864e5), ms = end - Date.now();
      if (b.time ? ms <= 0 : days < 0) { big.textContent = 'Geçti'; unit.textContent = ''; }
      else if (days === 0 && !b.time) { big.textContent = 'Bugün'; unit.textContent = ''; }
      else if (b.time && ms < 864e5) { big.textContent = clock(Math.floor(ms / 6e4)); unit.textContent = 'saat kaldı'; }
      else { big.textContent = days; unit.textContent = 'gün kaldı'; }
      if (bar) { const s = Date.parse((b.start || today()) + 'T00:00:00'); bar.max = Math.max(1, end - s); bar.value = Math.max(0, Math.min(bar.max, Date.now() - s)); }
    };
    tick(); every(tick);
    return [h('div', { cls: 'row left' }, big, unit), bar, h('p', { cls: 'sub' }, nice(b.date) + (b.time ? ' · ' + b.time : ''))];
  },

  hava: (b, { patch }) => {
    if (!b.city) return h('label', { cls: 'ask-field' }, 'Hangi şehir?', h('input', { placeholder: 'Örneğin Samsun', maxlength: '60', onchange: (e) => e.target.value.trim() && patch({ city: e.target.value.trim(), title: e.target.value.trim() }) }));
    const out = h('div', { cls: 'weather', 'aria-live': 'polite' }, h('p', { cls: 'sub' }, 'Hava durumu alınıyor…'));
    const load = () => fetchWeather(b.city).then((d) => {
      if (!d) return out.replaceChildren(h('p', {}, `“${b.city}” adında bir şehir bulamadım.`), h('p', { cls: 'sub' }, 'Kalemi seçip doğru şehri yaz.'));
      const [icon, label] = WMO(d.now.weather_code);
      out.replaceChildren(
        h('div', { cls: 'row left' }, h('span', { cls: 'icon', 'aria-hidden': 'true' }, icon), h('output', { cls: 'huge' }, Math.round(d.now.temperature_2m) + '°')),
        h('p', { cls: 'sub' }, `${label} · rüzgâr ${Math.round(d.now.wind_speed_10m)} km/sa`),
        h('ul', { cls: 'days' }, d.daily.time.slice(1).map((t, i) => h('li', {}, h('b', {}, new Date(t + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'short' })), ` ${Math.round(d.daily.temperature_2m_max[i + 1])}° / ${Math.round(d.daily.temperature_2m_min[i + 1])}°`))));
    }).catch(() => out.replaceChildren(h('p', {}, 'Hava durumu şu an alınamadı.'), h('button', { cls: 'soft', type: 'button', onclick: load }, 'Tekrar dene')));
    load();
    return out;
  },

  saat: (b, { every }) => {
    const t = h('output', { cls: 'huge' }), d = h('p', { cls: 'sub' });
    const tick = () => { const n = new Date(); t.textContent = n.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); d.textContent = n.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }); };
    tick(); every(tick);
    return [t, d];
  },

  grafik: (b) => {
    const W = 320, H = 150, top = Math.max(...b.points.map((p) => p.v), 1), step = W / b.points.length, bw = Math.min(40, step * 0.62);
    return svg('svg', { viewBox: `0 0 ${W} ${H + 22}`, class: 'chart', role: 'img', 'aria-label': `${b.title}: ${b.points.map((p) => `${p.l} ${p.v}`).join(', ')}` },
      svg('line', { x1: 0, x2: W, y1: H, y2: H, class: 'axis' }),
      ...b.points.flatMap((p, i) => {
        const bh = (p.v / top) * (H - 22), x = step * i + step / 2;
        const val = svg('text', { x, y: H - bh - 6, class: 'val' }), lab = svg('text', { x, y: H + 17 });
        val.textContent = String(p.v).replace('.', ','); lab.textContent = p.l;
        return [svg('rect', { x: x - bw / 2, y: H - bh, width: bw, height: bh, rx: 4 }), val, lab];
      }));
  },

  link: (b) => h('a', { cls: 'go', href: b.url, target: '_blank', rel: 'noopener noreferrer' }, new URL(b.url).hostname.replace(/^www\./, '') + ' ↗'),

  odak: (b, { patch, every }) => {
    const total = b.minutes * 60;
    const remain = () => (b.endsAt ? Math.max(0, Math.ceil((b.endsAt - Date.now()) / 1000)) : b.left || total);
    const big = h('output', { cls: 'huge' }), bar = h('progress', { max: total, 'aria-label': 'Geçen süre' });
    const btn = h('button', { cls: 'soft', type: 'button', onclick: () => {
      if (!remain()) patch({ endsAt: 0, left: 0 });
      else if (b.endsAt) patch({ endsAt: 0, left: remain() });
      else patch({ endsAt: Date.now() + remain() * 1000, left: 0 });
    } });
    const tick = () => { const r = remain(); big.textContent = r ? clock(r) : 'Bitti'; bar.value = total - r; btn.textContent = !r ? 'Yeniden' : b.endsAt ? 'Duraklat' : b.left ? 'Devam et' : 'Başlat'; };
    tick(); every(tick);
    return [big, bar, h('div', { cls: 'row left' }, btn, b.left || b.endsAt ? h('button', { cls: 'soft', type: 'button', onclick: () => patch({ endsAt: 0, left: 0 }) }, 'Sıfırla') : null)];
  },

  aliskanlik: (b, { patch }) => {
    const t = today(), has = new Set(b.marks);
    let run = 0; for (let d = has.has(t) ? t : shift(t, -1); has.has(d); d = shift(d, -1)) run++;
    return [
      h('div', { cls: 'week' }, [-6, -5, -4, -3, -2, -1, 0].map((n) => {
        const d = shift(t, n), day = new Date(d + 'T12:00');
        return h('button', { type: 'button', 'data-d': d, 'aria-pressed': String(has.has(d)), 'aria-label': day.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }),
          onclick: () => patch({ marks: has.has(d) ? b.marks.filter((m) => m !== d) : [...b.marks, d].sort() }, `[data-d="${d}"]`) }, day.toLocaleDateString('tr-TR', { weekday: 'short' }));
      })),
      h('p', { cls: 'sub' }, run ? `${run} gündür aralıksız` : 'Bugünü işaretleyerek başla'),
    ];
  },
};
