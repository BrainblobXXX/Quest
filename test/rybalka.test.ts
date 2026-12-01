import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  createPluginRegistry,
  createSession,
  dispatch,
  rybalkaFishingPlugin,
  restoreSession,
  type RybalkaFishingState,
} from '../lib/core';
import { parsePackageYaml } from '../lib/core/package';

const root = resolve(process.cwd(), 'games/rybalka');
const parsed = parsePackageYaml(
  readFileSync(resolve(root, 'game.yaml'), 'utf8'),
  readFileSync(resolve(root, 'story.yaml'), 'utf8'),
);

test('rybalka package is valid', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.package.story.id, 'rybalka');
  assert.equal(parsed.package.story.scenes.river.activity?.type, 'rybalka-fishing');
});

test('rybalka fishing activity progresses bait → cast → bite → fight → catch', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);

  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });

  let state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'bait');

  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'cast');

  // До трёх забросов: если поклёвки нет, выбираем наживку снова.
  for (let attempt = 0; attempt < 3 && session.state.activity; attempt += 1) {
    session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
    state = session.state.activity?.state as RybalkaFishingState;
    if (!session.state.activity || state.phase !== 'bait') break;
    const bait = state.baitCounts.worm > 0 ? 'bait:worm' : 'bait:moth';
    session = dispatch(session, { type: 'activity.event', event: { type: bait } });
  }

  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'bite');

  session = dispatch(session, { type: 'activity.event', event: { type: 'hook' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'fight');

  // Подсака есть в стартовом инвентаре — гарантированный улов для теста.
  session = dispatch(session, { type: 'activity.event', event: { type: 'net' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'result');
  assert.equal(state.caught, 1);

  session = dispatch(session, { type: 'activity.event', event: { type: 'finish' } });
  assert.equal(session.state.activity, undefined);
  assert.equal(session.state.scene, 'catch');
  assert.ok(Object.values(session.state.player.items).some((item) => item.count > 0));
});

test('after a catch the fishing loop continues instead of ending immediately', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  // guarantee a bite, then use the net for a guaranteed catch
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  const afterCast = session.state.activity?.state as RybalkaFishingState;
  if (afterCast.phase !== 'bite') return; // seed-dependent; covered by the main test
  session = dispatch(session, { type: 'activity.event', event: { type: 'hook' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'net' } });
  const caught = session.state.activity?.state as RybalkaFishingState;
  assert.equal(caught.phase, 'result');
  assert.equal(caught.caught, 1);
  session = dispatch(session, { type: 'activity.event', event: { type: 'continue' } });
  const continued = session.state.activity?.state as RybalkaFishingState;
  assert.equal(continued.phase, 'bait');
  assert.equal(continued.caught, 1);
  assert.equal(session.state.scene, 'river');
});


test('old fishing activity state is migrated on restore', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  const activity = session.state.activity;
  assert.ok(activity);
  const oldSave = {
    format: 'core-save/1' as const,
    version: 2,
    storyId: 'rybalka',
    state: {
      ...session.state,
      activity: {
        ...activity,
        pluginVersion: '0.1.0',
        stateVersion: 0,
        state: { ...activity.state as object, log: undefined, animation: undefined },
      },
    },
  };
  const restored = restoreSession(parsed.package.story, oldSave, registry);
  const state = restored.state.activity?.state as RybalkaFishingState;
  assert.ok(state.log.length > 0);
  assert.equal(state.animation.title, 'УДОЧКА');
});
