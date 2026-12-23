// Yerel kurallar: yapay zekâ yokken ya da yanıt vermediğinde devreye girer. Saf ve deterministik.
import { isDate, safeUrl } from './core.js';

const MAP = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
// Uzunluğu korur; böylece sade metinde bulunan konum asıl metinde de geçerlidir.
export const fold = (s) => [...String(s).normalize('NFC')].map((ch) => {
  const l = ch.toLocaleLowerCase('tr'); return l.length === ch.length ? l.replace(/./gu, (c) => MAP[c] ?? c) : ch;
}).join('');
const tidy = (s) => String(s).normalize('NFC').replace(/[’`]/g, "'").replace(/\s+/g, ' ').replace(/[\s!?.…,]+$/, '').trim();

const MONTHS = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
const DAYS = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'];
const NOUNS = { gerisayim: /geri ?say/, sayac: /sayac|sayag/, liste: /liste|yapilacak/, hava: /\bhava/, saat: /\bsaat/, grafik: /grafi/, link: /\blink|baglanti/, odak: /odak|pomodoro/, aliskanlik: /aliskanli/, not: /\bnot(u|unu|una|lar)?\b/ };
const COLOR = { sari: 'sari', mavi: 'mavi', yesil: 'yesil', mor: 'mor', kirmizi: 'mercan', mercan: 'mercan', turuncu: 'mercan', gri: 'gri' };

const pad = (n) => String(n).padStart(2, '0');
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// Metindeki tarihi bulur. exact=false olanlar (yarın, cuma…) tek başına geri sayım sebebi sayılmaz.
export function findDate(raw, today) {
  const f = fold(raw);
  const hit = (m, date, exact = true) => (isDate(date) ? { date, exact, at: m.index, len: m[0].length } : null);
  let m;
  if ((m = f.match(/\b\d{4}-\d{2}-\d{2}\b/))) return hit(m, m[0]);
  if ((m = f.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/))) return hit(m, `${m[3]}-${pad(m[2])}-${pad(m[1])}`);
  if ((m = f.match(new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')})(?:'?(?:da|de|ta|te|a|e|ya|ye))?(?: (\\d{4}))?\\b`)))) {
    const md = `${pad(MONTHS.indexOf(m[2]) + 1)}-${pad(m[1])}`;
    const y = Number(m[3] || today.slice(0, 4));
    return hit(m, `${!m[3] && `${y}-${md}` < today ? y + 1 : y}-${md}`);
  }
  if ((m = f.match(/\b(\d{1,3}) (gun|hafta) sonra(ya|ki)?\b/))) return hit(m, addDays(today, m[1] * (m[2] === 'hafta' ? 7 : 1)), false);
  if ((m = f.match(/\byarin(a|ki)?\b/))) return hit(m, addDays(today, 1), false);
  if ((m = f.match(new RegExp(`\\b(${[...DAYS].sort((a, b) => b.length - a.length).join('|')})(ya|ye|a|e)?( gunu(ne)?)?\\b`)))) {
    const diff = (DAYS.indexOf(m[1]) - new Date(today + 'T00:00:00Z').getUTCDay() + 7) % 7 || 7;
    return hit(m, addDays(today, diff), false);
  }
  return null;
}

// Model planını isteğe bağlar: kullanıcının söylemediği tarih ve şehir kutuya giremez, kutu sorar.
const TIMEY = /\d|yarin|bugun|bu ?gece|aksam|haftaya|hafta sonu|ay sonu|yil sonu|yilbasi|bayram|sevgililer|gelecek|onumuzdeki|sonra/;
export function ground(plan, input, today) {
  const raw = tidy(input), f = fold(raw), d = findDate(raw, today);
  const says = d || TIMEY.test(f) || MONTHS.some((m) => f.includes(m));
  for (const op of Array.isArray(plan?.ops) ? plan.ops : []) {
    const b = op?.box;
    if (!b || typeof b !== 'object') continue;
    if (b.date) { if (d) b.date = d.date; else if (!says) { b.date = op.op === 'update' ? null : ''; b.time = op.op === 'update' ? null : ''; } }
    if (b.time && !/\d/.test(f)) b.time = op.op === 'update' ? null : '';
    if (b.city && !f.includes(fold(tidy(b.city)))) { b.city = op.op === 'update' ? null : ''; }
  }
  return plan;
}

