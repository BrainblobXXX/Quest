import assert from 'node:assert/strict';
import test from 'node:test';
import { duelArenaPlugin, duelTeamPlugin } from '../lib/core';
import { COMMENTARY, pickCommentator } from '../lib/core/plugins/duel-arena/commentator';
import { createUnits, shuffled } from '../lib/core/plugins/duel-team/rules';
import type { DuelTeamState } from '../lib/core/plugins/duel-team/types';

const ctx = { rng: () => 0, flags: {}, counters: {}, initialCounters: {}, items: {}, encounters: {}, now: () => 0, getAssetUrl: (p: string) => p } as never;

test('MECH-2: pickCommentator is deterministic with rng and has no cross-call state', () => {
  const first = pickCommentator('head', () => 0);
  const again = pickCommentator('head', () => 0);
  assert.equal(first, again);
  assert.equal(first, COMMENTARY.head[0]);

  const last = pickCommentator('head', () => 0.999999);
  assert.equal(last, COMMENTARY.head[COMMENTARY.head.length - 1]);
});

test('MECH-6: duel-team draw completes instead of producing empty order', () => {
  const config = { mode: 'bot' as const, autoTargets: true, player: [{ id: 'p', name: 'ИГРОК' }], enemies: [{ id: 'e', name: 'ВРАГ' }] };
  const units = createUnits(config, {});
  const state: DuelTeamState = {
    round: 1,
    phase: 'battle',
    mode: 'bot',
    autoTargets: true,
    units,
    order: ['p', 'e'],
    targets: {},
    actions: {},
    protection: {},
    battle: { round: 1, events: [], winnerSide: null, draw: true, startUnits: units },
    winnerSide: null,
    background: '',
    introLog: [],
    successScene: undefined,
    failureScene: undefined,
  };
  const result = duelTeamPlugin.reduce(state, { type: 'battle-done' }, ctx);
  assert.equal(result.state.phase, 'finished');
  assert.equal(result.status, 'completed');
  assert.equal((result.outcome as { draw: boolean }).draw, true);
});

test('MECH-8: duel-arena rematch preserves original config', () => {
  const config = {
    mode: 'bot' as const,
    opponentName: 'БОТ',
    opponentMaxHp: 5,
    opponentBaseDefenseLimit: 1,
  };
  const state = duelArenaPlugin.createState!(config, ctx);
  const rematch = duelArenaPlugin.reduce(state, { type: 'rematch' }, ctx);
  assert.equal(rematch.state.mode, 'bot');
  assert.equal(rematch.state.duel.guest.maxHp, 5);
  assert.equal(rematch.state.duel.guest.baseDefenseLimit, 1);
});

test('MECH-9: shuffled preserves all elements', () => {
  const items = ['a', 'b', 'c', 'd'];
  const result = shuffled(items, () => 0.5);
  assert.deepEqual([...result].sort(), [...items].sort());
});

test('MECH-10: duel-team validates character against the roster', () => {
  const config = { mode: 'bot' as const, player: [{ id: 'p', name: 'ИГРОК', characterFlag: 'heroine' }], enemies: [] };
  const invalid = createUnits(config, { heroine: 'not-a-character' });
  assert.equal(invalid.p.character, 'alt_girl');

  const valid = createUnits(config, { heroine: 'bimbo' });
  assert.equal(valid.p.character, 'bimbo');
});
