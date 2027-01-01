import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { LoadedCoreGame } from '../lib/games-core';
import { parsePackageYaml } from '../lib/registry/package';
import { BOOKS } from '../lib/books/registry';
import type { BookSingleMode } from '../lib/books/types';
import { buildSteelRatArenaCore, steelRatArenaPlugin, steelRatBookAdapter, type SteelRatArenaConfig } from '../lib/books/steelRat';
import {  createSession,  dispatch,  type PluginContext } from '../lib/core';
import { createGenericRegistry } from '../lib/mechanics';
import {
  STEEL_RAT_ARENA_BACKGROUND,
  STEEL_RAT_ARENA_SHOP,
  STEEL_RAT_ARENA_TOTAL_WAVES,
  STEEL_RAT_ARENA_WAVES,
  steelRatArenaMaxHp,
  steelRatArenaWave,
  steelRatArenaWaveLoot,
} from '../lib/books/steelRat/arena/data';

function findMode(modes: readonly BookSingleMode[], id: string): BookSingleMode | undefined {
  for (const mode of modes) {
    if (mode.id === id) return mode;
    if (mode.kind === 'menu') {
      const nested = findMode(mode.items, id);
      if (nested) return nested;
    }
  }
  return undefined;
}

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

function makeContext(rng: () => number = () => 0.05): PluginContext {
  return {
    rng,
    now: () => 1,
    counters: {},
    initialCounters: {},
    items: {},
    flags: {},
    encounters: {},
    getAssetUrl: (asset) => asset,
  };
}

function arenaConfig() {
  const game = steelRatBookAdapter.prepareGame(core(), 'arena', false).game;
  const scene = game.story.scenes.arena;
  assert.ok(scene.activity);
  return { game, config: scene.activity.config as SteelRatArenaConfig };
}

function startWave(state: ReturnType<NonNullable<typeof steelRatArenaPlugin.createState>>, ctx: PluginContext) {
  return steelRatArenaPlugin.reduce(state, { type: 'start' }, ctx).state;
}

function battleEvent(state: ReturnType<typeof startWave>, ctx: PluginContext, type: string, payload?: unknown) {
  return steelRatArenaPlugin.reduce(state, { type: 'battle', payload: { type, payload } }, ctx).state;
}

function winCurrentWave(state: ReturnType<typeof startWave>, ctx: PluginContext) {
  let current = state;
  current = {
    ...current,
    battle: current.battle
      ? {
          ...current.battle,
          participants: current.battle.participants.map((participant) => (
            participant.side === 'enemies' ? { ...participant, hp: 1 } : participant
          )),
        }
      : current.battle,
  };
  for (let step = 0; step < 30 && current.phase === 'battle'; step += 1) {
    const battle = current.battle;
    if (!battle) break;
    if (battle.pause === 'roll') current = battleEvent(current, ctx, 'roll:done');
    else if (battle.pause === 'attack') current = battleEvent(current, ctx, 'impact');
    else if (battle.pause === 'action') current = battleEvent(current, ctx, 'continue');
    else if (battle.pause === 'item') current = battleEvent(current, ctx, 'item:done');
    else if (battle.pause === 'bleed') current = battleEvent(current, ctx, 'bleed:done');
    else if (battle.finish) current = battleEvent(current, ctx, 'finish');
    else {
      const enemy = current.battle?.participants.find((participant) => participant.side === 'enemies' && participant.hp > 0);
      const acting = current.battle?.participants.find((participant) => participant.id === current.battle?.order[current.battle.turnIndex]);
      if (acting?.side === 'party' && enemy) current = battleEvent(current, ctx, `ability|knife_stab|${enemy.id}`);
      else if (acting?.side === 'enemies') current = battleEvent(current, ctx, 'continue');
      else break;
    }
  }
  return current;
}

test('Steel Rat has an arena mode separate from quick fights', () => {
  const arena = findMode(BOOKS['steel-rat'].singleModes, 'arena');
  assert.ok(arena);
  assert.equal(arena.kind, 'arcade');
  assert.equal('select' in arena, false);
  assert.equal(arena.storyId, 'steel-rat-arena');
  assert.equal(arena.startScene, 'arena');
  assert.ok(BOOKS['steel-rat'].singleModes.find((mode) => mode.id === 'arcade' && mode.kind === 'menu'));
});

