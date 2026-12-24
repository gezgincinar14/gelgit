import { envStore } from '../lib/store.js';
import { createRooms, RoomError } from '../lib/rooms.js';

const store = envStore();
const rooms = store && createRooms(store);
const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

async function answer(fn) {
  if (!rooms) return json({ error: 'Online odalar için veritabanı henüz bağlanmadı.' }, 503);
  try { return json(await fn()); } catch (e) {
    if (e instanceof RoomError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Sunucuda bir sorun çıktı.' }, 500);
  }
}

export const GET = (req) => answer(() => {
  const q = new URL(req.url, 'http://x').searchParams;
  return rooms.poll({
    code: (q.get('code') || '').toUpperCase(), token: req.headers.get('x-seat') || '',
    v: Number(q.get('v')), since: Number(q.get('since')) || 0,
  });
});
export const POST = (req) => answer(async () => {
  let body;
  try { body = await req.json(); } catch { throw new RoomError('Bozuk istek.'); }
  return rooms.post(body);
});