const items = (s) => s.split(/,|;|\n| ve /i).map((x) => x.trim()).filter(Boolean);
const cut = (raw, at, len) => (raw.slice(0, at) + ' ' + raw.slice(at + len)).replace(/\s+/g, ' ').trim();
// Sade metinde eşleşen kelimeleri asıl metinden çıkarır.
const drop = (raw, re) => { let s = raw, m; while ((m = fold(s).match(re)) && m[0]) s = cut(s, m.index, m[0].length); return tidy(s.replace(/^[\s:,-]+/, '')); };
const FILLER = /(?:^|\s)(?:lutfen|bana|benim icin|bir|tane|ekle|koy|goster|olustur|yap|ac|kur|istiyorum|hazirla|tut|hatirlat|icin)(?=\s|$)/;

// "sınav listesini", "Sınav'ı", "son kutuyu" gibi atıflardan kutuyu bulur.
export function findTarget(boxes, sentence) {
  const words = fold(sentence).split(/[^a-z0-9]+/).filter(Boolean);
  const f = words.join(' ');
  let best = null, top = 0;
  for (const b of boxes) {
    const title = fold(b.title).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
    const found = title.filter((w) => words.some((q) => q.startsWith(w.length > 4 ? w.slice(0, -1) : w))).length;
    const score = (title.length ? (found / title.length) * 3 + found * 0.1 : 0) + (NOUNS[b.type].test(f) ? 1.5 : 0);
    if (score > 0 && score >= top) { best = b; top = score; }
  }
  if (best) return best;
  return /\b(kutu|kutuyu|bunu|onu|buna|sunu|son)/.test(f) ? boxes.at(-1) ?? null : null;
}

const say = (s) => ({ ops: [], say: s });
const make = (...boxes) => ({ ops: boxes.map((box) => ({ op: 'create', box })), say: '' });
const change = (b, box) => ({ ops: [{ op: 'update', id: b.id, box }], say: '' });
const WHICH = 'Hangi kutu olduğunu anlayamadım. Kutunun başlığını söyle ya da kalemine dokun.';