test('arena adapter builds an isolated synthetic story', () => {
  const original = core();
  const arena = buildSteelRatArenaCore(original);
  assert.equal(arena.story.id, 'steel-rat-arena');
  assert.equal(arena.story.start, 'arena');
  assert.deepEqual(Object.keys(arena.story.scenes), ['arena']);
  assert.equal(arena.story.scenes.arena.activity?.type, 'steel-rat-arena');
  assert.ok(arena.story.scenes.arena.activity?.config);
  assert.equal(original.story.id, 'steel-rat');
  assert.ok(original.story.scenes['12']);
});

test('arena has ten waves, three bosses, and a shop with all promised offer types', () => {
  assert.equal(STEEL_RAT_ARENA_WAVES.length, STEEL_RAT_ARENA_TOTAL_WAVES);
  assert.deepEqual(
    STEEL_RAT_ARENA_WAVES.filter((wave) => wave.boss).map((wave) => wave.wave),
    [5, 8, 10],
  );
  assert.deepEqual(STEEL_RAT_ARENA_WAVES.filter((wave) => wave.boss).map((wave) => wave.enemies[0]), [
    'arena-brute',
    'harry',
    'giant',
  ]);
  assert.equal(steelRatArenaWave(10).enemies[0], 'giant');
  assert.deepEqual(new Set(STEEL_RAT_ARENA_SHOP.map((offer) => offer.kind)), new Set(['item', 'weapon', 'armor', 'upgrade', 'heal']));
  assert.ok(STEEL_RAT_ARENA_SHOP.some((offer) => offer.id === 'sword'));
  assert.ok(STEEL_RAT_ARENA_SHOP.some((offer) => offer.id === 'armor'));
  assert.ok(STEEL_RAT_ARENA_SHOP.some((offer) => offer.id === 'hp'));
  assert.ok(STEEL_RAT_ARENA_SHOP.some((offer) => offer.id === 'heal'));
  assert.ok(steelRatArenaWaveLoot(10, true) > steelRatArenaWaveLoot(1, false));
  assert.equal(steelRatArenaMaxHp({ armor: false, hpBonus: 0 }), 4);
  assert.equal(steelRatArenaMaxHp({ armor: true, hpBonus: 0 }), 7);
  assert.equal(steelRatArenaMaxHp({ armor: true, hpBonus: 3 }), 10);
});

test('arena plugin starts wave 1, transitions to shop on victory, and allows purchases', () => {
  const { config } = arenaConfig();
  const ctx = makeContext();
  assert.ok(steelRatArenaPlugin.createState);
  let state = steelRatArenaPlugin.createState(config, ctx);
  assert.equal(state.phase, 'intro');
  assert.equal(state.money, 20);
  assert.equal(state.hp, 4);
  assert.equal(steelRatArenaPlugin.view?.(state).presentation, 'steel-rat-arena');

  state = startWave(state, ctx);
  assert.equal(state.phase, 'battle');
  assert.equal(state.waveNumber, 1);
  const party = state.battle?.participants.find((participant) => participant.side === 'party');
  const enemy = state.battle?.participants.find((participant) => participant.side === 'enemies');
  assert.equal(party?.hp, 4);
  assert.equal(enemy?.characterId, 'betsy');
  assert.equal(enemy?.hp, 4);
  assert.ok(party?.abilities.includes('knife_stab'));

  state = winCurrentWave(state, ctx);
  assert.equal(state.phase, 'shop');
  assert.equal(state.waveNumber, 1);
  assert.equal(state.money, 40);
  assert.equal(state.lastLoot, 20);
  assert.equal(state.hp, 4);

  state = steelRatArenaPlugin.reduce(state, { type: 'buy', payload: { id: 'hp' } }, ctx).state;
  assert.equal(state.money, 5);
  assert.equal(state.hpBonus, 1);
  assert.equal(state.hp, 5);

  state = { ...state, money: 100 };
  state = steelRatArenaPlugin.reduce(state, { type: 'buy', payload: { id: 'armor' } }, ctx).state;
  assert.equal(state.armor, true);
  assert.equal(steelRatArenaPlugin.reduce(state, { type: 'buy', payload: { id: 'armor' } }, ctx).state.armor, true);
  state = { ...state, money: 100 };
  assert.equal(steelRatArenaPlugin.reduce(state, { type: 'buy', payload: { id: 'sword' } }, ctx).state.weapons.includes('sword'), true);
  state = steelRatArenaPlugin.reduce(state, { type: 'buy', payload: { id: 'medkit' } }, ctx).state;
  assert.equal(state.inventory.medkit, 2);
  state = steelRatArenaPlugin.reduce(state, { type: 'next-wave' }, ctx).state;
  assert.equal(state.battle?.itemCharges?.medkit, 2);
});

