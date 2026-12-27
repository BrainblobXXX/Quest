import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { LoadedCoreGame } from '../lib/games-core';
import { createBuiltinRegistry, createSession, dispatch } from '../lib/core';
import { parsePackageYaml } from '../lib/core/package';
import { BOOKS } from '../lib/books/registry';
import {
  STEEL_RAT_ARCADE_ROSTER,
  buildSteelRatArcadeCore,
  steelRatBookAdapter,
} from '../lib/books/steelRat';

const root = path.join(process.cwd(), 'games', 'steel-rat');
const parsed = parsePackageYaml(
  fs.readFileSync(path.join(root, 'game.yaml'), 'utf8'),
  fs.readFileSync(path.join(root, 'story.yaml'), 'utf8'),
);

function core(): LoadedCoreGame {
  if (!parsed.ok) throw new Error('steel-rat did not parse');
  return {
    id: 'steel-rat',
    title: parsed.package.manifest.title,
    story: parsed.package.story,
    assetBase: '/api/games/steel-rat/',
    assetVersion: '1',
  };
}

test('Steel Rat has a single-player arcade mode with a brawl selector', () => {
  const mode = BOOKS['steel-rat'].singleModes.find((item) => item.id === 'arcade');
  assert.ok(mode);
  assert.equal(mode.kind, 'arcade');
  assert.ok('select' in mode && mode.select);
  if (!mode || !('select' in mode) || !mode.select) return;
  assert.equal(mode.select.title, 'ВЫБЕРИ БОЙ');
  assert.equal(mode.select.roster.length, STEEL_RAT_ARCADE_ROSTER.length);
  const story = core().story;
  const brawlScenes = Object.values(story.scenes)
    .filter((scene) => scene.activity?.type === 'brawl')
    .map((scene) => scene.id)
    .sort();
  const rosterScenes = mode.select.roster.map((item) => item.value).sort();
  assert.deepEqual(rosterScenes, brawlScenes);
});

test('arcade core starts at the selected brawl and isolates its endings', () => {
  const original = core();
  const selected = original.story.scenes.brawl_tavern;
  assert.ok(selected.activity);
  const arcade = buildSteelRatArcadeCore(original, 'brawl_tavern');
  assert.equal(arcade.story.id, 'steel-rat-arcade');
  assert.equal(arcade.story.start, 'brawl_tavern');
  assert.deepEqual(Object.keys(arcade.story.scenes).sort(), ['arcade_lose', 'arcade_win', 'brawl_tavern']);
  assert.equal(arcade.story.scenes.brawl_tavern.activity?.type, 'brawl');
  const config = arcade.story.scenes.brawl_tavern.activity?.config as
    | { winScene?: string; loseScene?: string }
    | undefined;
  assert.equal(config?.winScene, 'arcade_win');
  assert.equal(config?.loseScene, 'arcade_lose');
  assert.equal(arcade.story.scenes.arcade_win.ending, 'won');
  assert.equal(arcade.story.scenes.arcade_lose.ending, 'lost');
  assert.equal(arcade.story.map, undefined);
  assert.deepEqual(arcade.story.initial?.items, {
    smoke_grenade: 1,
    sleep_grenade: 1,
    medkit: 1,
  });

  // Исходный сюжет и его боевые сцены не должны мутироваться.
  assert.equal(original.story.start, core().story.start);
  const originalConfig = original.story.scenes.brawl_tavern.activity?.config as
    | { winScene?: string; loseScene?: string }
    | undefined;
  assert.equal(originalConfig?.winScene, '170');
  assert.equal(originalConfig?.loseScene, 'brawl_loss');
  assert.notEqual(original.story, arcade.story);
});

test('arcade selection falls back to the first brawl', () => {
  const arcade = buildSteelRatArcadeCore(core(), 'missing-scene');
  assert.equal(arcade.story.start, 'brawl_thug');
  assert.ok(arcade.story.scenes.brawl_thug.activity);
});

test('arcade tavern fight can be won with the seeded sleep grenade', () => {
  const arcade = buildSteelRatArcadeCore(core(), 'brawl_tavern');
  const registry = createBuiltinRegistry();
  let session = createSession(arcade.story, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(session.state.activity?.pluginId, 'brawl');
  assert.equal(session.state.player.items.sleep_grenade?.count, 1);
  session = dispatch(session, { type: 'activity.event', event: { type: 'item:sleep' } });
  assert.equal(session.state.scene, 'arcade_win');
  assert.equal(session.state.player.items.sleep_grenade?.count ?? 0, 0);
});

test('Steel Rat adapter disables saves only for arcade', () => {
  const source = core();
  const story = steelRatBookAdapter.prepareGame(source, 'story', false);
  assert.equal(story.game, source);
  assert.equal(story.saveProgress, true);
  const arcade = steelRatBookAdapter.prepareGame(source, 'arcade', false, 'brawl_betsy');
  assert.equal(arcade.saveProgress, false);
  assert.equal(arcade.game.story.start, 'brawl_betsy');
  assert.equal(arcade.game.story.id, 'steel-rat-arcade');
});