function edit(raw, f, boxes, picked, today) {
  let m;
  const who = (s) => picked || findTarget(boxes, s);
  const need = (s, fn) => { const t = who(s); return t ? fn(t) : say(WHICH); };

  if ((m = f.match(/^(.+?) (?:listesinden|listeden) (.+?) (?:sil|cikar|kaldir)$/)) || (picked?.type === 'liste' && (m = f.match(/^()(.+?) (?:sil|cikar|kaldir)$/)) && !/^(bunu|kutuyu|listeyi)$/.test(m[2]))) {
    const word = m[2].replace(/'?(yi|yu|i|u)$/, '');
    return need(m[1], (t) => {
      const left = (t.items || []).filter((i) => !fold(i.t).startsWith(word));
      return t.type === 'liste' && left.length < t.items.length ? change(t, { items: left }) : say('Bu maddeyi listede bulamadım.');
    });
  }
  if (/^(hepsini|her seyi|tum kutulari|tuvali|panoyu) (sil|temizle|kaldir)$/.test(f)) return { ops: boxes.slice(0, 8).map((b) => ({ op: 'delete', id: b.id })), say: boxes.length ? '' : 'Pano zaten boş.' };
  if ((m = f.match(/^(.*?)\s*\b(sil|kaldir)$/))) return need(m[1], (t) => ({ ops: [{ op: 'delete', id: t.id }], say: '' }));
  if ((m = f.match(/^(.*?)\s*\b(?:(biraz|cok|daha) )?(buyut|kucult|genislet|daralt|uzat|kisalt)$/))) {
    const k = m[2] === 'cok' ? 2 : 1;
    const d = { buyut: [1, 2], kucult: [-1, -2], genislet: [2, 0], daralt: [-1, 0], uzat: [0, 2], kisalt: [0, -2] }[m[3]];
    return need(m[1], (t) => ({ ops: [{ op: 'layout', id: t.id, dw: d[0] * k, dh: d[1] * k }], say: '' }));
  }
  if ((m = f.match(/^(.*?)\s*\b(en )?(saga|sola|yukari|asagi|uste|alta) (?:tasi|kaydir|al|cek|gotur)$/))) {
    const n = m[2] ? 400 : 3;
    const [dx, dy] = { saga: [n, 0], sola: [-n, 0], yukari: [0, -n], uste: [0, -n], asagi: [0, m[2] ? 40 : 3], alta: [0, m[2] ? 40 : 3] }[m[3]];
    return need(m[1], (t) => ({ ops: [{ op: 'layout', id: t.id, dx, dy }], say: '' }));
  }
  if ((m = f.match(/ilerleme (cubugu|cubuk)/))) {
    const pool = boxes.filter((b) => b.type === 'gerisayim');
    const t = picked?.type === 'gerisayim' ? picked : findTarget(pool, f.slice(0, m.index)) || pool.at(-1);
    return t ? change(t, { progress: !/(kaldir|gizle)/.test(f) }) : say('İlerleme çubuğu geri sayım kutusuna eklenir. Önce bir geri sayım iste.');
  }
  if ((m = f.match(/^(.*?)\s*\b(?:rengini )?(sari|mavi|yesil|mor|kirmizi|mercan|turuncu|gri)(?:ya|ye|a|e)? (?:yap|olsun|boya|cevir)$/)) && (picked || findTarget(boxes, m[1]))) return need(m[1], (t) => change(t, { color: COLOR[m[2]] }));
  if ((m = f.match(/^(.*?)\s*\b(?:basligini|adini|basligi|adi) (.+?) (?:yap|olsun|degistir|koy)$/))) {
    const at = f.indexOf(m[2], m[1].length); const name = raw.slice(at, at + m[2].length);
    return need(m[1], (t) => change(t, { title: name }));
  }
  if ((m = f.match(/^(.*?)\s*\bhedefi(?:ni)? (\d+) (?:yap|olsun)$/))) return need(m[1], (t) => (t.type === 'sayac' ? change(t, { target: Number(m[2]) }) : say('Hedef yalnızca sayaç kutusunda var.')));
  if ((m = f.match(/^(.*?)\s*\b(\d+) (artir|azalt)$/))) return need(m[1], (t) => (t.type === 'sayac' ? change(t, { value: t.value + (m[3] === 'artir' ? 1 : -1) * m[2] }) : say('Yalnızca sayaç artırılıp azaltılabilir.')));

  const lists = boxes.filter((b) => b.type === 'liste');
  if ((m = f.match(/^(.*?)\s*\b(?:listesine|listeye|listeme) (.+?) (?:ekle|yaz|koy)$/))) {
    const at = f.lastIndexOf(m[2]); const add = items(raw.slice(at, at + m[2].length));
    const t = picked?.type === 'liste' ? picked : m[1] ? findTarget(lists, m[1]) : lists.at(-1);
    return t ? change(t, { items: [...t.items, ...add] }) : make({ type: 'liste', title: tidy(raw.slice(0, m[1].length)) || 'Yapılacaklar', items: add });
  }
  if (!picked) return null;

  // Bir kutu seçiliyken serbest cümle o kutuya uygulanır.
  const plain = tidy(raw.replace(/\s(ekle|yaz|yap|koy|olsun)$/i, ''));
  if (picked.type === 'liste') return change(picked, { items: [...picked.items, ...items(plain)] });
  if (picked.type === 'not') return change(picked, { text: picked.text ? `${picked.text}\n${plain}` : plain });
  if (picked.type === 'hava') return change(picked, { city: plain, title: plain });
  if (picked.type === 'gerisayim') { const d = findDate(raw, today); if (d) return change(picked, { date: d.date, start: today }); }
  if (picked.type === 'odak' && (m = f.match(/\d+/))) return change(picked, { minutes: Number(m[0]) });
  if (picked.type === 'grafik') { const p = points(raw); if (p.length) return change(picked, { points: [...picked.points, ...p] }); }
  if (picked.type === 'link' && safeUrl(plain)) return change(picked, { url: plain });
  return say('Bu kutuda bunu yapamadım. Örneğin "büyüt", "mavi yap" ya da "başlığını Final yap" diyebilirsin.');
}

const points = (raw) => [...raw.matchAll(/([\p{L}][\p{L}\d .-]{0,15}?)\s*[:=]?\s+(\d+(?:[.,]\d+)?)(?=\s*(?:,|;|$|\s))/gu)]
  .map((m) => ({ l: m[1].trim(), v: Number(m[2].replace(',', '.')) }));

// "Final sınavıma" -> "Final sınavım"
const nominal = (s) => s.replace(/([ıiuü]m)[ae]$/i, '$1');

export function localPlan(input, state, { today, picked = null }) {
  const raw = tidy(input), f = fold(raw), { boxes } = state;
  if (!f) return say('Ne istediğini yaz ya da söyle.');
  const target = boxes.find((b) => b.id === picked) || null;
  const done = edit(raw, f, boxes, target, today);
  if (done) return done;
  let m;

  const url = raw.match(/https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S*)?/i);
  if (url && safeUrl(url[0])) {
    const name = drop(drop(cut(raw, url.index, url[0].length), FILLER), /\b(link|linki|linkim|linkimi|baglanti|baglantisi|adresi|sitesi)\b/);
    return make({ type: 'link', title: name || new URL(safeUrl(url[0])).hostname.replace(/^www\./, ''), url: url[0] });
  }
  if (/grafi/.test(f)) {
    const [head, tail = ''] = raw.split(/:(.*)/s);
    const p = points(tail);
    return p.length ? make({ type: 'grafik', title: drop(drop(head, /\bgrafi\w*/), FILLER) || 'Grafik', points: p })
      : say('Grafik için değerleri de yaz. Örneğin: Çalışma grafiği: Pzt 3, Sal 5, Çar 2');
  }
  if ((m = f.match(/^(.*?)\s*\b(?:listesi|listem|liste|yapilacaklar(?:im|i)?)\s*:\s*(.+)$/))) {
    return make({ type: 'liste', title: tidy(/yapilacak/.test(f.split(':')[0]) ? raw.split(':')[0] : raw.slice(0, m[1].length)) || 'Yapılacaklar', items: items(raw.slice(raw.indexOf(':') + 1)) });
  }

  const d = findDate(raw, today);
  const wantsCount = /geri ?say|kac gun|ne kadar kaldi/.test(f);
  if (/(planla|hazirlan|calisma plani|haftasi kur)/.test(f) && /(final|vize|sinav|odev|proje|teslim)/.test(f)) {
    const what = /odev|proje|teslim/.test(f) ? 'Teslim' : /vize/.test(f) ? 'Vize' : /final/.test(f) ? 'Final' : 'Sınav';
    return make({ type: 'gerisayim', title: what, date: d?.date || '', progress: true }, { type: 'liste', title: `${what} için yapılacaklar`, items: ['Konuları çıkar', 'Eksikleri işaretle', 'Son tekrar'] }, { type: 'odak', title: 'Çalışma turu', minutes: 25 });
  }
  if (wantsCount || d?.exact) {
    let title = d ? cut(raw, d.at, d.len) : raw;
    const t = fold(title).match(/\b(?:saat )?([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
    if (t) title = cut(title, t.index, t[0].length);
    title = nominal(drop(drop(title, /\b(geri ?sayim\w*|geri ?say|kac gun|ne kadar|kaldi|var)\b/), FILLER));
    return make({ type: 'gerisayim', title: title || 'Geri sayım', date: d?.date || '', time: t ? `${pad(t[1])}:${t[2]}` : '' });
  }
  if (/\bhava\b/.test(f)) {
    const city = drop(drop(raw, /\b(hava|durumu\w*|bugun\w*|nasil|sicakligi)\b/), FILLER).replace(/'(da|de|ta|te|daki|deki|nin|nın|nun|nün|un|ün|in|ın)$/i, '');
    return make({ type: 'hava', title: city || 'Hava durumu', city });
  }
  if (/pomodoro|\bodak/.test(f) || /\b\d+ (dk|dakika)\w* (calis|odaklan)/.test(f)) {
    m = f.match(/\b(\d{1,3}) ?(dk|dakika)?/);
    const title = drop(drop(raw, /\b(\d+|dk|dakika\w*|pomodoro\w*|odak\w*|sure\w*|calis\w*)\b/), FILLER);
    return make({ type: 'odak', title: title || 'Odak', minutes: m ? Number(m[1]) : 25 });
  }
  if (/aliskanli|\bher gun\b/.test(f)) return make({ type: 'aliskanlik', title: drop(drop(raw, /\b(aliskanli\w*|takibi|takip|her gun)\b/), FILLER) || 'Alışkanlık' });
  if (/\bsayac|\bsayag/.test(f)) {
    m = f.match(/\bhedef\w* (\d+)|\b(\d+) hedef\w*/);
    return make({ type: 'sayac', title: drop(drop(raw, /\b(sayac\w*|sayag\w*|hedef\w*|\d+)\b/), FILLER) || 'Sayaç', value: 0, target: m ? Number(m[1] || m[2]) : 0 });
  }
  if (/\bliste|yapilacak/.test(f)) return make({ type: 'liste', title: drop(drop(raw, FILLER), /\bliste(si|m)?$/) || 'Yapılacaklar', items: [] });
  if (/^(dijital )?saat(i)?( (ekle|koy|goster|kac))?$/.test(f)) return make({ type: 'saat', title: 'Saat' });

  const body = drop(raw, /^not( al)?\s*:?\s*/) || raw;
  const words = body.split(' ');
  return make({ type: 'not', title: words.slice(0, 4).join(' '), text: body });
}
