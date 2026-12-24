// Yerel sunucu: node dev.mjs → http://localhost:3000 (odalar bellekte tutulur)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { createRooms } from './lib/rooms.js';
import { memoryStore } from './lib/store.js';

const rooms = createRooms(memoryStore());
const root = join(import.meta.dirname, 'public');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/room') {
    const q = url.searchParams;
    let out; let status = 200;
    try {
      if (req.method === 'POST') {
        let raw = ''; for await (const c of req) raw += c;
        out = await rooms.post(JSON.parse(raw));
      } else out = await rooms.poll({ code: q.get('code'), token: req.headers['x-seat'], v: +q.get('v'), since: +q.get('since') });
    } catch (e) { out = { error: e.message }; status = e.status || 500; }
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(out));
    return;
  }
  const file = join(root, normalize(url.pathname === '/' ? '/index.html' : url.pathname));
  try { res.writeHead(200, { 'content-type': types[extname(file)] || 'text/plain' }).end(await readFile(file)); }
  catch { res.writeHead(404).end('yok'); }
}).listen(process.env.PORT || 3000);
