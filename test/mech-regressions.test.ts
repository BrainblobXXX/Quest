import assert from 'node:assert/strict';
import test from 'node:test';
import { duelPlugin, tacticalPlugin } from '../lib/mechanics';
import { zombieCombatPlugin } from '../lib/books/zombie/plugins';
import { duelWinner } from '../lib/rybalkaCompetition';
import { createUnits, resolveTeam } from '../lib/mechanics/duel-team/rules';
import type { DuelTeamConfig, DuelTeamState } from '../lib/mechanics/duel-team/types';

test('MECH-1: duel draw keeps player hp unchanged', () => {
  const ctx = { rng: () => 0.5, counters: { skill: 0, hp: 10 } } as never;
  const config = {
    enemySkill: 0,
    enemyHealth: 5,
    enemyDamage: 1,
    playerDamage: 1,
    hpCounter: 'hp',
    skillCounter: 'skill',
  };
  const state = duelPlugin.createState!(config, ctx);
  const result = duelPlugin.reduce(state, { type: 'attack' }, ctx);
  assert.equal(result.state.playerHp, 10);
  assert.equal(result.state.round, 2);
  assert.equal(result.state.last, 'ПАРИРОВАНО.');
  assert.ok(!result.effects.some((effect) => effect.type === 'add_counter'));
});

test('MECH-3: tactical migrate fills corpses/walls/facing', () => {
  const migrated = tacticalPlugin.migrate!(
    { config: { width: 8, height: 6, movesPerTurn: 3 }, q: 2, r: 3, turn: 4, phase: 'move' } as never,
    '1',
  );
  assert.deepEqual(migrated.corpses, []);
  assert.deepEqual(migrated.walls, []);
  assert.equal(migrated.facing, 'right');
  assert.equal(migrated.q, 2);
  assert.equal(migrated.r, 3);
  assert.equal(migrated.turn, 4);
  assert.equal(migrated.movesPerTurn, 3);

  const enemy = tacticalPlugin.migrate!(
    { config: {}, enemy: { id: 'z', name: 'Z', q: 1, r: 1, hp: 2, maxHp: 2 } } as never,
    '1',
  );
  assert.equal(enemy.enemy?.facing, 'left');
});

test('MECH-4: duelWinner respects targetScore', () => {
  assert.equal(duelWinner(2, 2, 2), 'player');
  assert.equal(duelWinner(2, 2, 3), null);
  assert.equal(duelWinner(0, 4, 4), 'bot');
});

test('MECH-5: zombieCombat migrate preserves prebattle', () => {
  const prebattle = { phase: 'result', remaining: 3 };
  const withPrebattle = zombieCombatPlugin.migrate!({
    config: { enemy: { name: 'X', count: 1, attack: 1 }, win: '__end' },
    phase: 'prebattle',
    prebattle,
  } as never, '1');
  assert.equal(withPrebattle.phase, 'prebattle');
  assert.equal(withPrebattle.prebattle, prebattle);

  const withoutPrebattle = zombieCombatPlugin.migrate!({
    config: { enemy: { name: 'X', count: 1, attack: 1 }, win: '__end' },
    phase: 'prebattle',
  } as never, '1');
  assert.equal(withoutPrebattle.phase, 'loadout');
  assert.equal(withoutPrebattle.prebattle, undefined);
});

test('MECH-7: duel-team preserves baseDefenseLimit through a round', () => {
  const config: DuelTeamConfig = {
    mode: 'bot',
    autoTargets: true,
    player: [{ id: 'p', name: 'ИГРОК', baseDefenseLimit: 1 }],
    enemies: [{ id: 'e', name: 'ВРАГ' }],
  };
  const units = createUnits(config, {});
  const state: DuelTeamState = {
    round: 1,
    phase: 'battle',
    mode: 'bot',
    autoTargets: true,
    units,
    order: ['p', 'e'],
    targets: { p: 'e', e: 'p' },
    actions: {},
    protection: {},
    battle: null,
    winnerSide: null,
    background: '',
    introLog: [],
    successScene: undefined,
    failureScene: undefined,
  };
  const actions = {
    p: { attackZone: 'arms', defenseZones: ['torso'] },
    e: { attackZone: 'arms', defenseZones: ['torso', 'head'] },
  } as never;
  resolveTeam(state, actions, () => 0);
  assert.equal(state.units.p.baseDefenseLimit, 1);
  assert.equal(state.units.p.effects.defenseLimit, 0);
});
