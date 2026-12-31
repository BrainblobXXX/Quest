import assert from 'node:assert/strict';
import test from 'node:test';
import { tirPlugin } from '../lib/mechanics';
import type { PluginContext } from '../lib/core';
import {
  tirLandingY,
  tirPointHit,
  tirTargetHit,
  tirTextForScore,
  type TirConfig,
} from '../lib/mechanics/tir/model';

function makeContext(values: number[] = []): PluginContext {
  let index = 0;
  return {
    rng: () => values[index++] ?? 0.9,
    now: () => 1,
    counters: {},
    initialCounters: {},
    items: {},
    flags: {},
    encounters: {},
    getAssetUrl: (asset) => asset,
  };
}

const target = { x: 0.5, y: 0.4, radius: 0.2, centerRadius: 0.08, sweetSpot: 0.6 };

function soloConfig(overrides: Partial<TirConfig> = {}): TirConfig {
  return {
    mode: 'solo',
    targetScore: 1,
    attempts: 3,
    target,
    winScene: 'win',
    loseScene: 'lose',
    texts: {
      playerHit: 'hit',
      playerMiss: 'miss',
    },
    ...overrides,
  };
}

function duelConfig(overrides: Partial<TirConfig> = {}): TirConfig {
  return {
    mode: 'duel',
    targetScore: 3,
    target,
    opponentTarget: { ...target, x: 0.75 },
    opponent: { name: 'ROBBIN', hitChance: 0.5 },
    winScene: 'win',
    loseScene: 'lose',
    ...overrides,
  };
}

function reduce(state: ReturnType<NonNullable<typeof tirPlugin.createState>>, event: object, ctx = makeContext()) {
  return tirPlugin.reduce(state, event as never, ctx);
}

function stateFor(config: TirConfig) {
  assert.ok(tirPlugin.createState);
  return tirPlugin.createState(config, makeContext());
}

test('tir hit zone is a central interval, not a single point', () => {
  assert.equal(tirTargetHit(0.6, target), true);
  assert.equal(tirTargetHit(0.68, target), true);
  assert.equal(tirTargetHit(0.52, target), true);
  assert.equal(tirTargetHit(0.69, target), false);
  assert.equal(tirTargetHit(0.51, target), false);
  assert.equal(tirTargetHit(-1, target), false);
  assert.equal(tirTargetHit(2, target), false);
  assert.ok(Math.abs(tirLandingY(0.6, target) - target.y) < 1e-9);
});

test('tir solo needs a hit and has several attempts before defeat', () => {
  let state = stateFor(soloConfig());
  state = reduce(state, { type: 'release', payload: { charge: 0.6 } }).state;
  assert.equal(state.phase, 'flight');
  assert.equal(state.playerScore, 1);
  state = reduce(state, { type: 'shot-finished' }).state;
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'player');
  const won = reduce(state, { type: 'continue' });
  assert.equal(won.status, 'completed');
  assert.deepEqual(won.effects, [{ type: 'goto', scene: 'win' }]);

  let losing = stateFor(soloConfig());
  for (let shot = 0; shot < 3; shot += 1) {
    losing = reduce(losing, { type: 'release', payload: { charge: 0.2 } }).state;
    assert.equal(losing.phase, 'flight');
    losing = reduce(losing, { type: 'shot-finished' }).state;
  }
  assert.equal(losing.phase, 'finished');
  assert.equal(losing.winner, 'opponent');
  assert.equal(losing.attemptsLeft, 0);
  const lost = reduce(losing, { type: 'continue' });
  assert.equal(lost.status, 'completed');
  assert.deepEqual(lost.effects, [{ type: 'goto', scene: 'lose' }]);
});

test('tir solo does not accept a second shot while the arrow is in flight', () => {
  let state = stateFor(soloConfig());
  state = reduce(state, { type: 'release', payload: { charge: 0.6 } }).state;
  const second = reduce(state, { type: 'release', payload: { charge: 0.6 } });
  assert.equal(second.state.phase, 'flight');
  assert.equal(second.state.playerScore, 1);
  assert.equal(second.state.attemptsLeft, 2);
});

