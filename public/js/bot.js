// Botun tek işi: verilen durumda bir hamle seçmek.
import { TILES, CHARACTERS } from './data.js';
import { rent, buildCost, buildable, ownedBy, sellValue } from './engine.js';

export function botMove(s) {
  const p = s.turn; const me = s.players[p]; const { reserve, bold } = CHARACTERS[me.char]; const spare = (me.cash - reserve) * bold;
  switch (s.phase) {
    case 'roll': return { type: 'roll' };
    case 'buy': {
      const t = TILES[me.pos]; const mates = TILES.filter((x, j) => x.d === t.d && s.land[j]?.owner === p).length;
      return { type: spare + mates * 50 >= t.price ? 'buy' : 'pass' };
    }
    case 'build': {
      const worth = (i) => ['low', 'high'].reduce((n, t) => n + rent(s, i, t, s.land[i].level + 1) - rent(s, i, t), 0) / buildCost(i);
      const best = buildable(s).filter((i) => buildCost(i) <= spare).sort((x, y) => worth(y) - worth(x))[0];
      return best === undefined ? { type: 'pass' } : { type: 'build', i: best };
    }
    case 'debt': {
      const short = s.pending.total - me.cash; const mine = ownedBy(s, p).sort((x, y) => sellValue(s, x) - sellValue(s, y));
      return { type: 'sell', i: mine.find((i) => sellValue(s, i) >= short) ?? mine.at(-1) };
    }
  }
}
