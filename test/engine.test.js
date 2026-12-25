import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, apply, rent, netWorth, nextDock, buildable } from '../public/js/engine.js';
import { botMove } from '../public/js/bot.js';
import { TILES, RULES as R } from '../public/js/data.js';

const seats = (n) => [...Array(n).keys()].map((char) => ({ char, bot: true }));
function play(n, seed, limit) {
  const s = newGame({ seats: seats(n), seed, limit });
  let k = 0;
  while (s.phase !== 'over') {
    apply(s, botMove(s));
    for (const x of s.players) assert.ok(x.cash >= 0 && Number.isInteger(x.cash), `nakit ${x.cash}`);
    assert.ok(++k < 20000, 'oyun bitmiyor');
  }
  return s;
}

test('bot oyunları her kişi sayısında kurallara uygun biter', () => {
  const stats = [];
  for (const n of [2, 3, 4]) {
    const wins = Array(n).fill(0); let ko = 0; let rounds = 0;
    for (let i = 0; i < 300; i++) {
      const s = play(n, i * 7919 + 1, 0);
      wins[s.winner]++; ko += s.players.some((x) => x.out); rounds += s.round;
    }
    stats.push({ n, wins: wins.join('/'), ortTur: (rounds / 300).toFixed(1) });
    assert.equal(ko, 300);
  }
  let early = 0; const w = [0, 0, 0, 0];
  for (let i = 0; i < 300; i++) { const s = play(4, i * 31 + 5, 15); early += s.players.some((x) => x.out); w[s.winner]++; }
  stats.push({ n: '4, 15 tur', wins: w.join('/'), ortTur: `%${Math.round(early / 3)} iflaslı` });
  console.table(stats);
});

test('aynı tohum aynı oyunu verir, durum JSON olarak taşınabilir', () => {
  assert.deepEqual(play(3, 42, 15), play(3, 42, 15));
  const s = newGame({ seats: seats(2), seed: 9 });
  const copy = JSON.parse(JSON.stringify(s));
  apply(s, { type: 'roll' }); apply(copy, { type: 'roll' });
  assert.deepEqual(s, copy);
});

const at = (o) => { const s = newGame({ seats: seats(3), seed: 1 }); Object.assign(s, o); return s; };

test('gelgit, mahalle birliği ve son turlar kirayı etkiler', () => {
  const s = at({}); s.land[1].owner = 1;
  assert.ok(rent(s, 1, 'high') > rent(s, 1, 'low')); assert.ok(rent(s, 5, 'low') > rent(s, 5, 'high'));
  const alone = rent(s, 1); s.land[2].owner = 1; s.land[3].owner = 1; assert.ok(rent(s, 1) > alone);
  const early = rent(s, 1); s.round = 14; assert.ok(rent(s, 1) > early);
});

test('kat hakkı: kendi arsan ya da Fener geçişi', () => {
  const s = at({}); s.land[1].owner = 0; s.land[2].owner = 0; s.players[0].pos = 1;
  assert.deepEqual(buildable(s), [1]); s.permit = true; assert.deepEqual(buildable(s), [1, 2]);
  s.phase = 'build'; apply(s, { type: 'build', i: 2 }); assert.equal(s.land[2].level, 1); assert.equal(s.turn, 1); assert.equal(s.permit, false);
});

test('ödeyemeyen satar, satacak şeyi yoksa batar', () => {
  const s = at({ phase: 'debt', pending: { to: 1, total: 200 } }); s.players[0].cash = 20; s.land[16].owner = 0; s.land[17].owner = 0;
  const before = s.players[1].cash; while (s.phase === 'debt') apply(s, botMove(s));
  assert.equal(s.players[1].cash, before + 200); assert.ok(s.players[0].cash >= 0); assert.equal(s.turn, 1);
  let broke = 0; for (let seed = 1; seed < 40; seed++) { const z = newGame({ seats: seats(2), seed }); z.land.forEach((l) => l && Object.assign(l, { owner: 1, level: 3 })); z.players[0].cash = 1; apply(z, { type: 'roll' }); if (z.phase === 'over') { broke++; assert.equal(z.winner, 1); } }
  assert.ok(broke > 20);
});

test('sırası olmayan hamle reddedilir', () => {
  const s = at({}); assert.throws(() => apply(s, { type: 'buy' })); assert.throws(() => apply(s, { type: 'pass' })); assert.throws(() => apply(s, { type: 'build', i: 1 }));
  assert.equal(nextDock(14), 4); assert.equal(TILES.length, 20); assert.equal(netWorth(s, 0), R.startCash);
});
