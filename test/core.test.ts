import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CoreStoryError,
  availableChoices,
  createSession,
  dispatch,
  enterScene,
  evaluateCondition,
  validateStory,
} from '../lib/core';
import type { CoreStory } from '../lib/core';

const story: CoreStory = {
  format: 'story/1',
  id: 'core-test',
  title: 'Core Test',
  start: 'start',
  initial: {
    playerName: 'Тест',
    counters: { courage: 2 },
    items: { key: 1 },
    flags: { met_guide: true },
    time: { day: 2 },
  },
  items: { coin: { title: 'Монета' } },
  scenes: {
    start: {
      id: 'start',
      title: 'Начало',
      text: 'Вы в комнате.',
      onEnter: [{ type: 'log', text: 'вход' }],
      choices: [
        {
          id: 'door',
          label: 'Открыть дверь',
          to: 'hall',
          if: { item: { id: 'key' } },
          effects: [
            { type: 'add_counter', id: 'courage', delta: 1 },
            { type: 'add_item', id: 'coin', count: 2 },
            { type: 'add_clue', id: 'door_open' },
          ],
        },
        { id: 'listen', label: 'Слушать', to: 'ending' },
      ],
    },
    hall: {
      id: 'hall',
      title: 'Зал',
      text: 'Вы в зале.',
      choices: [
        {
          id: 'finish',
          label: 'Завершить',
          to: 'ending',
          effects: [{ type: 'set_flag', id: 'finished', value: true }],
        },
      ],
    },
    ending: {
      id: 'ending',
      title: 'Конец',
      text: 'Конец.',
      ending: true,
    },
  },
};

test('story session starts, enters scene and applies onEnter', () => {
  const session = createSession(story, 42);
  assert.equal(session.seed, 42);
  assert.equal(session.state.scene, 'start');
  assert.deepEqual(session.state.visited, ['start']);
  assert.deepEqual(session.state.log, ['вход']);
  assert.equal(session.state.player.name, 'Тест');
});

test('enterScene can skip onEnter when dev mode replays a scene', () => {
  const rewardStory: CoreStory = {
    ...story,
    scenes: {
      ...story.scenes,
      reward: {
        id: 'reward',
        title: 'Награда',
        text: 'Тут выдают.',
        onEnter: [{ type: 'add_item', id: 'coin', count: 3 }],
      },
    },
  };
  const session = createSession(rewardStory, 1);
  const entered = enterScene(rewardStory, session.state, 'reward', Math.random);
  assert.equal(entered.player.items.coin?.count, 3);
  const replayed = enterScene(rewardStory, entered, 'reward', Math.random, { skipOnEnter: true });
  assert.equal(replayed.player.items.coin?.count, 3);
});

test('unseeded game session uses fresh randomness', () => {
  const session = createSession(story);
  assert.equal(session.seed, undefined);
  assert.equal(session.rng, Math.random);
});

test('conditions filter choices and inspect state', () => {
  const session = createSession(story);
  assert.deepEqual(availableChoices(story, session.state).map((choice) => choice.id), ['door', 'listen']);
  assert.equal(evaluateCondition(session.state, { item: { id: 'key' } }), true);
  assert.equal(evaluateCondition(session.state, { item: { id: 'key', min: 2 } }), false);
  assert.equal(evaluateCondition(session.state, { flag: { id: 'met_guide', equals: true } }), true);
  assert.equal(evaluateCondition(session.state, { time: { field: 'day', op: '>=', value: 2 } }), true);
});

test('choice applies effects and enters next scene', () => {
  const session = createSession(story);
  const next = dispatch(session, { type: 'choose', choiceId: 'door' });
  assert.equal(next.state.scene, 'hall');
  assert.equal(next.state.player.counters.courage, 3);
  assert.equal(next.state.player.items.coin?.count, 2);
  assert.ok(next.state.clues.includes('door_open'));
  assert.equal(next.state.visited.at(-1), 'hall');
  assert.equal(next.events.at(-1)?.type, 'chose');
});

test('ending completes the session', () => {
  const session = dispatch(createSession(story), { type: 'choose', choiceId: 'listen' });
  assert.equal(session.state.scene, 'ending');
  const ended = dispatch(session, { type: 'advance' });
  assert.equal(ended.state.status, 'won');
  assert.equal(ended.events.at(-1)?.type, 'ended');
});

