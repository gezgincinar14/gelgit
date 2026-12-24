// Oda mantığı. Zarı ve kuralları sunucu işletir; istemci yalnızca hamle ister.
import { randomInt, randomUUID } from 'node:crypto';
import { newGame, apply } from '../public/js/engine.js';
import { botMove } from '../public/js/bot.js';
import { CHARACTERS } from '../public/js/data.js';

const LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ';
const KEEP = 40;
const TURN_MS = 75_000;
const LIMITS = [15, 25, 0];

export class RoomError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const cleanName = (n) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Oyuncu';
const head = (room) => `${room.v}:${room.deadline || 0}`;

// Tohum, deste ve midyeler gizli bilgidir; oyunculara gitmez.
function publicState(s) {
  const { seed, deck, ...rest } = s;
  return s.phase === 'diver' ? { ...rest, pending: null } : rest;
}

function view(room, token, since) {
  return {
    code: room.code, v: room.v, limit: room.limit, deadline: room.deadline, now: Date.now(),
    you: room.seats.findIndex((x) => x.token === token),
    seats: room.seats.map(({ name, char, bot }) => ({ name, char, bot })),
    state: room.state && publicState(room.state),
    batches: room.batches.filter((b) => b.n > since),
    last: room.count,
  };
}

function step(room, action) {
  const ev = apply(room.state, action);
  room.batches.push({ n: ++room.count, ev, state: publicState(room.state) });
  room.batches = room.batches.slice(-KEEP);
}
function runBots(room) {
  let k = 0;
  while (room.state.phase !== 'over' && room.state.players[room.state.turn].bot && ++k < 400) step(room, botMove(room.state));
  room.deadline = room.state.phase === 'over' ? 0 : Date.now() + TURN_MS;
}

const freeChar = (room, want) => {
  const used = new Set(room.seats.map((x) => x.char));
  return CHARACTERS[want] && !used.has(want) ? want : CHARACTERS.findIndex((_, i) => !used.has(i));
};

export function createRooms(store) {
  async function change(code, fn) {
    for (let tries = 0; tries < 5; tries++) {
      const room = await store.read(code);
      if (!room) throw new RoomError('Böyle bir oda yok ya da süresi dolmuş.', 404);
      const prev = room.v;
      const out = fn(room);
      if (out === false) return room;
      room.v++;
      if (await store.write(code, prev, head(room), room)) return room;
    }
    throw new RoomError('Oda şu an yoğun, tekrar dene.', 409);
  }
  const seatOf = (room, token) => {
    const i = room.seats.findIndex((x) => x.token && x.token === token);
    if (i < 0) throw new RoomError('Bu odada yerin yok.', 403);
    return i;
  };
  const host = (room, token) => {
    if (seatOf(room, token) !== 0) throw new RoomError('Bunu yalnızca odayı kuran yapabilir.', 403);
    if (room.state) throw new RoomError('Oyun başladı.');
  };

  const ops = {
    async create({ name, char }) {
      const token = randomUUID();
      for (let i = 0; i < 6; i++) {
        const code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
        const room = {
          code, v: 1, limit: 25, deadline: 0, state: null, batches: [], count: 0,
          seats: [{ token, name: cleanName(name), char: CHARACTERS[char] ? char : 0, bot: false }],
        };
        if (await store.write(code, 0, head(room), room)) return { token, ...view(room, token, 0) };
      }
      throw new RoomError('Oda kurulamadı, tekrar dene.', 503);
    },
    async join({ code, name, char, token: old }) {
      const token = old || randomUUID();
      const room = await change(code, (r) => {
        if (r.seats.some((x) => x.token === token)) return false;
        if (r.state) throw new RoomError('Bu odada oyun çoktan başladı.');
        if (r.seats.length >= 4) throw new RoomError('Oda dolu.');
        r.seats.push({ token, name: cleanName(name), char: freeChar(r, char), bot: false });
      });
      return { token, ...view(room, token, 0) };
    },
    async setup({ code, token, add, remove, limit }) {
      return view(await change(code, (r) => {
        host(r, token);
        if (add) {
          if (r.seats.length >= 4) throw new RoomError('Oda dolu.');
          const char = freeChar(r, -1);
          r.seats.push({ token: null, name: CHARACTERS[char].name, char, bot: true });
        }
        if (Number.isInteger(remove) && remove > 0) r.seats.splice(remove, 1);
        if (LIMITS.includes(limit)) r.limit = limit;
      }), token, 0);
    },
    async start({ code, token }) {
      return view(await change(code, (r) => {
        host(r, token);
        if (r.seats.length < 2) throw new RoomError('En az iki oyuncu gerekli. Bot ekleyebilirsin.');
        r.state = newGame({ seats: r.seats, limit: r.limit, seed: randomInt(2 ** 31) });
        r.batches.push({ n: ++r.count, ev: [{ t: 'turn', p: 0 }], state: publicState(r.state) });
        runBots(r);
      }), token, 0);
    },
    async act({ code, token, action, since }) {
      return view(await change(code, (r) => {
        const me = seatOf(r, token);
        if (!r.state || r.state.phase === 'over') throw new RoomError('Oyun açık değil.');
        if (r.state.turn !== me) throw new RoomError('Sıra sende değil.', 409);
        const { type, i, delta } = action ?? {};
        try { step(r, { type, i: Number.isInteger(i) ? i : -1, delta: Number.isInteger(delta) ? delta : 0 }); }
        catch (e) { throw new RoomError(e.message, 409); }
        runBots(r);
      }), token, since || 0);
    },
    async leave({ code, token }) {
      await change(code, (r) => {
        const me = seatOf(r, token);
        if (!r.state) { r.seats.splice(me, 1); return; }
        r.seats[me].bot = true; r.seats[me].token = null; r.state.players[me].bot = true;
        if (r.seats.some((x) => !x.bot)) runBots(r); else r.deadline = 0;
      });
      return { ok: true };
    },
  };

  return {
    async post(body) {
      const op = Object.hasOwn(ops, body?.op) && ops[body.op];
      if (!op) throw new RoomError('Bilinmeyen istek.');
      return op({ ...body, code: String(body.code ?? '').toUpperCase() });
    },
    // Yoklama: sürüm değişmediyse yalnızca küçük başlık okunur.
    async poll({ code, token, v, since }) {
      const h = await store.head(code);
      if (!h) throw new RoomError('Böyle bir oda yok ya da süresi dolmuş.', 404);
      const [cur, deadline] = h.split(':').map(Number);
      if (deadline && Date.now() > deadline + 1500) {
        // Süresi dolan oyuncunun turunu bot tamamlar.
        await change(code, (r) => {
          if (!r.deadline || Date.now() <= r.deadline || r.state?.phase === 'over') return false;
          const who = r.state.turn; let k = 0;
          while (r.state.phase !== 'over' && r.state.turn === who && ++k < 60) step(r, botMove(r.state));
          runBots(r);
        });
      } else if (cur === v) return { v };
      return view(await store.read(code), token, since);
    },
  };
}