test('tir duel shoots both sides in one round and plays to three', () => {
  // Bot always misses; player always hits the centre.
  let state = stateFor(duelConfig());
  for (let round = 0; round < 3; round += 1) {
    state = reduce(state, { type: 'release', payload: { charge: 0.6 } }, makeContext([0.99])).state;
    assert.equal(state.phase, 'flight');
    state = reduce(state, { type: 'shot-finished' }).state;
    if (round < 2) assert.equal(state.phase, 'aim');
  }
  assert.equal(state.playerScore, 3);
  assert.equal(state.opponentScore, 0);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'player');
  const result = reduce(state, { type: 'continue' });
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.effects, [{ type: 'goto', scene: 'win' }]);
});

test('tir duel can end in defeat when the bot reaches the target first', () => {
  let state = stateFor(duelConfig({ targetScore: 1 }));
  state = reduce(state, { type: 'release', payload: { charge: 0.2 } }, makeContext([0.01])).state;
  state = reduce(state, { type: 'shot-finished' }).state;
  assert.equal(state.phase, 'finished');
  assert.equal(state.opponentScore, 1);
  assert.equal(state.playerScore, 0);
  assert.equal(state.winner, 'opponent');
});

test('tir uses original score texts and picks variants', () => {
  const text = tirTextForScore({ score: { '1:0': ['first', 'second'] } }, '1:0', 1);
  assert.equal(text, 'second');
  const config = duelConfig({
    texts: {
      score: {
        '1:0': 'original reaction',
      },
    },
  });
  let state = stateFor(config);
  state = reduce(state, { type: 'release', payload: { charge: 0.6 } }, makeContext([0.99])).state;
  assert.deepEqual(state.log, ['original reaction']);
});

test('tir validates its target config', () => {
  assert.ok(tirPlugin.validate);
  assert.deepEqual(tirPlugin.validate(soloConfig()), []);
  assert.ok((tirPlugin.validate({} as TirConfig) ?? []).length > 0);
  assert.ok((tirPlugin.validate(soloConfig({ target: { ...target, centerRadius: -1 } })) ?? []).length > 0);
  assert.ok((tirPlugin.validate(soloConfig({ opponentTarget: { ...target, x: Number.NaN } })) ?? []).length > 0);
  assert.ok((tirPlugin.validate(huntConfig({ hunt: { approachMs: 0 } })) ?? []).length > 0);
  assert.ok((tirPlugin.validate(soloConfig({ target: { ...target, mobileScale: 0 } })) ?? []).length > 0);
  assert.ok((tirPlugin.validate(huntConfig({ winScene: '' })) ?? []).length > 0);
});

test('tir reads mobile target scale from config, not client radius', () => {
  const config = duelConfig({
    target: { ...target, centerRadius: 0.05, mobileScale: 2 },
    targetScore: 1,
  });
  let state = stateFor(config);
  state = reduce(state, { type: 'release', payload: { charge: 0.6, aimX: 0.5 + 0.09, aimY: 0.4, targetX: 0.5, targetY: 0.4, mobile: true } }, makeContext([0.99])).state;
  assert.equal(state.playerScore, 1);
  state = stateFor(config);
  state = reduce(state, { type: 'release', payload: { charge: 0.6, aimX: 0.5 + 0.09, aimY: 0.4, targetX: 0.5, targetY: 0.4, mobile: false } }, makeContext([0.99])).state;
  assert.equal(state.playerScore, 0);
});

function huntConfig(overrides: Partial<TirConfig> = {}): TirConfig {
  return {
    mode: 'hunt',
    target: { ...target, lives: 3 },
    hunt: { approachMs: 7000, retreatMs: 900 },
    texts: { playerHit: 'hit', playerMiss: 'miss' },
    winScene: 'win',
    loseScene: 'lose',
    ...overrides,
  };
}

