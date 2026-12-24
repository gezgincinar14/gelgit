// Saf kural motoru. Durum düz JSON'dur; apply(state, action) durumu ilerletir ve
// olay listesi döndürür. DOM bilmez, bu yüzden aynen bir sunucuda da çalışabilir.
import { RULES as R, TILES, DISTRICTS, TERRAIN, CARDS, CHARACTERS } from './data.js';

const N = TILES.length;

function rand(s) {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const die = (s) => 1 + Math.floor(rand(s) * 6);
function shuffled(s, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newGame({ seats, limit = 20, seed = (Math.random() * 2 ** 31) | 0 }) {
  const s = {
    v: 1, seed, limit, round: 1, tide: 'low', turn: 0, phase: 'roll', pending: null,
    built: false, discount: false, dice: null, deck: [], winner: null,
    players: seats.map((x) => ({
      char: x.char, name: x.name || CHARACTERS[x.char].name, bot: !!x.bot,
      cash: R.startCash, pos: 0, compass: R.compassStart, out: false, laps: 0,
    })),
    land: TILES.map((t) => (t.kind === 'land' ? { owner: null, partner: null, level: 0 } : null)),
  };
  s.deck = shuffled(s, CARDS.keys());
  return s;
}

export const buildCost = (s, i) =>
  Math.round(TILES[i].price * R.buildRate * (s.discount ? 0.5 : 1));
export const invested = (s, i) =>
  Math.round(TILES[i].price * (1 + R.buildRate * s.land[i].level));
export const sellValue = (s, i) => Math.round(invested(s, i) * R.sellRate);
export const partnerCost = (s, i) => Math.round(invested(s, i) * R.partnerCost);
export const hasUnion = (s, i) => {
  const o = s.land[i].owner;
  return o !== null && TILES.every((t, j) => t.d !== TILES[i].d || s.land[j].owner === o);
};
// Dolunay: 12. turdan sonra kiralar her tur biraz daha artar, oyun sonsuza uzamaz.
export const moon = (s) => 1 + Math.max(0, s.round - R.moonFrom) * R.moonStep;
export function rent(s, i, tide = s.tide, level = s.land[i].level) {
  const t = TILES[i];
  const mult = TERRAIN[DISTRICTS[t.d].terrain][tide] * (hasUnion(s, i) ? R.unionBonus : 1) * moon(s);
  return Math.round(t.price * R.rentRate[level] * mult);
}
export const ownedBy = (s, p) => TILES.flatMap((_, i) => (s.land[i]?.owner === p ? [i] : []));
export const netWorth = (s, p) =>
  s.players[p].out ? 0 : s.land.reduce((sum, l, i) => {
    if (!l || l.owner === null) return sum;
    const share = l.owner === p ? (l.partner === null ? 1 : 1 - R.partnerShare)
      : l.partner === p ? R.partnerShare : 0;
    return sum + Math.round(invested(s, i) * share);
  }, s.players[p].cash);
const saleShare = (s, i) => (s.land[i].partner === null ? 1 : 1 - R.partnerShare);
const canRaise = (s, p) =>
  s.players[p].cash + ownedBy(s, p).reduce((n, i) => n + Math.round(sellValue(s, i) * saleShare(s, i)), 0);

export const canBuild = (s, i) =>
  ['roll', 'end'].includes(s.phase) && !s.built && s.land[i]?.owner === s.turn &&
  s.land[i].level < R.maxLevel && s.players[s.turn].cash >= buildCost(s, i);

export const nextDock = (i) => {
  for (let k = 1; k <= N; k++) if (TILES[(i + k) % N].kind === 'dock') return (i + k) % N;
};

export function apply(s, a) {
  const ev = [];
  const p = s.turn;
  const me = s.players[p];
  const need = (...ph) => {
    if (!ph.includes(s.phase)) throw new Error(`${a.type} şu an yapılamaz (${s.phase})`);
  };
  const say = (text) => ev.push({ t: 'log', p, text });
  const gain = (q, n, why) => { s.players[q].cash += n; ev.push({ t: 'cash', p: q, n, why }); };

  function finish() {
    const alive = s.players.flatMap((x, i) => (x.out ? [] : [i]));
    if (alive.length > 1) return false;
    s.phase = 'over'; s.winner = alive[0]; s.pending = null;
    ev.push({ t: 'over', p: s.winner });
    return true;
  }
  // shares: [{to, n}] alacaklılar; to === null banka
  function settle(shares) {
    for (const { to, n } of shares) {
      me.cash -= n;
      ev.push({ t: 'cash', p, n: -n });
      if (to !== null) gain(to, n);
    }
  }
  function charge(shares, then = 'end') {
    const total = shares.reduce((n, x) => n + x.n, 0);
    if (me.cash >= total) { settle(shares); s.pending = null; s.phase = then; return true; }
    if (canRaise(s, p) >= total) {
      s.phase = 'debt'; s.pending = { shares, total };
      say(`${total} ödemesi gerekiyor, satış yapmak zorunda.`);
      return false;
    }
    const pot = canRaise(s, p);
    shares.forEach(({ to, n }) => { if (to !== null) gain(to, Math.round((pot * n) / total)); });
    s.land.forEach((l) => {
      if (!l) return;
      if (l.owner === p) Object.assign(l, { owner: null, partner: null, level: 0 });
      if (l.partner === p) l.partner = null;
    });
    me.cash = 0; me.out = true; s.pending = null;
    ev.push({ t: 'out', p }); say('battı ve oyundan çıktı.');
    if (!finish()) { s.phase = 'end'; endTurn(); }
    return false;
  }
  function sell(i) {
    const l = s.land[i]; const v = sellValue(s, i); const mine = Math.round(v * saleShare(s, i));
    if (l.partner !== null) gain(l.partner, v - mine);
    gain(p, mine);
    Object.assign(l, { owner: null, partner: null, level: 0 });
    ev.push({ t: 'sold', p, i }); say(`${TILES[i].name} arsasını sattı.`);
  }
  function walk(steps) {
    const dir = Math.sign(steps); const path = [];
    for (let k = 0; k < Math.abs(steps); k++) {
      me.pos = (me.pos + dir + N) % N;
      path.push(me.pos);
      if (me.pos === 0 && dir > 0) lap();
    }
    ev.push({ t: 'move', p, path });
  }
  function lap() {
    me.laps++; me.cash += R.lapBonus; me.compass = Math.min(R.compassMax, me.compass + 1);
    ev.push({ t: 'lap', p, n: R.lapBonus });
  }
  function land() {
    const i = me.pos; const t = TILES[i]; const l = s.land[i];
    s.phase = 'end';
    ev.push({ t: 'land', p, i });
    if (l) {
      if (l.owner === null) { if (me.cash >= t.price) s.phase = 'buy'; return; }
      if (l.owner === p) return;
      const full = rent(s, i); const cut = Math.round(full * R.partnerShare);
      const shares = l.partner === null ? [{ to: l.owner, n: full }]
        : l.partner === p ? [{ to: l.owner, n: full - cut }]
          : [{ to: l.owner, n: full - cut }, { to: l.partner, n: cut }];
      say(`${t.name} için ${shares.reduce((n, x) => n + x.n, 0)} kira ödüyor.`);
      const offer = l.partner === null && me.cash - full >= partnerCost(s, i);
      charge(shares, offer ? 'partner' : 'end');
    } else if (t.kind === 'bottle') drawCard();
    else if (t.kind === 'dock') { if (me.cash >= R.ferryFee) s.phase = 'ferry'; }
    else if (t.kind === 'diver') {
      s.phase = 'diver'; s.pending = { shells: shuffled(s, [130, 45, -55]) };
    } else if (t.kind === 'whirl') {
      const n = die(s); say(`girdaba kapıldı, ${n} adacık geri sürüklendi.`);
      ev.push({ t: 'whirl', p, n }); walk(-n); land();
    } else if (t.kind === 'market') { s.discount = true; s.built = false; say('Gece Pazarı’nda: bu tur inşaat yarı fiyatına.'); }
    else if (t.kind === 'toll') {
      const n = Math.round(me.cash * R.taxRate); say(`Kantar’da nakdinin onda birini (${n}) bıraktı.`);
      charge([{ to: null, n }]);
    }
  }
  function drawCard() {
    if (!s.deck.length) s.deck = shuffled(s, CARDS.keys());
    const c = s.deck.pop(); const { fx } = CARDS[c];
    ev.push({ t: 'card', p, c });
    if (fx.cash > 0) gain(p, fx.cash);
    else if (fx.cash < 0) charge([{ to: null, n: -fx.cash }]);
    else if (fx.each) {
      s.players.forEach((x, q) => {
        if (q === p || x.out) return;
        const n = Math.min(fx.each, x.cash); gain(q, -n); gain(p, n);
      });
    } else if (fx.compass) me.compass = Math.min(R.compassMax, me.compass + fx.compass);
    else if (fx.move) { walk(fx.move); land(); }
    else if (fx.goto !== undefined) { walk((fx.goto - me.pos + N) % N || N); land(); }
    else if (fx.tide) flipTide();
    else if (fx.repair) {
      const n = ownedBy(s, p).reduce((k, i) => k + s.land[i].level, 0) * fx.repair;
      if (n) charge([{ to: null, n }]);
    } else if (fx.freeBuild) {
      const i = ownedBy(s, p).filter((j) => s.land[j].level < R.maxLevel)
        .sort((x, y) => TILES[x].price - TILES[y].price)[0];
      if (i !== undefined) { s.land[i].level++; ev.push({ t: 'build', p, i }); }
    }
  }
  function flipTide() { s.tide = s.tide === 'low' ? 'high' : 'low'; ev.push({ t: 'tide', tide: s.tide }); }
  function endTurn() {
    s.built = false; s.discount = false; s.dice = null; s.pending = null;
    do {
      s.turn++;
      if (s.turn === s.players.length) {
        s.turn = 0; s.round++;
        if (s.limit && s.round > s.limit) {
          s.round = s.limit; s.phase = 'over';
          s.winner = s.players.map((_, i) => i).sort((x, y) => netWorth(s, y) - netWorth(s, x))[0];
          ev.push({ t: 'over', p: s.winner });
          return;
        }
        if ((s.round - 1) % R.tideRounds === 0) flipTide();
      }
    } while (s.players[s.turn].out);
    s.phase = 'roll'; ev.push({ t: 'turn', p: s.turn });
  }

  switch (a.type) {
    case 'roll': {
      need('roll');
      s.dice = [die(s), die(s)]; ev.push({ t: 'dice', p, dice: s.dice });
      s.phase = 'steer';
      const canSteer = me.compass > 0;
      if (s.dice[0] === s.dice[1]) {
        me.compass = Math.min(R.compassMax, me.compass + 1); say('çift attı, bir pusula kazandı.');
      }
      if (!canSteer) { walk(s.dice[0] + s.dice[1]); land(); }
      break;
    }
    case 'steer': {
      need('steer');
      const d = Math.sign(a.delta || 0);
      if (d) { me.compass--; say('pusulasını kullandı.'); }
      walk(s.dice[0] + s.dice[1] + d); land();
      break;
    }
    case 'buy': {
      need('buy');
      const t = TILES[me.pos]; me.cash -= t.price; s.land[me.pos].owner = p;
      ev.push({ t: 'cash', p, n: -t.price }, { t: 'bought', p, i: me.pos });
      say(`${t.name} arsasını aldı.`); s.phase = 'end';
      break;
    }
    case 'partner': {
      need('partner');
      const i = me.pos; const n = partnerCost(s, i); me.cash -= n; ev.push({ t: 'cash', p, n: -n });
      gain(s.land[i].owner, n); s.land[i].partner = p; ev.push({ t: 'bought', p, i });
      say(`${TILES[i].name} arsasına ortak oldu.`); s.phase = 'end';
      break;
    }
    case 'ferry': {
      need('ferry');
      const to = nextDock(me.pos); me.cash -= R.ferryFee; ev.push({ t: 'cash', p, n: -R.ferryFee });
      say(`vapurla ${TILES[to].name} tarafına geçti.`); walk((to - me.pos + N) % N); s.phase = 'end';
      break;
    }
    case 'shell': {
      need('diver');
      const { shells } = s.pending; const n = shells[a.i];
      if (n === undefined) throw new Error('Geçersiz midye');
      ev.push({ t: 'shell', p, i: a.i, shells }); s.pending = null; s.phase = 'end';
      if (n > 0) gain(p, n); else charge([{ to: null, n: -n }]);
      break;
    }
    case 'pass': need('buy', 'partner', 'ferry'); s.phase = 'end'; break;
    case 'build': {
      if (!canBuild(s, a.i)) throw new Error('Burada inşaat yapılamaz');
      const n = buildCost(s, a.i); me.cash -= n; s.land[a.i].level++; s.built = true; s.discount = false;
      ev.push({ t: 'cash', p, n: -n }, { t: 'build', p, i: a.i });
      say(`${TILES[a.i].name} arsasına kat çıktı.`);
      break;
    }
    case 'sell': {
      need('debt');
      if (s.land[a.i]?.owner !== p) throw new Error('Bu arsa senin değil');
      sell(a.i);
      if (me.cash >= s.pending.total) { settle(s.pending.shares); s.pending = null; s.phase = 'end'; }
      break;
    }
    case 'end': need('end'); endTurn(); break;
    default: throw new Error(`Bilinmeyen hamle: ${a.type}`);
  }
  return ev;
}
