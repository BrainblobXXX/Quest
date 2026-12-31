import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPluginRegistry,
  createSession,
  dispatch,
  type CoreStory,
} from '../lib/core';
import { duelCompetitionPlugin, type DuelCompetitionState } from '../lib/books/rybalka/plugins';

const registry = createPluginRegistry([duelCompetitionPlugin]);
const story = {
  format: 'story/1',
  id: 'test-duel-competition',
  title: 'Test competition',
  start: 'competition',
  scenes: {
    competition: {
      id: 'competition',
      title: 'Competition',
      text: '',
      activity: {
        type: 'duel-competition',
        autoStart: true,
        config: { contest: 'rybalka', targetScore: 3 },
      },
    },
  },
} as CoreStory;

function startCompetition(seed = 1, startRound = true) {
  let session = createSession(story, seed, registry);
  session = dispatch(session, { type: 'activity.start' });
  if (startRound) session = dispatch(session, { type: 'activity.event', event: { type: 'start-round' } });
  return session;
}

function stateOf(session: ReturnType<typeof createSession>): DuelCompetitionState {
  return session.state.activity?.state as DuelCompetitionState;
}

const pvpStory = {
  ...story,
  id: 'test-duel-competition-pvp',
  scenes: {
    competition: {
      ...story.scenes.competition,
      activity: {
        ...story.scenes.competition.activity,
        config: { contest: 'rybalka', mode: 'pvp', targetScore: 3 },
      },
    },
  },
} as CoreStory;

function startPvp(seed = 1, startRound = true) {
  let session = createSession(pvpStory, seed, registry);
  session = dispatch(session, { type: 'activity.start' });
  if (startRound) session = dispatch(session, { type: 'activity.event', event: { type: 'start-round' } });
  return session;
}

function advanceBot(session: ReturnType<typeof createSession>) {
  let current = session;
  for (let i = 0; i < 5; i += 1) {
    if (stateOf(current).contestState.guestStage === 'done') break;
    current = dispatch(current, { type: 'activity.event', event: { type: 'guest-advance' } });
  }
  return current;
}

test('duel-competition: start creates two-sided round and bot plan', () => {
  let session = startCompetition();
  const state = stateOf(session);
  assert.equal(state.contest, 'rybalka');
  assert.equal(state.phase, 'round');
  assert.equal(state.contestState.hostStage, 'bite');
  assert.equal(state.contestState.guestStage, 'casting');
  assert.ok(state.contestState.guestPlan);
  assert.ok(state.contestState.guestTiming);
  assert.equal(state.host.score, 0);
  assert.equal(state.guest.score, 0);
});

test('duel-competition: host and bot finish independently, score syncs at the end', () => {
  let session = startCompetition();
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10 } } });
  let state = stateOf(session);
  assert.equal(state.contestState.hostStage, 'catch');
  assert.equal(state.phase, 'round');

  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10 } } });
  state = stateOf(session);
  assert.equal(state.contestState.hostStage, 'waiting');
  assert.ok(state.host.outcome?.caught);
  assert.equal(state.phase, 'round');
  assert.equal(state.host.score, 0);

  session = advanceBot(session);
  state = stateOf(session);
  assert.equal(state.contestState.guestStage, 'done');
  assert.ok(state.guest.outcome);
  assert.ok(state.phase === 'round-end' || state.phase === 'finished');
  assert.equal(state.host.score, state.guest.outcome.caught ? 0 : 1);
  assert.equal(state.contestState.fatigue, 1);
});

test('duel-competition: beer is only available before a round and affects state', () => {
  let session = startCompetition(1, false);
  session = dispatch(session, { type: 'activity.event', event: { type: 'drink-beer' } });
  let state = stateOf(session);
  assert.equal(state.contestState.fatigue, 0);
  assert.equal(state.contestState.intoxication, 1);

  session = dispatch(session, { type: 'activity.event', event: { type: 'start-round' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'drink-beer' } });
  state = stateOf(session);
  assert.equal(state.contestState.intoxication, 1);
});

test('duel-competition: pvp starts only the side that casts first', () => {
  const session = startPvp();
  const state = stateOf(session);
  assert.equal(state.mode, 'pvp');
  assert.equal(state.phase, 'round');
  assert.equal(state.contestState.hostStage, 'bite');
  assert.equal(state.contestState.guestStage, 'idle');
  assert.equal(state.contestState.guestPlan, undefined);
  assert.equal(state.contestState.guestTiming, undefined);
});

test('duel-competition: both pvp players cast independently before acting', () => {
  let session = startPvp();
  session = dispatch(session, { type: 'activity.event', event: { type: 'start-round', payload: { side: 'guest' } } });
  const state = stateOf(session);
  assert.equal(state.contestState.guestStage, 'bite');
  assert.equal(state.contestState.hostStage, 'bite');
  assert.equal(state.contestState.guestPlan, undefined);
});

test('duel-competition: both pvp players act independently and gain fatigue', () => {
  let session = startPvp();
  session = dispatch(session, { type: 'activity.event', event: { type: 'start-round', payload: { side: 'guest' } } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10, side: 'host' } } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10, side: 'guest' } } });
  let state = stateOf(session);
  assert.equal(state.contestState.hostStage, 'catch');
  assert.equal(state.contestState.guestStage, 'catch');

  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10, side: 'host' } } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10, side: 'guest' } } });
  state = stateOf(session);
  assert.equal(state.phase, 'round-end');
  assert.ok(state.host.outcome?.caught);
  assert.ok(state.guest.outcome?.caught);
  assert.equal(state.contestState.fatigue, 1);
  assert.equal(state.contestState.guestFatigue, 1);
});

test('duel-competition: pvp beer affects only the drinking side', () => {
  let session = startPvp(1, false);
  session = dispatch(session, { type: 'activity.event', event: { type: 'drink-beer', payload: { side: 'guest' } } });
  let state = stateOf(session);
  assert.equal(state.contestState.intoxication, 0);
  assert.equal(state.contestState.guestIntoxication, 1);

  session = dispatch(session, { type: 'activity.event', event: { type: 'drink-beer', payload: { side: 'host' } } });
  state = stateOf(session);
  assert.equal(state.contestState.intoxication, 1);
  assert.equal(state.contestState.guestIntoxication, 1);
});

test('duel-competition: next round advances only after a completed non-winning round', () => {
  let session = startCompetition();
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10 } } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance', payload: { position: 10 } } });
  session = advanceBot(session);
  let state = stateOf(session);
  if (state.phase !== 'round-end') {
    // A seeded bot may reach 3 points in the first round only in artificial tests;
    // in that case restart is the valid transition.
    assert.equal(state.phase, 'finished');
    session = dispatch(session, { type: 'activity.event', event: { type: 'restart' } });
    state = stateOf(session);
    assert.equal(state.round, 1);
    return;
  }
  session = dispatch(session, { type: 'activity.event', event: { type: 'next-round' } });
  state = stateOf(session);
  assert.equal(state.phase, 'ready');
  assert.equal(state.round, 2);
  assert.equal(state.contestState.hostStage, 'ready');
  assert.equal(state.contestState.guestStage, 'idle');
});
