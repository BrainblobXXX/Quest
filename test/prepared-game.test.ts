import assert from 'node:assert/strict';
import test from 'node:test';
import type { CoreStory } from '../lib/core';
import type { LoadedCoreGame } from '../lib/games-core';
import { buildStandaloneCore } from '../lib/books/standalone';
import { validatePreparedGame } from '../lib/books/prepared';
import { taphophobiaPlugin } from '../lib/books/taphophobia/plugins';
import { parsePackageYaml } from '../lib/registry/package';
import { buildSteelRatTirCore } from '../lib/books/steelRat';
import { zombieBookAdapter } from '../lib/books/zombie';
import { readFileSync } from 'node:fs';

function story(sceneActivity?: CoreStory['scenes'][string]['activity']): CoreStory {
  return {
    format: 'story/1',
    id: 'prepared-test',
    title: 'Prepared',
    start: 'a',
    scenes: {
      a: { id: 'a', title: 'A', text: '', ...(sceneActivity ? { activity: sceneActivity } : {}) },
    },
  };
}

function game(storyValue: CoreStory): LoadedCoreGame {
  return { id: 'prepared-test', title: 'Prepared', story: storyValue, assetBase: '/assets/', assetVersion: '1' };
}

test('buildStandaloneCore isolates story and merges runtime plugins', () => {
  const source = game({
    ...story(),
    stats: { hp: { initial: 5, max: 5 } },
    initial: { counters: { hp: 5 }, items: { sword: 1 } },
  });
  const built = buildStandaloneCore(source, {
    id: 'prepared-standalone',
    title: 'Standalone',
    start: 'a',
    scenes: { a: { id: 'a', title: 'A', text: '' } },
    runtimePlugins: [],
  });
  assert.equal(built.story.id, 'prepared-standalone');
  assert.equal(built.story.map, undefined);
  assert.deepEqual(built.story.stats, {});
  assert.deepEqual(built.story.initial, { counters: {} });
  assert.equal(source.story.id, 'prepared-test');
});

test('validatePreparedGame accepts a valid prepared story and rejects an unknown activity', () => {
  assert.deepEqual(validatePreparedGame({ game: game(story()), saveProgress: true }), []);
  const invalid = story({ type: 'no-such-plugin', autoStart: true, config: {} });
  const errors = validatePreparedGame({ game: game(invalid), saveProgress: true });
  assert.ok(errors.some((error) => error.includes('E_ACTIVITY_PLUGIN_MISSING')), errors.join('; '));
});


test('prepared synthetic Steel Rat tir story passes full plugin validation', () => {
  const parsed = parsePackageYaml(
    readFileSync('games/steel-rat/game.yaml', 'utf8'),
    readFileSync('games/steel-rat/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  if (!parsed.ok) return;
  const core = game(parsed.package.story);
  const prepared = { game: buildSteelRatTirCore(core, 'tir-green-belly'), saveProgress: false };
  assert.deepEqual(validatePreparedGame(prepared), []);
});


test('validatePreparedGame uses the game runtime plugin catalog, not global book plugins', () => {
  const preparedStory = story({ type: 'taphophobia', autoStart: true, config: { mode: 'coffin', success: 'hub' } });
  const withoutRuntime = validatePreparedGame({ game: game(preparedStory), saveProgress: true });
  assert.ok(withoutRuntime.some((error) => error.includes('E_ACTIVITY_PLUGIN_MISSING')), withoutRuntime.join('; '));

  const withRuntime = validatePreparedGame({
    game: { ...game(preparedStory), runtimePlugins: [taphophobiaPlugin] },
    saveProgress: true,
  });
  assert.deepEqual(withRuntime, []);
});


test('prepared zombie arcade story is isolated from story-level bleeding rules', () => {
  const parsed = parsePackageYaml(
    readFileSync('games/zombie-blood/game.yaml', 'utf8'),
    readFileSync('games/zombie-blood/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  if (!parsed.ok) return;
  const source = game(parsed.package.story);
  const prepared = zombieBookAdapter.prepareGame(source, 'arcade', false);
  assert.equal(prepared.game.story.id, 'zombie-arcade');
  assert.equal(prepared.game.story.bleeding, undefined);
  assert.deepEqual(validatePreparedGame(prepared), []);
});
