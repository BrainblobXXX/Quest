import assert from 'node:assert/strict';
import test from 'node:test';
import { duelTeamPlugin } from '../lib/mechanics';
import { duelCompetitionPlugin } from '../lib/books/rybalka/plugins';
import { createUnits } from '../lib/mechanics/duel-team/rules';
import type { DuelTeamState } from '../lib/mechanics/duel-team/types';

const ctx = { rng: () => 0, counters: {}, initialCounters: {}, items: {}, flags: {}, encounters: {}, now: () => 0, getAssetUrl: (p: string) => p } as never;

test('NET-1: duel-competition trusts adapter actor, not payload side', () => {
  const config = { contest: 'rybalka' as const, mode: 'pvp' as const };
  const state = duelCompetitionPlugin.createState!(config, ctx);
  // Гость пытается выдать себя за хоста (payload.side='host'), но адаптер
  // проставляет actor='guest' — действие должно примениться к гостю.
  const result = duelCompetitionPlugin.reduce(
    state,
    { type: 'drink-beer', actor: 'guest', payload: { side: 'host' } },
    ctx,
  );
  assert.equal(result.state.contestState.guestIntoxication, 1);
  assert.equal(result.state.contestState.intoxication, 0);
});

test('NET-7: duel-team ignores targets outside targets phase', () => {
  const units = createUnits(
    { mode: 'bot', autoTargets: true, player: [{ id: 'p', name: 'ИГРОК' }], enemies: [{ id: 'e', name: 'ВРАГ' }] },
    {},
  );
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
    battle: null,
    winnerSide: null,
    background: '',
    introLog: [],
    successScene: undefined,
    failureScene: undefined,
  };
  const result = duelTeamPlugin.reduce(state, { type: 'targets', payload: { p: 'e' } }, ctx);
  assert.equal(result.state.phase, 'battle');
});

test('NET-8: duel-competition restart is host-only', () => {
  const config = { contest: 'rybalka' as const, mode: 'pvp' as const, targetScore: 5 };
  const state = duelCompetitionPlugin.createState!(config, ctx);
  const guestRestart = duelCompetitionPlugin.reduce(state, { type: 'restart', actor: 'guest' }, ctx);
  assert.equal(guestRestart.state, state);

  const hostRestart = duelCompetitionPlugin.reduce(state, { type: 'restart', actor: 'host' }, ctx);
  assert.notEqual(hostRestart.state, state);
});
