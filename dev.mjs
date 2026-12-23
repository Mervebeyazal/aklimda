// Yerel sunucu: Vercel'e gerek kalmadan aynı sayfayı ve /api/plan'ı çalıştırır. Varsa .env okunur.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
try { process.loadEnvFile(new URL('.env', import.meta.url)); } catch { /* .env isteğe bağlı */ }
const { default: handler } = await import('./api/plan.js');
const { headers } = JSON.parse(await readFile(new URL('vercel.json', import.meta.url)));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const port = Number(process.env.PORT) || 3000;
http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  for (const { key, value } of headers[0].headers) res.setHeader(key, value);
  if (pathname === '/api/plan') {
    let raw = '';
    for await (const c of req) { raw += c; if (raw.length > 200_000) return req.destroy(); }
    try { req.body = JSON.parse(raw || '{}'); } catch { req.body = {}; }
    res.status = (s) => { res.statusCode = s; return res; };
    res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    return handler(req, res);
  }
  const file = pathname === '/' ? '/index.html' : pathname;
  try {
    if (!/^(\/[\w-]+)+\.\w+$/.test(file)) throw new Error('yol');
    const data = await readFile(new URL('./public' + file, import.meta.url));
    res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream'); res.end(data);
  } catch { res.statusCode = 404; res.end('Bulunamadı'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
