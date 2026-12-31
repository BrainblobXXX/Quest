import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { LoadedCoreGame } from '../lib/games-core';
import type { BookSingleMode } from '../lib/books/types';
import {  createSession,  dispatch } from '../lib/core';
import { createGenericRegistry } from '../lib/mechanics';
import { parsePackageYaml } from '../lib/registry/package';
import { BOOKS } from '../lib/books/registry';
import {
  STEEL_RAT_ARCADE_ROSTER,
  buildSteelRatArcadeCore,
  steelRatBookAdapter,
} from '../lib/books/steelRat';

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

test('Steel Rat has a single-player arcade mode with a brawl selector', () => {
  const mode = findMode(BOOKS['steel-rat'].singleModes, 'quick');
  assert.ok(mode);
  assert.equal(mode.kind, 'arcade');
  assert.ok('select' in mode && mode.select);
  if (!mode || !('select' in mode) || !mode.select) return;
  assert.equal(mode.select.title, 'ВЫБЕРИ БОЙ');
  assert.equal(mode.select.roster.length, STEEL_RAT_ARCADE_ROSTER.length);
  assert.equal(
    mode.select.roster.find((item) => item.value === 'brawl_thug')?.portrait,
    'enemies/arbutnot/passive_1.webp',
  );
  assert.equal(
    mode.select.roster.find((item) => item.value === 'brawl_giant')?.portrait,
    'enemies/giant/passive_1.webp',
  );
  const story = core().story;
  const brawlScenes = Object.values(story.scenes)
    .filter((scene) => scene.activity?.type === 'brawl')
    .map((scene) => scene.id)
    .sort();
  const rosterScenes = mode.select.roster.map((item) => item.value).sort();
  assert.deepEqual(rosterScenes, brawlScenes);
});

