// Botun tek işi: verilen durumda bir hamle seçmek.
import { TILES, RULES as R, CHARACTERS } from './data.js';
import { rent, buildCost, canBuild, ownedBy, partnerCost, sellValue } from './engine.js';

const N = TILES.length;

function tileScore(s, p, i) {
  const t = TILES[i]; const l = s.land[i]; const me = s.players[p];
  if (l) {
    if (l.owner === p) return 5;
    if (l.owner !== null) return -rent(s, i) * (l.partner === p ? 1 - R.partnerShare : 1);
    if (me.cash < t.price) return 0;
    const mates = TILES.filter((x, j) => x.d === t.d && s.land[j].owner === p).length;
    return 30 + t.price * 0.15 + mates * 40;
  }
  return { lighthouse: R.lapBonus, bottle: 15, diver: 40, market: 45, dock: 10, toll: -me.cash * R.taxRate, whirl: -15 }[t.kind];
}

export function botMove(s) {
  const p = s.turn; const me = s.players[p]; const { reserve, bold } = CHARACTERS[me.char];
  const spare = me.cash - reserve;
  switch (s.phase) {
    case 'roll': return { type: 'roll' };
    case 'steer': {
      const to = me.pos + s.dice[0] + s.dice[1];
      const at = (d) => tileScore(s, p, (to + d + N) % N) - (d ? 45 : 0);
      return { type: 'steer', delta: [0, 1, -1].sort((x, y) => at(y) - at(x))[0] };
    }
    case 'buy': {
      const t = TILES[me.pos];
      const mates = TILES.filter((x, j) => x.d === t.d && s.land[j].owner !== null && s.land[j].owner === p).length;
      return { type: spare * bold + mates * 40 >= t.price ? 'buy' : 'pass' };
    }
    case 'partner': return { type: spare * bold * 0.6 >= partnerCost(s, me.pos) ? 'partner' : 'pass' };
    case 'ferry': {
      const danger = (from) => {
        let v = 0; for (let k = 4; k <= 10; k++) v += tileScore(s, p, (from + k) % N); return v / 7;
      };
      let to = me.pos; do to = (to + 1) % N; while (TILES[to].kind !== 'dock');
      const lap = to < me.pos ? R.lapBonus : 0;
      return { type: danger(to) + lap - R.ferryFee > danger(me.pos) + 15 ? 'ferry' : 'pass' };
    }
    case 'diver': return { type: 'shell', i: s.seed % 3 < 0 ? (s.seed % 3) + 3 : s.seed % 3 };
    case 'debt': {
      const short = s.pending.total - me.cash;
      const mine = ownedBy(s, p).sort((x, y) => sellValue(s, x) - sellValue(s, y));
      return { type: 'sell', i: mine.find((i) => sellValue(s, i) >= short && s.land[i].partner === null) ?? mine[mine.length - 1] };
    }
    case 'end': {
      const best = ownedBy(s, p).filter((i) => canBuild(s, i) && buildCost(s, i) <= spare * bold)
        .map((i) => [i, (rent(s, i, 'low', s.land[i].level + 1) + rent(s, i, 'high', s.land[i].level + 1)
          - rent(s, i, 'low') - rent(s, i, 'high')) / buildCost(s, i)])
        .sort((x, y) => y[1] - x[1])[0];
      return best ? { type: 'build', i: best[0] } : { type: 'end' };
    }
  }
}
