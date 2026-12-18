import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyDuelBeer,
  duelBotActionDuration,
  duelBotChance,
  duelChance,
  duelRoundScore,
  duelWinner,
  rollDuelBot,
  type RybalkaDuelWinner,
} from '../lib/rybalkaCompetition';

test('fishing duel chances decrease every round and with fatigue', () => {
  assert.equal(duelChance(0.9, 0, 1), 0.9);
  assert.ok(duelChance(0.9, 0, 2) < duelChance(0.9, 0, 1));
  assert.ok(duelChance(0.9, 5, 1) < duelChance(0.9, 0, 1));
  assert.ok(duelChance(0.9, 10, 1) < duelChance(0.9, 5, 1));
});

test('fishing duel beer restores fatigue and raises intoxication', () => {
  assert.deepEqual(applyDuelBeer(5, 2), { fatigue: 3, intoxication: 3 });
  assert.deepEqual(applyDuelBeer(0, 5), { fatigue: 0, intoxication: 6 });
  assert.deepEqual(applyDuelBeer(0, 10), { fatigue: 0, intoxication: 10 });
});

test('fishing duel round scoring matches drawing rules', () => {
  assert.deepEqual(duelRoundScore(true, true), { playerPoint: false, botPoint: false });
  assert.deepEqual(duelRoundScore(false, false), { playerPoint: false, botPoint: false });
  assert.deepEqual(duelRoundScore(true, false), { playerPoint: true, botPoint: false });
  assert.deepEqual(duelRoundScore(false, true), { playerPoint: false, botPoint: true });
  assert.equal(duelWinner(3, 0), 'player' as RybalkaDuelWinner);
  assert.equal(duelWinner(0, 3), 'bot' as RybalkaDuelWinner);
  assert.equal(duelWinner(2, 2), null);
});

test('fishing duel bot has a hidden advantage over the player chances', () => {
  assert.ok(duelBotChance(0.9, 1) > duelChance(0.9, 0, 1));
  assert.ok(duelBotChance(0.72, 1) > duelChance(0.72, 0, 1));
  assert.ok(duelBotChance(0.9, 1) <= 0.98);
});

test('fishing duel bot catches only after a successful bite', () => {
  const noBite = rollDuelBot(1, () => 0.99);
  assert.deepEqual(noBite, { bite: false, caught: false });
  const caught = rollDuelBot(1, () => 0);
  assert.deepEqual(caught, { bite: true, caught: true });
});


test('fishing duel bot action animation lasts between 5 and 8 seconds', () => {
  assert.equal(duelBotActionDuration(() => 0), 5);
  assert.ok(duelBotActionDuration(() => 0.5) > 5);
  assert.ok(duelBotActionDuration(() => 0.999999) <= 8);
});