test('Steel Rat arcade menu groups arena battles and the tir submenu', () => {
  const arcade = BOOKS['steel-rat'].singleModes.find((mode) => mode.id === 'arcade');
  assert.ok(arcade);
  assert.equal(arcade.kind, 'menu');
  if (arcade.kind !== 'menu') return;
  assert.deepEqual(arcade.items.map((mode) => mode.label), ['БОИ НА АРЕНЕ', 'ТИР']);
  const arena = arcade.items.find((mode) => mode.id === 'arena-menu');
  assert.ok(arena && arena.kind === 'menu');
  if (!arena || arena.kind !== 'menu') return;
  assert.deepEqual(arena.items.map((mode) => mode.id), ['arena', 'quick']);
  const tir = arcade.items.find((mode) => mode.id === 'tir-menu');
  assert.ok(tir && tir.kind === 'menu');
  if (!tir || tir.kind !== 'menu') return;
  assert.deepEqual(tir.items.map((mode) => mode.label), ['СОСТЯЗАНИЕ С РОББИНОМ ГУТОМ', 'ОХОТА НА ЗЕЛЁНОГО ПУПКА']);
  assert.deepEqual(tir.items.map((mode) => mode.id), ['tir-robin', 'tir-green-belly']);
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
    | {
      winScene?: string;
      loseScene?: string;
      allowItems?: boolean;
      availableItems?: string[];
      outcomes?: Record<string, { result?: string; message?: string }>;
    }
    | undefined;
  assert.equal(config?.winScene, 'arcade_win');
  assert.equal(config?.loseScene, 'arcade_lose');
  assert.equal(config?.allowItems, true);
  assert.equal(config?.outcomes?.smoke?.result, 'stun');
  assert.equal(config?.outcomes?.sleep?.result, 'stun');
  assert.doesNotMatch(`${config?.outcomes?.smoke?.message ?? ''} ${config?.outcomes?.sleep?.message ?? ''}`, /выбивает|рук|скован/i);
  assert.equal(arcade.story.scenes.arcade_win.ending, 'won');
  assert.equal(arcade.story.scenes.arcade_lose.ending, 'lost');
  assert.equal(arcade.story.map, undefined);
  assert.deepEqual(arcade.story.initial?.items, {
    smoke_grenade: 1,
    sleep_grenade: 1,
    medkit: 1,
    sword: 1,
    morning_star: 1,
    knife: 1,
    staff: 1,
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
  const config = arcade.story.scenes.brawl_thug.activity?.config as
    | { allowItems?: boolean; availableItems?: string[] }
    | undefined;
  assert.equal(config?.allowItems, true);
  assert.ok(config?.availableItems?.includes('medkit'));
});

test('arcade tavern sleep grenade is consumed and stuns one enemy', () => {
  const arcade = buildSteelRatArcadeCore(core(), 'brawl_tavern');
  const registry = createGenericRegistry();
  let session = createSession(arcade.story, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(session.state.activity?.pluginId, 'brawl');
  assert.equal(session.state.player.items.sleep_grenade?.count, 1);
  // Если первыми ходили противники, проигрываем их анимации и auto-continue.
  for (let guard = 0; guard < 80; guard += 1) {
    const activity = session.state.activity?.state as { pause?: string; finish?: unknown } | undefined;
    if (activity?.finish) break;
    if (activity?.pause === 'roll') {
      session = dispatch(session, { type: 'activity.event', event: { type: 'roll:done' } });
      continue;
    }
    if (activity?.pause === 'attack') {
      session = dispatch(session, { type: 'activity.event', event: { type: 'impact' } });
      continue;
    }
    if (activity?.pause === 'action') {
      session = dispatch(session, { type: 'activity.event', event: { type: 'continue' } });
      continue;
    }
    break;
  }
  const activity = session.state.activity?.state as {
    order?: string[];
    turnIndex?: number;
    participants?: Array<{ id: string; side: string; hp: number; statuses?: { stun?: boolean } }>;
  };
  const currentId = activity.order?.[activity.turnIndex ?? 0];
  assert.ok(currentId?.startsWith('party:'), 'ожидался ход игрока');
  const target = activity.participants?.find((participant) => participant.side === 'enemies' && participant.hp > 0);
  assert.ok(target);
  session = dispatch(session, { type: 'activity.event', event: { type: `item|sleep|${target.id}` } });
  assert.equal(session.state.scene, 'brawl_tavern');
  assert.equal(session.state.activity?.status, 'active');
  assert.equal(session.state.player.items.sleep_grenade?.count ?? 0, 0);
  const after = session.state.activity?.state as (typeof activity & {
    pause?: string;
    finish?: unknown;
  }) | undefined;
  assert.equal(after?.participants?.find((participant) => participant.id === target.id)?.statuses?.stun, true);
  assert.equal(after?.finish, undefined);
  assert.equal(after?.pause, 'item');
  const view = registry.get('brawl')?.view?.(session.state.activity?.state);
  const node = view?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    assert.equal(node.layout.stage?.team?.party?.[0]?.actionState, 'grenade');
    assert.ok(view?.body.some((item) => item.type === 'auto' && item.action === 'item:done'));
  }
  session = dispatch(session, { type: 'activity.event', event: { type: 'item:done' } });
  assert.equal((session.state.activity?.state as { pause?: string } | undefined)?.pause, undefined);
});

test('arcade player armor and weapon moves are derived from inventory', () => {
  const registry = createGenericRegistry();
  const start = (sceneId: string) => {
    const arcade = buildSteelRatArcadeCore(core(), sceneId);
    return dispatch(createSession(arcade.story, 1, registry), { type: 'activity.start' });
  };
  const tavern = start('brawl_tavern');
  const tavernState = tavern.state.activity?.state as {
    participants?: Array<{ side: string; characterId: string; hp: number; abilities: string[] }>;
  };
  const baseHero = tavernState.participants?.find((participant) => participant.side === 'party');
  assert.equal(baseHero?.characterId, 'player');
  assert.equal(baseHero?.hp, 4);
  assert.ok(baseHero?.abilities.includes('punch'));
  assert.ok(baseHero?.abilities.includes('sword_slash'));
  assert.ok(baseHero?.abilities.includes('mace_smash'));
  assert.ok(baseHero?.abilities.includes('knife_stab'));
  assert.ok(baseHero?.abilities.includes('staff_strike'));

  const guard = start('brawl_guard');
  const guardState = guard.state.activity?.state as typeof tavernState;
  const armoredHero = guardState.participants?.find((participant) => participant.side === 'party');
  assert.equal(armoredHero?.characterId, 'player_armour');
  assert.equal(armoredHero?.hp, 7);
  assert.ok(armoredHero?.abilities.includes('sword_slash'));
});

test('arcade can start the Harry brawl', () => {
  const arcade = buildSteelRatArcadeCore(core(), 'brawl_harry');
  assert.equal(arcade.story.start, 'brawl_harry');
  const config = arcade.story.scenes.brawl_harry.activity?.config as
    | { enemies?: string[]; winScene?: string; loseScene?: string; allowItems?: boolean }
    | undefined;
  assert.deepEqual(config?.enemies, ['harry']);
  assert.equal(config?.winScene, 'arcade_win');
  assert.equal(config?.loseScene, 'arcade_lose');
  assert.equal(config?.allowItems, true);
  const session = dispatch(
    createSession(arcade.story, 1, createGenericRegistry()),
    { type: 'activity.start' },
  );
  assert.equal(session.state.activity?.pluginId, 'brawl');
  const state = session.state.activity?.state as {
    participants?: Array<{ side: string; characterId: string }>;
  } | undefined;
  assert.equal(state?.participants?.find((participant) => participant.side === 'enemies')?.characterId, 'harry');
});

test('arcade can start arena fights', () => {
  for (const sceneId of ['58', '144'] as const) {
    const arcade = buildSteelRatArcadeCore(core(), sceneId);
    assert.equal(arcade.story.start, sceneId);
    const config = arcade.story.scenes[sceneId].activity?.config as
      | { enemies?: string[]; winScene?: string; loseScene?: string; allowItems?: boolean; availableItems?: string[] }
      | undefined;
    assert.deepEqual(config?.enemies, ['arena-brute']);
    assert.equal(config?.winScene, 'arcade_win');
    assert.equal(config?.loseScene, 'arcade_lose');
    assert.equal(config?.allowItems, true);
    assert.ok(config?.availableItems?.includes('medkit'));
    const session = dispatch(
      createSession(arcade.story, 1, createGenericRegistry()),
      { type: 'activity.start' },
    );
    assert.equal(session.state.activity?.pluginId, 'brawl');
  }
});

test('arcade can start guard and robot brawls', () => {
  for (const [sceneId, enemy] of [['brawl_guard', 'guard'], ['brawl_robot', 'robot']] as const) {
    const arcade = buildSteelRatArcadeCore(core(), sceneId);
    assert.equal(arcade.story.start, sceneId);
    const config = arcade.story.scenes[sceneId].activity?.config as
      | {
        enemies?: string[];
        winScene?: string;
        loseScene?: string;
        allowItems?: boolean;
        availableItems?: string[];
        outcomes?: Record<string, { result?: string }>;
      }
      | undefined;
    assert.deepEqual(config?.enemies, [enemy]);
    assert.deepEqual((config as { party?: string[] } | undefined)?.party, ['player_armour']);
    assert.equal(config?.winScene, 'arcade_win');
    assert.equal(config?.loseScene, 'arcade_lose');
    assert.equal(config?.allowItems, true);
    assert.ok(config?.availableItems?.includes('medkit'));
    assert.equal(config?.outcomes?.smoke?.result, 'stun');
    assert.equal(config?.outcomes?.sleep?.result, 'stun');
    const registry = createGenericRegistry();
    let session = dispatch(
      createSession(arcade.story, 1, registry),
      { type: 'activity.start' },
    );
    assert.equal(session.state.activity?.pluginId, 'brawl');
    // Стражник/робот ходят первыми (3 HP против 6 HP), затем управление
    // переходит игроку — у player_armour должен быть доступен выбор действий.
    for (let guard = 0; guard < 20; guard += 1) {
      const activity = session.state.activity?.state as { pause?: string } | undefined;
      if (activity?.pause === 'roll') {
        session = dispatch(session, { type: 'activity.event', event: { type: 'roll:done' } });
        continue;
      }
      if (activity?.pause === 'attack') {
        session = dispatch(session, { type: 'activity.event', event: { type: 'impact' } });
        continue;
      }
      if (activity?.pause === 'action') {
        session = dispatch(session, { type: 'activity.event', event: { type: 'continue' } });
        continue;
      }
      break;
    }
    const state = session.state.activity?.state as
      | { order?: string[]; turnIndex?: number }
      | undefined;
    assert.ok(state?.order?.[state.turnIndex ?? 0]?.startsWith('party:'));
    const view = registry.get('brawl')?.view?.(session.state.activity?.state);
    const node = view?.body[0];
    assert.equal(node?.type, 'activity');
    if (node?.type === 'activity') {
      assert.ok(node.layout.actions.some((action) => action.action?.startsWith('ability|')));
    }
  }
});

test('arcade can start lion and wolf arena fights', () => {
  for (const [sceneId, enemy] of [['331', 'lion'], ['112', 'wolf']] as const) {
    const arcade = buildSteelRatArcadeCore(core(), sceneId);
    assert.equal(arcade.story.start, sceneId);
    const config = arcade.story.scenes[sceneId].activity?.config as
      | { enemies?: string[]; winScene?: string; loseScene?: string }
      | undefined;
    assert.deepEqual(config?.enemies, [enemy]);
    assert.equal(config?.winScene, 'arcade_win');
    assert.equal(config?.loseScene, 'arcade_lose');
  }
});

test('Steel Rat adapter disables saves only for arcade', () => {
  const source = core();
  const story = steelRatBookAdapter.prepareGame(source, 'story', false);
  assert.equal(story.game.story, source.story);
  assert.equal(story.saveProgress, true);
  const arcade = steelRatBookAdapter.prepareGame(source, 'arcade', false, 'brawl_betsy');
  assert.equal(arcade.saveProgress, false);
  assert.equal(arcade.game.story.start, 'brawl_betsy');
  assert.equal(arcade.game.story.id, 'steel-rat-arcade');
});
