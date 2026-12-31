import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPluginRegistry,
  createSave,
  createSession,
  dispatch,
  restoreSession,
} from '../lib/core';
import type { CoreStory } from '../lib/core';

function storyWithActivity(type: string, config?: Record<string, unknown>): CoreStory {
  return {
    format: 'story/1',
    id: 'save-migration-test',
    title: 'Save Migration Test',
    start: 'start',
    scenes: {
      start: {
        id: 'start',
        title: 'Старт',
        text: '',
        activity: { type, ...(config ? { config } : {}) },
      },
      ok: { id: 'ok', title: 'Ок', text: '', ending: true },
    },
  };
}

test('save/restore preserves activity logStart, stateVersion and sandbox', async () => {
  const { checkPlugin } = await import('../lib/mechanics');
  const story = storyWithActivity('check', { formula: '1d6', difficulty: 0, success: 'ok' });
  const registry = createPluginRegistry([checkPlugin]);
  let session = createSession(story, 3, registry);
  session = dispatch(session, { type: 'activity.start' });

  const logStart = session.state.activity?.logStart;
  const stateVersion = session.state.activity?.stateVersion;
  const sandbox = { source: 'module.exports = {}', permissions: [] as string[] };
  session = {
    ...session,
    state: { ...session.state, activity: { ...session.state.activity!, sandbox } },
  };

  const restored = restoreSession(story, createSave(session), registry);
  assert.equal(restored.state.activity?.logStart, logStart);
  assert.equal(restored.state.activity?.stateVersion, stateVersion);
  assert.deepEqual(restored.state.activity?.sandbox, sandbox);
});

test('restore rejects a save with a newer version', async () => {
  const { CORE_SAVE_VERSION } = await import('../lib/core');
  const story = storyWithActivity('check', { formula: '1d6', difficulty: 0, success: 'ok' });
  const session = createSession(story, 1);
  assert.throws(
    () => restoreSession(story, {
      format: 'core-save/1',
      version: CORE_SAVE_VERSION + 1,
      storyId: story.id,
      state: session.state,
      seed: 1,
    }),
    (error: unknown) => (error as { code?: string }).code === 'E_SAVE_VERSION_FUTURE',
  );
});

test('restore drops an active activity when its plugin is missing', async () => {
  const { checkPlugin } = await import('../lib/mechanics');
  const story = storyWithActivity('check', { formula: '1d6', difficulty: 0, success: 'ok' });
  const withPlugin = createPluginRegistry([checkPlugin]);
  let session = createSession(story, 3, withPlugin);
  session = dispatch(session, { type: 'activity.start' });
  const save = createSave(session);

  const empty = createPluginRegistry([]);
  const restored = restoreSession(story, save, empty);
  assert.equal(restored.state.activity, undefined);
  assert.equal(restored.state.activityQueue, undefined);
});

test('restore passes stateVersion (not pluginVersion) to plugin migrate', async () => {
  const seen: string[] = [];
  const plugin = {
    manifest: { id: 'migr-test', version: '2.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 2 },
    createState: () => ({ v: 1 }),
    reduce: () => ({ state: { v: 1 }, effects: [], status: 'active' as const }),
    migrate: (state: unknown, fromVersion: string) => {
      seen.push(fromVersion);
      return { v: 2 };
    },
  };
  const registry = createPluginRegistry([plugin]);
  const story = storyWithActivity('migr-test');
  const state = {
    version: 2,
    storyId: story.id,
    scene: 'start',
    player: { id: 'player', name: 'ИГРОК', counters: {}, items: {}, tags: [] },
    party: [],
    world: {},
    flags: {},
    clues: [],
    quests: {},
    time: { day: 1, turn: 1 },
    visited: [],
    status: 'active',
    log: [],
    pluginState: {},
    activity: {
      id: 'a',
      pluginId: 'migr-test',
      config: {},
      state: { v: 1 },
      status: 'active',
      pluginVersion: '1.0.0',
      stateVersion: 1,
    },
  };
  const restored = restoreSession(story, {
    format: 'core-save/1',
    version: 2,
    storyId: story.id,
    state,
    seed: 1,
  }, registry);

  assert.deepEqual(seen, ['1']);
  assert.equal(restored.state.activity?.pluginVersion, '2.0.0');
  assert.equal(restored.state.activity?.stateVersion, 2);
  assert.deepEqual(restored.state.activity?.state, { v: 2 });
});

test('sendActivityEvent falls back to the latest plugin version', async () => {
  const { checkPlugin } = await import('../lib/mechanics');
  const story = storyWithActivity('check', { formula: '1d6', difficulty: 0, success: 'ok' });
  const registry = createPluginRegistry([checkPlugin]);
  let session = createSession(story, 3, registry);
  session = dispatch(session, { type: 'activity.start' });
  const save = createSave(session);

  // Восстанавливаем, но «старим» версию плагина в сохранении: в реестре есть
  // только текущая версия, значит dispatch должен упасть на неё, а не словить
  // E_PLUGIN_MISSING.
  const staleSave = { ...save, state: { ...(save.state as any), activity: { ...(save.state as any).activity, pluginVersion: '0.0.0' } } };
  const restored = restoreSession(story, staleSave, registry);
  assert.equal(restored.state.activity?.pluginId, 'check');
  const after = dispatch(restored, { type: 'activity.event', event: { type: 'roll' } });
  assert.equal(after.state.scene, 'ok');
});