test('restart restores initial state', () => {
  let session = dispatch(createSession(story, 7), { type: 'choose', choiceId: 'door' });
  session = dispatch(session, { type: 'restart' });
  assert.equal(session.state.scene, 'start');
  assert.equal(session.state.player.items.coin, undefined);
  assert.equal(session.state.player.counters.courage, 2);
  assert.equal(session.seed, 7);
});

test('invalid choice is rejected', () => {
  const session = createSession(story);
  assert.throws(
    () => dispatch(session, { type: 'choose', choiceId: 'missing' }),
    (error: unknown) => error instanceof CoreStoryError && error.code === 'E_CHOICE_UNAVAILABLE',
  );
});

test('story validation finds missing targets', () => {
  const broken: CoreStory = {
    ...story,
    scenes: {
      start: { id: 'start', title: '', text: '', next: 'missing' },
    },
  };
  assert.ok(validateStory(broken).some((error) => error.startsWith('E_TARGET_MISSING')));
  assert.deepEqual(validateStory(story), []);
});

test('session save and restore round-trip', async () => {
  const { createSave, restoreSession } = await import('../lib/core/save');
  let session = dispatch(createSession(story, 11), { type: 'choose', choiceId: 'door' });
  const save = createSave(session);
  const restored = restoreSession(story, save);
  assert.equal(restored.state.scene, 'hall');
  assert.equal(restored.state.player.counters.courage, 3);
  assert.equal(restored.seed, 11);
  session = dispatch(restored, { type: 'choose', choiceId: 'finish' });
  assert.equal(session.state.flags.finished, true);
});

test('package parses game.yaml + story.yaml', async () => {
  const { parsePackageYaml } = await import('../lib/core/package');
  const gameYaml = `
format: game/1
id: yaml-test
title: YAML Test
entry: start
theme: taphophobia
initial:
  counters: { hp: 5 }
  items: { lantern: 1 }
`;
  const storyYaml = `
format: story/1
scenes:
  start:
    id: start
    title: Начало
    text: Текст
    choices:
      - id: go
        label: Идти
        to: end
  end:
    id: end
    title: Конец
    text: Конец
    ending: true
`;
  const result = parsePackageYaml(gameYaml, storyYaml);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.package.story.id, 'yaml-test');
  assert.equal(result.package.story.start, 'start');
  assert.equal(result.package.story.theme, 'taphophobia');
  assert.equal(result.package.story.initial?.counters?.hp, 5);
});

test('package rejects broken targets', async () => {
  const { assemblePackage } = await import('../lib/core/package');
  const result = assemblePackage(
    { format: 'game/1', id: 'broken', title: 'Broken', entry: 'start' },
    { scenes: { start: { id: 'start', title: '', text: '', next: 'missing' } } },
  );
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes('E_TARGET_MISSING')));
});

