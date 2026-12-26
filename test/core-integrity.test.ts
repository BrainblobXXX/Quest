import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyEffect,
  createPluginContext,
  createPluginRegistry,
  createSession,
  dispatch,
  migrateState,
} from '../lib/core';
import type { CoreStory } from '../lib/core';
import { parseDice } from '../lib/rng';

test('CORE-11: createPluginContext returns defensive copies', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'ctx-copy',
    title: 'Context Copy',
    start: 'a',
    initial: { counters: { hp: 5 }, items: { key: 1 }, flags: { f: true } },
    scenes: { a: { id: 'a', title: 'A', text: '' } },
  };
  const session = createSession(story, 1);
  const ctx = createPluginContext(session.state, () => 0);

  (ctx.items as Record<string, { count: number }>).key = { count: 9 };
  (ctx.items as Record<string, { count: number }>).key.count = 123;
  (ctx.flags as Record<string, unknown>).f = false;
  (ctx.initialCounters as Record<string, number>).hp = 999;

  assert.equal(session.state.player.items.key?.count, 1);
  assert.equal(session.state.flags.f, true);
  assert.equal(session.state.initialCounters?.hp, 5);
});

test('CORE-15: migrateState normalizes unknown activity status to cancelled', () => {
  const migrated = migrateState({
    version: 1,
    storyId: 'x',
    scene: 'a',
    player: { id: 'player', name: 'ИГРОК', counters: {}, items: {}, tags: [] },
    activity: { pluginId: 'x', state: {}, status: 'bogus' },
  });
  assert.equal(migrated.activity?.status, 'cancelled');
});

test('CORE-16: parseDice allows d1 and rejects 0dN / Nd0', () => {
  assert.deepEqual(parseDice('1d1'), { count: 1, faces: 1, bonus: 0 });
  assert.equal(parseDice('0d6'), null);
  assert.equal(parseDice('1d0'), null);
});

test('CORE-16: random_counter never exceeds max when rng() === 1', () => {
  const session = createSession({
    format: 'story/1',
    id: 'rand-cap',
    title: 'Random Cap',
    start: 'a',
    scenes: { a: { id: 'a', title: 'A', text: '' } },
  } as CoreStory, 1);
  const next = applyEffect(
    session.state,
    { type: 'random_counter', id: 'luck', min: 0, max: 9 },
    undefined,
    () => 1,
  );
  assert.equal(next.player.counters.luck, 9);
});

test('CORE-17: plugin reduce with non-array effects throws E_PLUGIN_RESULT', () => {
  const plugin = {
    manifest: { id: 'bad-result', version: '1.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 1 },
    createState: () => ({}),
    reduce: () => ({ state: {}, effects: 'nope', status: 'active' }) as never,
  };
  const story: CoreStory = {
    format: 'story/1',
    id: 'bad-result-story',
    title: 'Bad Result',
    start: 'a',
    scenes: { a: { id: 'a', title: 'A', text: '', activity: { type: 'bad-result' } } },
  };
  const registry = createPluginRegistry([plugin]);
  let session = createSession(story, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.throws(
    () => dispatch(session, { type: 'activity.event', event: { type: 'x' } }),
    (error: unknown) => (error as { code?: string }).code === 'E_PLUGIN_RESULT',
  );
});
