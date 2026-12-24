import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, apply, rent, netWorth, partnerCost, nextDock } from '../public/js/engine.js';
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
  for (let i = 0; i < 300; i++) { const s = play(4, i * 31 + 5, 20); early += s.players.some((x) => x.out); w[s.winner]++; }
  stats.push({ n: '4, 20 tur', wins: w.join('/'), ortTur: `%${Math.round(early / 3)} iflaslı` });
  console.table(stats);
});

test('aynı tohum aynı oyunu verir, durum JSON olarak taşınabilir', () => {
  assert.deepEqual(play(3, 42, 15), play(3, 42, 15));
  const s = newGame({ seats: seats(2), seed: 9 });
  const copy = JSON.parse(JSON.stringify(s));
  apply(s, { type: 'roll' }); apply(copy, { type: 'roll' });
  assert.deepEqual(s, copy);
});

test('gelgit, mahalle birliği ve ortaklık kirayı etkiler', () => {
  const s = newGame({ seats: seats(3), seed: 1 });
  s.land[1].owner = 1;
  assert.ok(rent(s, 1, 'high') > rent(s, 1, 'low'));
  const alone = rent(s, 1);
  s.land[2].owner = 1; s.land[4].owner = 1;
  assert.ok(rent(s, 1) > alone);
  s.land[1].partner = 2;
  s.phase = 'steer'; s.dice = [1, 1]; s.players[0].pos = 29; s.players[0].compass = 0;
  const before = s.players.map((x) => x.cash); const due = rent(s, 1);
  apply(s, { type: 'steer', delta: 0 });
  assert.equal(s.players[0].cash, before[0] + R.lapBonus - due);
  assert.equal(s.players[1].cash + s.players[2].cash, before[1] + before[2] + due);
  assert.ok(s.players[2].cash > before[2]);
});

test('ödeyemeyen satar, satacak şeyi yoksa batar', () => {
  const s = newGame({ seats: seats(2), seed: 1 });
  s.land[29] = { owner: 1, partner: null, level: 3 }; s.land[21].owner = 0; s.land[22].owner = 0; s.land[24].owner = 0;
  s.players[0].pos = 27; s.players[0].cash = 400; s.tide = 'high'; s.phase = 'steer'; s.dice = [1, 1];
  apply(s, { type: 'steer' });
  assert.equal(s.phase, 'debt');
  while (s.phase === 'debt') apply(s, botMove(s));
  assert.equal(s.phase, 'end');
  const z = newGame({ seats: seats(2), seed: 1 });
  z.land[29] = { owner: 1, partner: null, level: 3 };
  z.players[0].pos = 27; z.players[0].cash = 10; z.phase = 'steer'; z.dice = [1, 1];
  apply(z, { type: 'steer' });
  assert.equal(z.phase, 'over'); assert.equal(z.winner, 1);
});

test('sırası olmayan hamle reddedilir', () => {
  const s = newGame({ seats: seats(2), seed: 1 });
  assert.throws(() => apply(s, { type: 'buy' }));
  assert.throws(() => apply(s, { type: 'build', i: 1 }));
  assert.equal(nextDock(25), 5); assert.equal(TILES.length, 30);
  assert.equal(netWorth(s, 0), R.startCash); assert.ok(partnerCost(s, 1) > 0);
});