test('check activity resolves through plugin host', async () => {
  const { createPluginRegistry } = await import('../lib/core');
  const { checkPlugin } = await import('../lib/mechanics');
  const activityStory: CoreStory = {
    format: 'story/1',
    id: 'activity-check',
    title: 'Check',
    start: 'start',
    initial: { counters: { skill: 2 } },
    scenes: {
      start: {
        id: 'start',
        title: 'Проверка',
        text: 'Нужно проверить навык.',
        activity: {
          type: 'check',
          config: { formula: '1d6', stat: 'skill', difficulty: 0, label: 'ТЕСТ', success: 'ok', failure: 'bad' },
        },
      },
      ok: { id: 'ok', title: 'Успех', text: 'Успех.', ending: true },
      bad: { id: 'bad', title: 'Провал', text: 'Провал.', ending: true },
    },
  };
  const registry = createPluginRegistry([checkPlugin]);
  let session = createSession(activityStory, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(session.state.activity?.pluginId, 'check');
  session = dispatch(session, { type: 'activity.event', event: { type: 'roll' } });
  assert.equal(session.state.activity, undefined);
  assert.equal(session.state.scene, 'ok');
  assert.ok(!session.state.log.some((line) => line.includes('ТЕСТ')));
  assert.equal(session.events.at(-1)?.type, 'activity.finished');
});

test('declarative minigame plugin can add an item and finish', async () => {
  const { createPluginRegistry } = await import('../lib/core');
  const { fishingPlugin } = await import('../lib/mechanics');
  const fishingStory: CoreStory = {
    format: 'story/1',
    id: 'fishing-test',
    title: 'Fishing',
    start: 'start',
    scenes: {
      start: {
        id: 'start',
        title: 'Рыбалка',
        text: 'Забросьте удочку.',
        activity: {
          type: 'fishing',
          config: { attempts: 1, chance: 1, item: 'fish', success: 'end' },
        },
      },
      end: { id: 'end', title: 'Улов', text: 'Готово.', ending: true },
    },
  };
  const registry = createPluginRegistry([fishingPlugin]);
  let session = createSession(fishingStory, 2, registry);
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  assert.equal(session.state.scene, 'end');
  assert.equal(session.state.player.items.fish?.count, 1);
  assert.equal(session.state.activity, undefined);
});

test('activity state survives save/restore', async () => {
  const { createPluginRegistry, createSave, restoreSession } = await import('../lib/core');
  const { checkPlugin } = await import('../lib/mechanics');
  const activityStory: CoreStory = {
    format: 'story/1',
    id: 'save-activity',
    title: 'Save Activity',
    start: 'start',
    scenes: {
      start: {
        id: 'start',
        title: 'Старт',
        text: '',
        activity: { type: 'check', config: { formula: '1d6', difficulty: 0, success: 'ok' } },
      },
      ok: { id: 'ok', title: 'Ок', text: '', ending: true },
    },
  };
  const registry = createPluginRegistry([checkPlugin]);
  let session = createSession(activityStory, 3, registry);
  session = dispatch(session, { type: 'activity.start' });
  const save = createSave(session);
  let restored = restoreSession(activityStory, save, registry);
  assert.equal(restored.state.activity?.pluginId, 'check');
  restored = dispatch(restored, { type: 'activity.event', event: { type: 'roll' } });
  assert.equal(restored.state.scene, 'ok');
});

test('duel plugin runs a complete combat round', async () => {
  const { createPluginRegistry } = await import('../lib/core');
  const { duelPlugin } = await import('../lib/mechanics');
  const duelStory: CoreStory = {
    format: 'story/1',
    id: 'duel-test',
    title: 'Duel',
    start: 'start',
    initial: { counters: { hp: 10, skill: 20 } },
    scenes: {
      start: {
        id: 'start',
        title: 'Дуэль',
        text: 'Противник перед вами.',
        activity: {
          type: 'duel',
          config: {
            enemyName: 'Тень',
            enemySkill: 0,
            enemyHealth: 1,
            enemyDamage: 2,
            playerDamage: 1,
            hpCounter: 'hp',
            skillCounter: 'skill',
            success: 'end',
          },
        },
      },
      end: { id: 'end', title: 'Победа', text: 'Победа.', ending: true },
    },
  };
  const registry = createPluginRegistry([duelPlugin]);
  let session = createSession(duelStory, 4, registry);
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'attack' } });
  assert.equal(session.state.scene, 'end');
  assert.equal(session.state.activity, undefined);
  assert.ok(!session.state.log.some((line) => line.includes('ПРОТИВНИК ПОБЕЖДЁН')));
});

test('map data validates and goto command travels between scenes', async () => {
  const { assemblePackage } = await import('../lib/core/package');
  const result = assemblePackage(
    { format: 'game/1', id: 'map-test', title: 'Map', entry: 'a' },
    {
      map: { locations: [{ id: 'b', label: 'B', x: 10, y: 20, scene: 'b' }] },
      scenes: {
        a: { id: 'a', title: 'A', text: '', ending: false, next: 'b' },
        b: { id: 'b', title: 'B', text: '', ending: true },
      },
    },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  let session = createSession(result.package.story, 1);
  session = dispatch(session, { type: 'goto', scene: 'b' });
  assert.equal(session.state.scene, 'b');
  assert.deepEqual(session.state.visited, ['a', 'b']);
});

test('runtime schema rejects a story without required scene fields', async () => {
  const { parsePackageYaml } = await import('../lib/core/package');
  const result = parsePackageYaml(
    'format: game/1\nid: schema-test\ntitle: Schema\nentry: start\n',
    'format: story/1\nscenes:\n  start:\n    id: start\n    title: Start\n',
  );
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes('story.yaml')));
});

test('plugin registry selects exact and latest versions', async () => {
  const { createPluginRegistry } = await import('../lib/core');
  const { checkPlugin } = await import('../lib/mechanics');
  const v1 = { ...checkPlugin, manifest: { ...checkPlugin.manifest, version: '1.0.0' } };
  const v2 = { ...checkPlugin, manifest: { ...checkPlugin.manifest, version: '2.0.0' } };
  const registry = createPluginRegistry([v1, v2]);
  assert.equal(registry.get('check')?.manifest.version, '2.0.0');
  assert.equal(registry.get('check', '1.0.0')?.manifest.version, '1.0.0');
  assert.deepEqual(registry.versions('check'), ['2.0.0', '1.0.0']);
  assert.throws(() => createPluginRegistry([v1, { ...v1 }]), /E_PLUGIN_DUPLICATE/);
});

