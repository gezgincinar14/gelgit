// Oyunun nereden yürüdüğünü arayüzden gizler: bu cihazda ya da online odada.
// Her oturum: { state, you, send(action), leave() }, yeni olaylar onBatch(ev, state) ile gelir.
import { newGame, apply, VERSION } from './engine.js';
import { botMove } from './bot.js';

const LOCAL = 'gelgit.yerel2';
export const savedLocal = () => { try { const s = JSON.parse(localStorage.getItem(LOCAL)); return s?.v === VERSION ? s : null; } catch { return null; } };

export function localSession({ seats, limit, resume, onBatch }) {
  const real = resume ?? newGame({ seats, limit });
  const copy = () => structuredClone(real);
  let dead = false;
  const session = {
    you: 0, state: copy(), online: false,
    async send(action) {
      const ev = apply(real, action);
      if (real.phase === 'over') localStorage.removeItem(LOCAL); else localStorage.setItem(LOCAL, JSON.stringify(real));
      await onBatch(ev, copy());
      session.kick();
    },
    kick() {
      if (!dead && real.phase !== 'over' && real.players[real.turn].bot) setTimeout(() => !dead && session.send(botMove(real)), 200);
    },
    leave() { dead = true; localStorage.removeItem(LOCAL); },
  };
  return session;
}

export async function call(body) {
  let r;
  try { r = await fetch('/api/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new Error('Sunucuya ulaşılamadı. Bağlantını kontrol et.'); }
  const j = await r.json().catch(() => ({ error: 'Online odalar bu adreste çalışmıyor.' }));
  if (!r.ok) throw new Error(j.error);
  return j;
}

const seatKey = (code) => `gelgit.oda3.${code}`;
export const savedToken = (code) => localStorage.getItem(seatKey(code));

export function onlineSession({ first, onRoom, onBatch, onError }) {
  const token = first.token; const { code } = first;
  localStorage.setItem(seatKey(code), token);
  let v = 0; let seen = 0; let dead = false; let timer; let fails = 0;
  const session = {
    code, online: true, you: first.you, state: null, room: first,
    async send(action) { take(await call({ op: 'act', code, token, action, since: seen })); },
    async setup(change) { take(await call({ op: change.start ? 'start' : 'setup', code, token, ...change })); },
    async leave() {
      dead = true; clearTimeout(timer); localStorage.removeItem(seatKey(code));
      await call({ op: 'leave', code, token }).catch(() => {});
    },
  };
  function take(room) {
    if (dead || room.v <= v) return;
    v = room.v; session.you = room.you; session.room = room; room.at = performance.now();
    const fresh = room.batches.filter((b) => b.n > seen);
    // İlk bağlanışta ya da çok geride kalınca geçmiş oynatılmaz, son durum gösterilir.
    const skip = room.state && ((!session.state && room.last > 0 && first.state) || (fresh.length && fresh[0].n > seen + 1));
    seen = Math.max(seen, room.last);
    onRoom(room);
    if (!room.state) return;
    if (skip) onBatch([], room.state, room); else fresh.forEach((b) => onBatch(b.ev, b.state, room));
    session.state = room.state;
  }
  async function poll() {
    if (dead) return;
    try {
      const r = await fetch(`/api/room?code=${code}&v=${v}&since=${seen}`, { headers: { 'x-seat': token }, cache: 'no-store' });
      const j = await r.json();
      if (r.status === 404) { dead = true; localStorage.removeItem(seatKey(code)); onError(j.error, true); return; }
      if (!r.ok) throw new Error(j.error);
      if (fails) onError(null);
      fails = 0; take(j);
    } catch { if (++fails === 3) onError('Bağlantı koptu, yeniden deneniyor.'); }
    timer = setTimeout(poll, document.hidden ? 5000 : fails ? 3000 : 1300);
  }
  session.begin = () => { take(first); poll(); };
  return session;
}
