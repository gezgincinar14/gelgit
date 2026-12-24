// Saf kural motoru. Durum düz JSON'dur; apply(state, action) durumu ilerletir ve
// olay listesi döndürür. DOM bilmez, tarayıcı ve sunucu aynı motoru kullanır.
// Bir tur: zar at, git, varsa tek bir karar ver. Tur kendiliğinden biter.
import { RULES as R, TILES, DISTRICTS, TERRAIN, CARDS, CHARACTERS } from './data.js';

const N = TILES.length;
export const VERSION = 2;

function rand(s) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const die = (s) => 1 + Math.floor(rand(s) * 6);
function shuffled(s, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function newGame({ seats, limit = 15, seed = (Math.random() * 2 ** 31) | 0 }) {
  const s = {
    v: VERSION, seed, limit, round: 1, tide: 'low', turn: 0, phase: 'roll', pending: null,
    permit: false, dice: null, deck: [], winner: null,
    players: seats.map((x) => ({ char: x.char, name: x.name || CHARACTERS[x.char].name, bot: !!x.bot, cash: R.startCash, pos: 0, out: false })),
    land: TILES.map((t) => (t.kind === 'land' ? { owner: null, level: 0 } : null)),
  };
  s.deck = shuffled(s, CARDS.keys());
  return s;
}

export const buildCost = (i) => Math.round(TILES[i].price * R.buildRate);
export const invested = (s, i) => Math.round(TILES[i].price * (1 + R.buildRate * s.land[i].level));
export const sellValue = (s, i) => Math.round(invested(s, i) * R.sellRate);
export const hasUnion = (s, i) => {
  const o = s.land[i].owner;
  return o !== null && TILES.every((t, j) => t.d !== TILES[i].d || s.land[j].owner === o);
};
// Son turlarda ay büyür ve kiralar her tur artar, oyun sonsuza uzamaz.
export const moon = (s) => 1 + Math.max(0, s.round - R.moonFrom) * R.moonStep;
export function rent(s, i, tide = s.tide, level = s.land[i].level) {
  const t = TILES[i];
  return Math.round(t.price * R.rentRate[level] * TERRAIN[DISTRICTS[t.d].terrain][tide] * (hasUnion(s, i) ? R.unionBonus : 1) * moon(s));
}
export const ownedBy = (s, p) => TILES.flatMap((_, i) => (s.land[i]?.owner === p ? [i] : []));
export const netWorth = (s, p) => (s.players[p].out ? 0 : ownedBy(s, p).reduce((n, i) => n + invested(s, i), s.players[p].cash));
const canRaise = (s, p) => ownedBy(s, p).reduce((n, i) => n + sellValue(s, i), s.players[p].cash);
export const nextDock = (i) => { for (let k = 1; k <= N; k++) if (TILES[(i + k) % N].kind === 'dock') return (i + k) % N; };
// Fener'den geçen her arsasına, kendi arsasına gelen yalnızca oraya kat çıkabilir.
export function buildable(s) {
  const me = s.players[s.turn]; const all = ownedBy(s, s.turn);
  return (s.permit ? all : all.filter((i) => i === me.pos)).filter((i) => s.land[i].level < R.maxLevel && me.cash >= buildCost(i));
}

export function apply(s, a) {
  const ev = []; const p = s.turn; const me = s.players[p];
  const need = (ph) => { if (s.phase !== ph) throw new Error('Bu hamle şu an yapılamaz.'); };
  const say = (text) => ev.push({ t: 'log', p, text });
  const gain = (q, n) => { s.players[q].cash += n; ev.push({ t: 'cash', p: q, n }); };

  function settle(to, n) { gain(p, -n); if (to !== null) gain(to, n); }
  function charge(to, n) {
    if (me.cash >= n) { settle(to, n); return true; }
    if (canRaise(s, p) >= n) { s.phase = 'debt'; s.pending = { to, total: n }; return false; }
    if (to !== null) gain(to, canRaise(s, p));
    s.land.forEach((l) => { if (l?.owner === p) Object.assign(l, { owner: null, level: 0 }); });
    me.cash = 0; me.out = true; ev.push({ t: 'out', p }); say('battı.');
    const alive = s.players.flatMap((x, i) => (x.out ? [] : [i]));
    if (alive.length === 1) { s.phase = 'over'; s.winner = alive[0]; ev.push({ t: 'over', p: s.winner }); } else endTurn();
    return false;
  }
  function walk(steps) {
    const path = [];
    for (let k = 0; k < steps; k++) {
      me.pos = (me.pos + 1) % N; path.push(me.pos);
      if (me.pos === 0) { me.cash += R.lapBonus; s.permit = true; }
    }
    ev.push({ t: 'move', p, path });
    if (path.includes(0)) { ev.push({ t: 'lap', p, n: R.lapBonus }); say(`Fener’den geçti, ${R.lapBonus} kazandı.`); }
  }
  // Kalan tek karar kat çıkmaktır; o da yoksa tur biter.
  function wrap() { if (buildable(s).length) s.phase = 'build'; else endTurn(); }
  function land() {
    const i = me.pos; const t = TILES[i]; const l = s.land[i];
    if (l) {
      if (l.owner === null) { if (me.cash >= t.price) s.phase = 'buy'; else wrap(); return; }
      if (l.owner === p) { wrap(); return; }
      const n = rent(s, i); say(`${s.players[l.owner].name} oyuncusuna ${n} kira ödedi.`);
      if (charge(l.owner, n)) wrap();
    } else if (t.kind === 'bottle') drawCard();
    else if (t.kind === 'dock') { say('vapurla karşı iskeleye geçti.'); ev.push({ t: 'ferry', p }); walk((nextDock(i) - i + N) % N); wrap(); } else wrap();
  }
  function drawCard() {
    if (!s.deck.length) s.deck = shuffled(s, CARDS.keys());
    const c = s.deck.pop(); const { fx } = CARDS[c]; ev.push({ t: 'card', p, c });
    if (fx.cash > 0) gain(p, fx.cash);
    else if (fx.cash) { if (!charge(null, -fx.cash)) return; } else if (fx.each) {
      s.players.forEach((x, q) => { if (q === p || x.out) return; const n = Math.min(fx.each, x.cash); gain(q, -n); gain(p, n); });
    } else if (fx.goto !== undefined) walk((fx.goto - me.pos + N) % N || N);
    else if (fx.tide) flipTide();
    else if (fx.freeBuild) {
      const i = ownedBy(s, p).find((j) => s.land[j].level < R.maxLevel);
      if (i !== undefined) { s.land[i].level++; ev.push({ t: 'build', p, i }); }
    }
    wrap();
  }
  function flipTide() { s.tide = s.tide === 'low' ? 'high' : 'low'; ev.push({ t: 'tide', tide: s.tide }); }
  function endTurn() {
    s.permit = false; s.pending = null;
    do {
      s.turn++;
      if (s.turn === s.players.length) {
        s.turn = 0; s.round++;
        if (s.limit && s.round > s.limit) {
          s.round = s.limit; s.phase = 'over';
          s.winner = s.players.map((_, i) => i).sort((x, y) => netWorth(s, y) - netWorth(s, x))[0];
          ev.push({ t: 'over', p: s.winner }); return;
        }
        if ((s.round - 1) % R.tideRounds === 0) flipTide();
      }
    } while (s.players[s.turn].out);
    s.phase = 'roll'; ev.push({ t: 'turn', p: s.turn });
  }

  switch (a.type) {
    case 'roll': need('roll'); s.dice = [die(s), die(s)]; ev.push({ t: 'dice', p, dice: s.dice }); walk(s.dice[0] + s.dice[1]); land(); break;
    case 'buy': {
      need('buy'); const i = me.pos; me.cash -= TILES[i].price; s.land[i].owner = p;
      ev.push({ t: 'cash', p, n: -TILES[i].price }, { t: 'bought', p, i }); say(`${TILES[i].name} arsasını aldı.`);
      if (s.permit) wrap(); else endTurn();
      break;
    }
    case 'build': {
      need('build'); if (!buildable(s).includes(a.i)) throw new Error('Buraya kat çıkılamaz.');
      gain(p, -buildCost(a.i)); s.land[a.i].level++; ev.push({ t: 'build', p, i: a.i }); say(`${TILES[a.i].name} arsasına kat çıktı.`); endTurn();
      break;
    }
    case 'pass': if (s.phase === 'buy' && s.permit) wrap(); else if (['buy', 'build'].includes(s.phase)) endTurn(); else need('buy'); break;
    case 'sell': {
      need('debt'); if (s.land[a.i]?.owner !== p) throw new Error('Bu arsa senin değil.');
      gain(p, sellValue(s, a.i)); Object.assign(s.land[a.i], { owner: null, level: 0 }); ev.push({ t: 'sold', p, i: a.i }); say(`${TILES[a.i].name} arsasını sattı.`);
      if (me.cash >= s.pending.total) { const { to, total } = s.pending; s.pending = null; settle(to, total); wrap(); }
      break;
    }
    default: throw new Error('Bilinmeyen hamle.');
  }
  return ev;
}
