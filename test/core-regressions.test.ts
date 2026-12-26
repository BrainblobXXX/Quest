import assert from 'node:assert/strict';
import test from 'node:test';
import { applyEffect, createSession, dispatch, MAX_STATE_LOG } from '../lib/core';
import type { CoreStory } from '../lib/core';

function story(id: string, scenes: CoreStory['scenes']): CoreStory {
  return { format: 'story/1', id, title: id, start: 'a', scenes };
}

test('applyEffect throws E_EFFECT_TYPE for unknown effect type', () => {
  const session = createSession(story('unknown-effect', {
    a: { id: 'a', title: 'A', text: '' },
  }), 1);
  assert.throws(
    () => applyEffect(session.state, { type: 'nope' } as never),
    (error: unknown) => (error as { code?: string }).code === 'E_EFFECT_TYPE',
  );
});

test('choose applies random effects with the provided rng', () => {
  const session = createSession(story('rng-choose', {
    a: {
      id: 'a',
      title: 'A',
      text: '',
      choices: [{
        id: 'go',
        label: 'go',
        to: 'b',
        effects: [{ type: 'random_counter', id: 'luck', min: 0, max: 9 }],
      }],
    },
    b: { id: 'b', title: 'B', text: '', ending: true },
  }), 1);

  const deterministic = { ...session, rng: () => 0.5 };
  const next = dispatch(deterministic, { type: 'choose', choiceId: 'go' });
  // random_counter: 0 + floor(0.5 * 10) = 5
  assert.equal(next.state.player.counters.luck, 5);
});

test('restart reproduces a fresh createSession(seed)', () => {
  const rngStory = story('rng-restart', {
    a: {
      id: 'a',
      title: 'A',
      text: '',
      onEnter: [{ type: 'random_counter', id: 'luck', min: 0, max: 9 }],
    },
  });
  const fresh = createSession(rngStory, 7);
  const viaRestart = dispatch(createSession(rngStory, 7), { type: 'restart' });
  assert.deepEqual(viaRestart.state, fresh.state);
});

test('goto in onEnter performs a full scene transition', () => {
  const gotoStory = story('goto-onenter', {
    a: { id: 'a', title: 'A', text: '', onEnter: [{ type: 'goto', scene: 'b' }] },
    b: { id: 'b', title: 'B', text: '', onEnter: [{ type: 'set_flag', id: 'arrived', value: true }] },
  });
  const session = createSession(gotoStory, 1);
  assert.equal(session.state.scene, 'b');
  assert.equal(session.state.flags.arrived, true);
  assert.deepEqual(session.state.visited, ['a', 'b']);
});

test('vital stat with only stats.initial starts alive', () => {
  const vitalStory = {
    format: 'story/1',
    id: 'vital-initial',
    title: 'Vital',
    start: 'a',
    stats: { stamina: { title: 'Выносливость', initial: 10, vital: true } },
    scenes: { a: { id: 'a', title: 'A', text: '' } },
  } as CoreStory;
  const session = createSession(vitalStory, 1);
  assert.equal(session.state.player.counters.stamina, 10);
  assert.equal(session.state.status, 'active');
  assert.equal(session.state.scene, 'a');
});

test('depleted non-stamina vital is not resurrected by medkit', () => {
  const vitalStory = {
    format: 'story/1',
    id: 'vital-hp',
    title: 'Vital HP',
    start: 'a',
    initial: { counters: { hp: 0, stamina: 10 }, items: { medkit: 1 } },
    stats: {
      hp: { title: 'Жизни', initial: 5, vital: true },
      stamina: { title: 'Выносливость', initial: 10, vital: true },
    },
    scenes: { a: { id: 'a', title: 'A', text: '' } },
  } as CoreStory;
  const session = createSession(vitalStory, 1);
  assert.equal(session.state.status, 'lost');
  assert.equal(session.state.player.counters.hp, 0);
  assert.equal(session.state.player.counters.stamina, 10);
  assert.equal(session.state.player.items.medkit?.count, 1);
});

test('state.log is capped and sceneLogStart stays consistent', () => {
  const base = createSession(story('log-cap', {
    a: { id: 'a', title: 'A', text: '' },
  }), 1);
  const effects = Array.from({ length: MAX_STATE_LOG + 50 }, () => ({ type: 'log' as const, text: 'x' }));
  const next = dispatch(base, { type: 'effects', effects });
  assert.equal(next.state.log.length, MAX_STATE_LOG);
  assert.ok((next.state.sceneLogStart ?? 0) >= 0);
  assert.ok((next.state.sceneLogStart ?? 0) <= next.state.log.length);
});
