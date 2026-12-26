import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AsyncActivityRuntime,
  createPluginRegistry,
  createSession,
  dispatch,
} from '../lib/core';
import type { CoreStory } from '../lib/core';

test('activityQueue is cleared when activity finishes with goto', () => {
  const pre1 = {
    manifest: { id: 'pre1', version: '1.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 1 },
    createState: () => ({}),
    reduce: () => ({ state: {}, effects: [{ type: 'goto' as const, scene: 'end' }], status: 'active' as const }),
  };
  const pre2 = {
    manifest: { id: 'pre2', version: '1.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 1 },
    createState: () => ({}),
    reduce: () => ({ state: {}, effects: [], status: 'completed' as const }),
  };
  const main = {
    manifest: { id: 'main', version: '1.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 1 },
    createState: () => ({}),
    reduce: () => ({ state: {}, effects: [], status: 'active' as const }),
  };
  const story: CoreStory = {
    format: 'story/1',
    id: 'queue-goto',
    title: 'Queue Goto',
    start: 'a',
    scenes: {
      a: { id: 'a', title: 'A', text: '', activity: { type: 'main', preActions: [{ type: 'pre1' }, { type: 'pre2' }] } },
      end: { id: 'end', title: 'End', text: '', ending: true },
    },
  };
  const registry = createPluginRegistry([pre1, pre2, main]);
  let session = createSession(story, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(session.state.activity?.pluginId, 'pre1');
  assert.equal(session.state.activityQueue?.map((item) => item.type).join(','), 'pre2,main');
  session = dispatch(session, { type: 'activity.event', event: { type: 'done' } });
  assert.equal(session.state.scene, 'end');
  assert.equal(session.state.activity, undefined);
  assert.equal(session.state.activityQueue, undefined);
});

test('optional preAction with missing plugin is skipped', () => {
  const main = {
    manifest: { id: 'main', version: '1.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 1 },
    createState: () => ({ ok: true }),
    reduce: () => ({ state: { ok: true }, effects: [], status: 'active' as const }),
  };
  const story: CoreStory = {
    format: 'story/1',
    id: 'optional-pre',
    title: 'Optional Pre',
    start: 'a',
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        activity: { type: 'main', preActions: [{ type: 'missing-pre', optional: true }] },
      },
    },
  };
  const registry = createPluginRegistry([main]);
  let session = createSession(story, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(session.state.activity?.pluginId, 'main');
  assert.equal(session.state.activityQueue, undefined);
});

test('roll command applies counter to the configured actor', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'roll-actor',
    title: 'Roll Actor',
    start: 'roll',
    scenes: {
      roll: {
        id: 'roll',
        title: 'Roll',
        text: '',
        roll: {
          formula: '1d6',
          counter: { id: 'xp', actor: 'ally' },
          outcomes: [{ min: 1, max: 6, to: 'done' }],
        },
      },
      done: { id: 'done', title: 'Done', text: '', ending: true },
    },
  };
  let session = createSession(story, 1);
  session = {
    ...session,
    state: {
      ...session.state,
      party: [{ id: 'ally', name: 'Союзник', counters: {}, items: {}, tags: [] }],
    },
  };
  session = dispatch(session, { type: 'roll' });
  assert.equal(session.state.scene, 'done');
  assert.ok(Number.isInteger(session.state.party[0].counters.xp));
  assert.ok((session.state.party[0].counters.xp ?? 0) >= 1);
  assert.equal(session.state.player.counters.xp, undefined);
});

test('async activity applies effects with the provided rng', async () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'async-rng',
    title: 'Async RNG',
    start: 'a',
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        activity: { type: 'async-test', sandbox: { source: 'module.exports = {}', permissions: [] } },
      },
    },
  };
  const driver = {
    init: async () => ({ state: {}, view: undefined }),
    event: async () => ({
      state: {},
      effects: [{ type: 'random_counter' as const, id: 'luck', min: 0, max: 9 }],
      status: 'completed' as const,
    }),
    dispose: () => {},
  };
  const runtime = new AsyncActivityRuntime(story, driver);
  const started = await runtime.start(createSession(story, 1).state);
  const done = await runtime.event(started.state, { type: 'x' }, () => 0.5);
  assert.equal(done.state.player.counters.luck, 5);
});