test('arena next wave uses purchased armor and carries hp', () => {
  const { config } = arenaConfig();
  const ctx = makeContext();
  let state = steelRatArenaPlugin.createState!(config, ctx);
  state = startWave(state, ctx);
  state = winCurrentWave(state, ctx);
  state = { ...state, money: 200, hp: 2 };
  state = steelRatArenaPlugin.reduce(state, { type: 'buy', payload: { id: 'hp' } }, ctx).state;
  state = steelRatArenaPlugin.reduce(state, { type: 'buy', payload: { id: 'armor' } }, ctx).state;
  assert.equal(state.hp, 6);
  assert.equal(steelRatArenaMaxHp(state), 8);
  state = steelRatArenaPlugin.reduce(state, { type: 'next-wave' }, ctx).state;
  assert.equal(state.phase, 'battle');
  assert.equal(state.waveNumber, 2);
  const party = state.battle?.participants.find((participant) => participant.side === 'party');
  assert.equal(party?.characterId, 'player_armour');
  assert.equal(party?.hp, 6);
  assert.equal(party?.maxHp, 8);
  assert.equal(state.battle?.participants.find((participant) => participant.side === 'enemies')?.characterId, 'sly');
});

test('arena defeat ends the run and restart resets it', () => {
  const { config } = arenaConfig();
  const ctx = makeContext();
  let state = steelRatArenaPlugin.createState!(config, ctx);
  state = startWave(state, ctx);
  assert.ok(state.battle);
  const losing = {
    ...state,
    battle: { ...state.battle, finish: { result: 'lose' as const, scene: '__arena_lose' } },
  };
  const defeated = battleEvent(losing, ctx, 'finish');
  assert.equal(defeated.phase, 'defeat');
  const restarted = steelRatArenaPlugin.reduce(defeated, { type: 'restart' }, ctx).state;
  assert.equal(restarted.phase, 'intro');
  assert.equal(restarted.money, 20);
  assert.equal(restarted.hp, 4);
  assert.deepEqual(restarted.weapons, ['knife']);
  assert.equal(restarted.inventory.medkit, 1);
});

test('arena starts through the plugin host and exposes the arena presentation', () => {
  const game = steelRatBookAdapter.prepareGame(core(), 'arena', false).game;
  let session = createSession(game.story, 1, createGenericRegistry(game.runtimePlugins));
  session = dispatch(session, { type: 'activity.start' });
  const before = session.state.activity;
  assert.ok(before);
  assert.equal(before.pluginId, 'steel-rat-arena');
  assert.equal((before.state as { phase: string }).phase, 'intro');
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  const after = session.state.activity;
  assert.ok(after);
  assert.equal((after.state as { phase: string }).phase, 'battle');
  assert.equal(steelRatArenaPlugin.view?.(after.state as never)?.presentation, 'steel-rat-arena');
});

test('arena final boss wave ends the run in victory', () => {
  const { config } = arenaConfig();
  const ctx = makeContext();
  let state = steelRatArenaPlugin.createState!(config, ctx);
  state = startWave(state, ctx);
  state = { ...state, phase: 'shop', waveNumber: 9, battle: undefined, battleConfig: undefined };
  state = steelRatArenaPlugin.reduce(state, { type: 'next-wave' }, ctx).state;
  assert.equal(state.phase, 'battle');
  assert.equal(state.waveNumber, 10);
  const enemy = state.battle?.participants.find((participant) => participant.side === 'enemies');
  assert.equal(enemy?.characterId, 'giant');
  assert.equal(enemy?.hp, 20);
  state = winCurrentWave(state, ctx);
  assert.equal(state.phase, 'victory');
  assert.equal(state.waveNumber, 10);
});

test('steel-rat arena validates its nested brawl config', () => {
  const { config } = arenaConfig();
  assert.ok(steelRatArenaPlugin.validate);
  assert.deepEqual(steelRatArenaPlugin.validate(config), []);
  const invalid = { ...config, brawl: { ...config.brawl, characters: {} } };
  assert.ok(steelRatArenaPlugin.validate(invalid).some((message) => message.startsWith('brawl.wave1.')));
});


test('arena battles always use the arena backdrop', () => {
  const { config } = arenaConfig();
  const ctx = makeContext();
  const state = steelRatArenaPlugin.createState?.(config, ctx);
  assert.ok(state);
  const started = startWave(state, ctx);
  assert.equal(started.battle?.config.background, STEEL_RAT_ARENA_BACKGROUND);
});
