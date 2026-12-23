// Yerel oturum. Tuval, paroladan türetilen anahtarla (PBKDF2 → AES-GCM) şifrelenip bu tarayıcıda saklanır.
// Parola hiçbir yere yazılmaz ve ağa çıkmaz; unutulursa tuval açılamaz.
import { cleanState, EMPTY } from './core.js';

const ITER = 250_000;
const SESSION = 'aklimda:oturum';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => { let s = ''; for (const c of new Uint8Array(buf)) s += String.fromCharCode(c); return btoa(s); };
const raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const slot = (name) => 'aklimda:tuval:' + name.trim().toLocaleLowerCase('tr');

let session = null;
let queue = Promise.resolve();

async function derive(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function write(s, state) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, s.key, enc.encode(JSON.stringify(state)));
  localStorage.setItem(slot(s.name), JSON.stringify({ salt: s.salt, iv: b64(iv), data: b64(data) }));
}

async function read(s, rec) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw(rec.iv) }, s.key, raw(rec.data));
  return cleanState(JSON.parse(dec.decode(plain))) || EMPTY;
}

const load = (name) => { try { return JSON.parse(localStorage.getItem(slot(name))); } catch { return null; } };
export const known = (name) => !!name.trim() && localStorage.getItem(slot(name)) !== null;

async function remember() {
  sessionStorage.setItem(SESSION, JSON.stringify({ name: session.name, salt: session.salt, key: b64(await crypto.subtle.exportKey('raw', session.key)) }));
}

// Kayıtlı ad: parola yanlışsa hata fırlatır. Yeni ad: boş tuval açar.
export async function login(name, password) {
  name = name.trim();
  const exists = known(name), rec = load(name);
  if (exists && !rec?.salt) throw new Error('bozuk');
  const salt = rec?.salt || b64(crypto.getRandomValues(new Uint8Array(16)));
  const s = { name, salt, key: await derive(password, raw(salt)) };
  let state = EMPTY;
  if (rec) { try { state = await read(s, rec); } catch { throw new Error('parola'); } } else await write(s, state);
  session = s; await remember();
  return { name, state, fresh: !rec };
}

export async function resume() {
  try {
    const o = JSON.parse(sessionStorage.getItem(SESSION));
    if (!o) return null;
    const s = { ...o, key: await crypto.subtle.importKey('raw', raw(o.key), 'AES-GCM', true, ['encrypt', 'decrypt']) };
    const state = await read(s, load(o.name));
    session = s;
    return { name: s.name, state };
  } catch { return null; }
}

// Yazmalar sıraya girer; son durum her zaman en son yazılır.
export function save(state) {
  const s = session;
  if (!s) return queue;
  queue = queue.catch(() => {}).then(() => write(s, state));
  return queue;
}

export async function logout() { await queue.catch(() => {}); session = null; sessionStorage.removeItem(SESSION); }