test('tir hunt loses one life per hit, runs away, and returns from the other side', () => {
  let state = stateFor(huntConfig());
  assert.equal(state.mode, 'hunt');
  assert.equal(state.hunt?.lives, 3);
  assert.equal(state.attemptsLeft, undefined);
  const firstSide = state.hunt?.side;
  assert.ok(firstSide === 'left' || firstSide === 'right');

  state = reduce(state, { type: 'release', payload: { charge: 0.6 } }, makeContext([0.1])).state;
  state = reduce(state, { type: 'shot-finished' }).state;
  assert.equal(state.phase, 'aim');
  assert.equal(state.hunt?.lives, 2);
  assert.equal(state.hunt?.phase, 'retreat');
  // During retreat, shooting is blocked.
  const blocked = reduce(state, { type: 'release', payload: { charge: 0.6 } });
  assert.equal(blocked.state.phase, 'aim');
  assert.equal(blocked.state.playerScore, state.playerScore);

  state = reduce(state, { type: 'hunt-respawn' }).state;
  assert.equal(state.hunt?.phase, 'approach');
  assert.equal(state.hunt?.sequence, 2);
  assert.notEqual(state.hunt?.side, firstSide);

  state = reduce(state, { type: 'release', payload: { charge: 0.6 } }).state;
  state = reduce(state, { type: 'shot-finished' }).state;
  assert.equal(state.hunt?.lives, 1);
  state = reduce(state, { type: 'hunt-respawn' }).state;
  state = reduce(state, { type: 'release', payload: { charge: 0.6 } }).state;
  state = reduce(state, { type: 'shot-finished' }).state;
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'player');
  assert.equal(state.hunt?.phase, 'dead');
  const result = reduce(state, { type: 'continue' });
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.effects, [{ type: 'goto', scene: 'win' }]);
});

test('tir hunt ignores target-reached after the arrow is released', () => {
  let state = stateFor(huntConfig());
  state = reduce(state, { type: 'release', payload: { charge: 0.6 } }, makeContext([0.1])).state;
  assert.equal(state.phase, 'flight');
  const reached = reduce(state, { type: 'target-reached' }).state;
  assert.equal(reached.phase, 'flight');
  assert.equal(reached.winner, null);
  assert.equal(reached.hunt?.lives, 3);
  state = reduce(reached, { type: 'shot-finished' }).state;
  assert.equal(state.phase, 'aim');
  assert.equal(state.hunt?.lives, 2);
  assert.equal(state.hunt?.phase, 'retreat');
});

test('tir hunt loses immediately if the target reaches the player', () => {
  let state = stateFor(huntConfig());
  state = reduce(state, { type: 'release', payload: { charge: 0.2 } }).state;
  state = reduce(state, { type: 'shot-finished' }).state;
  assert.equal(state.phase, 'aim');
  assert.equal(state.hunt?.lives, 3);
  state = reduce(state, { type: 'target-reached' }).state;
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'opponent');
  assert.equal(state.hunt?.phase, 'attack');
  const result = reduce(state, { type: 'continue' });
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.effects, [{ type: 'goto', scene: 'lose' }]);
});

test('tir accepts an aimed point and hits only the target central zone', () => {
  assert.equal(tirPointHit(0.5, 0.4, target), true);
  assert.equal(tirPointHit(0.5 + 0.08, 0.4, target), true);
  assert.equal(tirPointHit(0.5 + 0.09, 0.4, target), false);
  assert.equal(tirPointHit(0.5, 0.5, target, 0.5, 0.4, 2), true);
  assert.equal(tirPointHit(0.5, 0.5, target, 0.5, 0.4, 1), false);
  let state = stateFor(duelConfig({ targetScore: 1 }));
  state = reduce(state, { type: 'release', payload: { charge: 0.6, aimX: 0.5, aimY: 0.4, targetX: 0.5, targetY: 0.4 } }, makeContext([0.99])).state;
  state = reduce(state, { type: 'shot-finished' }).state;
  assert.equal(state.playerScore, 1);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'player');

  let miss = stateFor(duelConfig({ targetScore: 1 }));
  miss = reduce(miss, { type: 'release', payload: { charge: 0.6, aimX: 0.8, aimY: 0.4, targetX: 0.5, targetY: 0.4 } }, makeContext([0.99])).state;
  miss = reduce(miss, { type: 'shot-finished' }).state;
  assert.equal(miss.playerScore, 0);
  assert.equal(miss.phase, 'aim');
});
