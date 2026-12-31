import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {  createSession,  dispatch } from '../lib/core';
import { createGenericRegistry } from '../lib/mechanics';
import { parsePackageYaml } from '../lib/registry/package';
import type { TirConfig } from '../lib/mechanics/tir/model';
import type { LoadedCoreGame } from '../lib/games-core';
import { buildSteelRatTirCore, steelRatBookAdapter } from '../lib/books/steelRat';

const root = path.join(process.cwd(), 'games', 'steel-rat');

function makeCore(): LoadedCoreGame {
  if (!parsed.ok) throw new Error('steel-rat did not parse');
  return {
    id: 'steel-rat',
    title: parsed.package.manifest.title,
    story: parsed.package.story,
    assetBase: '/api/games/steel-rat/',
    assetVersion: '1',
  };
}
const parsed = parsePackageYaml(
  fs.readFileSync(path.join(root, 'game.yaml'), 'utf8'),
  fs.readFileSync(path.join(root, 'story.yaml'), 'utf8'),
);

test('Robbins contest is routed from chapter 131 to the tir activity', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const entry = story.scenes['131'];
  assert.equal(entry.roll, undefined);
  assert.equal(entry.next, 'tir_robin');
  const scene = story.scenes.tir_robin;
  assert.ok(scene.activity);
  assert.equal(scene.activity?.type, 'tir');
  const config = scene.activity?.config as TirConfig;
  assert.equal(config.mode, 'duel');
  assert.equal(config.targetScore, 3);
  assert.equal(config.opponent?.hitChance, 0.5);
  assert.equal(config.winScene, '311');
  assert.equal(config.loseScene, '44');
  assert.match(JSON.stringify(config.texts?.score), /Прекрасный выстрел/);
  assert.match(JSON.stringify(config.texts?.score), /Классный выстрел/);
  assert.match(JSON.stringify(config.texts?.score), /Ты попал, а Роббин Гут промахнулся/);
});

test('Green Belly uses hunt tir with three lives and a death ending', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const scene = story.scenes.tir_green_belly;
  assert.ok(scene.activity);
  assert.equal(scene.activity?.type, 'tir');
  const config = scene.activity?.config as TirConfig;
  assert.equal(config.mode, 'hunt');
  assert.equal(config.target.lives, 3);
  assert.equal(config.attempts, undefined);
  assert.deepEqual(Object.keys(config.target.animations ?? {}).sort(), ['attack', 'die', 'hurt', 'idle', 'runaway']);
  assert.ok(config.hunt);
  assert.equal(config.winScene, '88');
  assert.equal(config.loseScene, 'green_belly_death');
  assert.equal(story.scenes.green_belly_death.ending, 'lost');
  for (const animation of ['idle', 'attack', 'hurt', 'runaway', 'die']) {
    for (let frame = 1; frame <= 5; frame += 1) {
      const file = `assets/enemies/green-belly/${animation}_${frame}.webp`;
      assert.equal(fs.existsSync(path.join(root, file)), true, file);
    }
  }
  for (const id of ['13', '195', '172', '230']) {
    assert.equal(story.scenes[id].next, 'tir_green_belly', id);
  }
});

test('old dice-based archery contest scenes are removed', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const id of ['5', '9', '27', '40', '84', '133', '163', '166', '184', '254', '257', '284', '286', '289', '342', '343']) {
    assert.equal(parsed.package.story.scenes[id], undefined, id);
  }
  assert.ok(parsed.package.story.scenes['311']);
  assert.ok(parsed.package.story.scenes['44']);
});

test('tir activity starts through the plugin host in the story', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  let session = createSession(story, 1, createGenericRegistry());
  session = dispatch(session, { type: 'goto', scene: 'tir_robin' });
  session = dispatch(session, { type: 'activity.start' });
  const activity = session.state.activity;
  assert.ok(activity);
  assert.equal(activity.pluginId, 'tir');
  assert.equal((activity.state as { phase: string }).phase, 'aim');
  session = dispatch(session, { type: 'activity.event', event: { type: 'release', payload: { charge: 0.6 } } });
  const after = session.state.activity;
  assert.ok(after);
  assert.equal((after.state as { phase: string }).phase, 'flight');
  assert.ok((after.state as { log: string[] }).log.length > 0);
});

test('standalone tir modes have isolated stories and their own endings', () => {
  const original = makeCore();
  const robin = buildSteelRatTirCore(original, 'tir-robin');
  assert.equal(robin.story.id, 'steel-rat-tir-robin');
  assert.equal(robin.story.start, 'tir_robin');
  assert.equal(robin.story.scenes.tir_robin.activity?.type, 'tir');
  assert.ok(robin.story.scenes.tir_arcade_win.ending);
  assert.ok(robin.story.scenes.tir_arcade_lose.ending);
  assert.equal((robin.story.scenes.tir_robin.activity?.config as TirConfig).winScene, 'tir_arcade_win');

  const green = buildSteelRatTirCore(original, 'tir-green-belly');
  assert.equal(green.story.id, 'steel-rat-tir-green-belly');
  assert.equal(green.story.start, 'tir_green_belly');
  assert.equal(green.story.scenes.tir_green_belly.activity?.type, 'tir');
  assert.equal((green.story.scenes.tir_green_belly.activity?.config as TirConfig).loseScene, 'tir_arcade_lose');

  const prepared = steelRatBookAdapter.prepareGame(original, 'tir-robin', false);
  assert.equal(prepared.saveProgress, false);
  assert.equal(prepared.game.story.id, 'steel-rat-tir-robin');
});