test('async sandbox activity uses async driver and applies effects', async () => {
  const { AsyncActivityRuntime, createSession } = await import('../lib/core');
  const sandboxStory: CoreStory = {
    format: 'story/1',
    id: 'async-sandbox',
    title: 'Async',
    start: 'start',
    scenes: {
      start: {
        id: 'start',
        title: 'Старт',
        text: '',
        activity: {
          type: 'sandbox-counter',
          sandbox: { source: 'module.exports = {}', permissions: [] },
        },
      },
      end: { id: 'end', title: 'Конец', text: '', ending: true },
    },
  };
  const driver = {
    async init() { return { state: { count: 0 }, view: { title: 'COUNTER', body: [] } }; },
    async event(_type: string) {
      return {
        state: { count: 1 },
        effects: [{ type: 'add_counter' as const, id: 'ticks', delta: 1 }],
        status: 'active' as const,
      };
    },
    dispose() {},
  };
  let runtime = new AsyncActivityRuntime(sandboxStory, driver);
  let session = createSession(sandboxStory, 1);
  const started = await runtime.start(session.state);
  session = { ...session, state: started.state, events: [...session.events, ...started.events] };
  assert.equal(session.state.activity?.sandbox?.source, 'module.exports = {}');
  const ticked = await runtime.event(session.state, { type: 'tick' });
  assert.equal(ticked.state.player.counters.ticks, 1);
  assert.equal(ticked.state.activity?.status, 'active');
  runtime.dispose();
});

test('legacy state migrates to current version on restore', async () => {
  const { createSession, restoreSession, CORE_STATE_VERSION } = await import('../lib/core');
  const raw = createSession(story, 9).state;
  const legacy = {
    version: 1,
    storyId: raw.storyId,
    scene: raw.scene,
    player: raw.player,
    world: raw.world,
    flags: raw.flags,
    visited: raw.visited,
    status: raw.status,
    log: raw.log,
  };
  const restored = restoreSession(story, {
    format: 'core-save/1',
    version: 1,
    storyId: story.id,
    state: legacy,
    seed: 9,
  });
  assert.equal(restored.state.version, CORE_STATE_VERSION);
  assert.deepEqual(restored.state.clues, []);
  assert.ok(restored.state.time.turn >= 1);
});

test('plugin config schema rejects invalid check config', async () => {
  const { createPluginRegistry, createSession, dispatch } = await import('../lib/core');
  const { checkPlugin } = await import('../lib/mechanics');
  const badStory: CoreStory = {
    format: 'story/1',
    id: 'bad-check',
    title: 'Bad',
    start: 'start',
    scenes: {
      start: {
        id: 'start',
        title: 'Start',
        text: '',
        activity: { type: 'check', config: { formula: '1d6' } },
      },
    },
  };
  const session = createSession(badStory, 1, createPluginRegistry([checkPlugin]));
  assert.throws(
    () => dispatch(session, { type: 'activity.start' }),
    /E_PLUGIN_CONFIG|difficulty/,
  );
});


test('preActions start before main activity and advance queue', async () => {
  const { createPluginRegistry, createSession, dispatch } = await import('../lib/core');
  const pre = {
    manifest: { id: 'pre-test', version: '1.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 1 },
    createState: () => ({}),
    reduce: () => ({ state: {}, effects: [], status: 'completed' as const }),
  };
  const main = {
    manifest: { id: 'main-test', version: '1.0.0', apiVersion: '0.1', kind: 'mechanic' as const, stateVersion: 1 },
    createState: () => ({}),
    reduce: () => ({ state: {}, effects: [], status: 'completed' as const }),
  };
  const story = {
    format: 'story/1' as const,
    id: 'preaction-test',
    title: 'Preaction',
    start: 'start',
    scenes: {
      start: { id: 'start', title: 'Start', text: '', activity: { type: 'main-test', preActions: [{ type: 'pre-test' }] } },
    },
  };
  const registry = createPluginRegistry([pre, main]);
  let session = createSession(story, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(session.state.activity?.pluginId, 'pre-test');
  assert.equal(session.state.activityQueue?.[0]?.type, 'main-test');
  session = dispatch(session, { type: 'activity.event', event: { type: 'done' } });
  assert.equal(session.state.activity?.pluginId, 'main-test');
  assert.equal(session.state.activityQueue, undefined);
});
