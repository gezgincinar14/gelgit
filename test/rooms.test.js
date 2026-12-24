import test from 'node:test';
import assert from 'node:assert/strict';
import { createRooms } from '../lib/rooms.js';
import { memoryStore } from '../lib/store.js';
import { botMove } from '../public/js/bot.js';

test('iki kişi ve bir bot odada oyunu bitirir', async () => {
  const store = memoryStore(); const r = createRooms(store);
  const a = await r.post({ op: 'create', name: 'A', char: 2 });
  const b = await r.post({ op: 'join', code: a.code.toLowerCase(), name: 'B', char: 2 });
  assert.notEqual(b.seats[1].char, 2);
  await assert.rejects(r.post({ op: 'start', code: a.code, token: b.token }), /kuran/);
  await r.post({ op: 'setup', code: a.code, token: a.token, add: true, limit: 15 });
  let s = await r.post({ op: 'start', code: a.code, token: a.token });
  assert.ok(!('seed' in s.state) && !('deck' in s.state) && !JSON.stringify(s).includes(b.token));
  await assert.rejects(r.post({ op: 'act', code: a.code, token: b.token, action: { type: 'roll' } }), /Sıra/);
  await assert.rejects(r.post({ op: 'join', code: a.code, name: 'C' }), /başladı/);
  while (s.state.phase !== 'over') {
    const real = (await store.read(a.code)).state;
    s = await r.post({ op: 'act', code: a.code, token: [a, b][real.turn].token, action: botMove(real) });
  }
  assert.ok(s.state.winner !== null);
  assert.deepEqual(await r.poll({ code: a.code, token: a.token, v: s.v, since: 0 }), { v: s.v });
});

test('süresi dolan turu bot tamamlar, eşzamanlı katılım kaybolmaz', async () => {
  const store = memoryStore(); const r = createRooms(store);
  const a = await r.post({ op: 'create', name: 'A', char: 0 });
  const js = await Promise.all(['B', 'C', 'D'].map((name) => r.post({ op: 'join', code: a.code, name, char: 1 })));
  assert.equal(new Set(js.map((x) => x.token)).size, 3);
  await r.post({ op: 'start', code: a.code, token: a.token });
  const room = await store.read(a.code);
  assert.equal(room.seats.length, 4);
  room.deadline = 1; await store.write(a.code, room.v, `${room.v + 1}:1`, { ...room, v: room.v + 1 });
  const p = await r.poll({ code: a.code, token: a.token, v: 0, since: 0 });
  assert.equal(p.state.turn, 1);
});
