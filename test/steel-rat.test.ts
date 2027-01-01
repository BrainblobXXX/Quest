import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { advance,  createSession,  dispatch,  enterScene } from '../lib/core';
import { createGenericRegistry } from '../lib/mechanics';
import { parsePackageYaml } from '../lib/registry/package';
import { steelRatInstruction } from '../lib/books/instructions';

const root = path.join(process.cwd(), 'games', 'steel-rat');
const gameText = fs.readFileSync(path.join(root, 'game.yaml'), 'utf8');
const storyText = fs.readFileSync(path.join(root, 'story.yaml'), 'utf8');
const parsed = parsePackageYaml(gameText, storyText);

test('steel-rat is a playable release package', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.package.manifest.id, 'steel-rat');
  assert.equal(parsed.package.story.theme, 'steel-rat');
  assert.equal(fs.existsSync(path.join(root, 'theme.css')), true);
  assert.match(fs.readFileSync(path.join(root, 'theme.css'), 'utf8'), /data-book-theme="steel-rat"/);
  assert.match(gameText, /^status: release$/m);
  assert.ok(parsed.package.story.scenes[parsed.package.manifest.entry]);
  assert.equal(Object.keys(parsed.package.story.scenes).length, 357);
  assert.ok(parsed.package.story.scenes.prolog.dialogue);
  assert.equal(parsed.package.story.scenes['30'].view, 'dialogue');
  assert.equal(parsed.package.story.scenes['30'].dialogue?.lines.length, 10);
  assert.ok(parsed.package.story.scenes['30'].dialogue?.lines.every((line) => line.actor === 'jim'));
  assert.equal(parsed.package.story.scenes['42'].view, 'dialogue');
  assert.equal(parsed.package.story.scenes['42'].dialogue?.remote, true);
  assert.equal(parsed.package.story.scenes['62'].view, 'dialogue');
  assert.equal(parsed.package.story.scenes['62'].dialogue?.remote, true);
  assert.equal(parsed.package.story.scenes['149'].dialogue?.remote, true);
  assert.equal(parsed.package.story.scenes['330'].dialogue?.remote, true);
  assert.equal(parsed.package.story.scenes['prolog'].dialogue?.remote, undefined);
});

test('labyrinth map is declared and active from scene 253', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const map = parsed.package.story.map;
  assert.ok(map);
  assert.equal(map.title, 'КАРТА ЛАБИРИНТА');
  assert.ok(map.activeScenes?.includes('253'));
  assert.ok((map.locations?.length ?? 0) >= 20);
  assert.ok((map.connections?.length ?? 0) > 0);
});

test('scene 83 returns to the tavern brawl', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const session = createSession(story);
  const base = {
    ...session.state,
    scene: '83',
    visited: ['83'],
    player: { ...session.state.player, items: {} },
  };
  assert.equal(advance(story, base).target, 'brawl_tavern');
});

test('every story scene except service rules is reachable and every ending is reachable', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const edges = new Map<string, string[]>();
  const add = (from: string, to: string | undefined) => {
    if (!to) return;
    const list = edges.get(from) ?? [];
    list.push(String(to));
    edges.set(from, list);
  };
  for (const scene of Object.values(story.scenes)) {
    add(scene.id, scene.next);
    for (const route of scene.nextRoutes ?? []) add(scene.id, route.target);
    for (const choice of scene.choices ?? []) add(scene.id, choice.to);
    for (const outcome of scene.roll?.outcomes ?? []) add(scene.id, outcome.to);
    for (const effect of scene.onEnter ?? []) {
      if (effect.type === 'goto') add(scene.id, effect.scene);
    }
    const config = scene.activity?.config as
      | { winScene?: string; loseScene?: string; outcomes?: Record<string, { scene?: string }> }
      | undefined;
    add(scene.id, config?.winScene);
    add(scene.id, config?.loseScene);
    for (const outcome of Object.values(config?.outcomes ?? {})) add(scene.id, outcome.scene);
  }
  const reachable = new Set<string>();
  const queue = [story.start];
  while (queue.length > 0) {
    const sceneId = queue.pop();
    if (!sceneId || reachable.has(sceneId)) continue;
    reachable.add(sceneId);
    for (const target of edges.get(sceneId) ?? []) queue.push(target);
  }
  const unreachable = Object.keys(story.scenes).filter((id) => !reachable.has(id));
  assert.deepEqual(unreachable, ['rules']);
  const endings = Object.values(story.scenes).filter((scene) => scene.ending).map((scene) => scene.id).sort();
  assert.deepEqual(endings, ['162', '236', '288', '338', '349', 'betsy_slave_loss', 'brawl_loss', 'brutes_four_loss', 'green_belly_death']);
  for (const ending of endings) assert.ok(reachable.has(ending), ending);
});

test('labyrinth map contains all 37 rooms, all transitions and backgrounds', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const map = story.map;
  assert.ok(map);
  const rooms = new Set(map.activeScenes ?? []);
  assert.equal(rooms.size, 37);
  assert.equal(map.locations.length, 37);
  assert.deepEqual(new Set(map.locations.map((location) => location.scene).filter(Boolean)), rooms);
  const actual = new Set<string>();
  for (const sceneId of rooms) {
    const scene = story.scenes[sceneId];
    const outgoing: string[] = [];
    if (scene.next) outgoing.push(String(scene.next));
    for (const choice of scene.choices ?? []) outgoing.push(String(choice.to));
    for (const outcome of scene.roll?.outcomes ?? []) outgoing.push(String(outcome.to));
    for (const effect of scene.onEnter ?? []) {
      if (effect.type === 'goto') outgoing.push(String(effect.scene));
    }
    for (const target of outgoing) {
      if (rooms.has(target)) actual.add(`${sceneId}>${target}`);
    }
  }
  const mapped = new Set((map.connections ?? []).map((edge) => `${edge.from}>${edge.to}`));
  assert.deepEqual([...mapped].sort(), [...actual].sort());
  for (const id of rooms) {
    assert.equal(story.scenes[id].image, `assets/dialogue/backgrounds/labyrinth-${id}.webp`, id);
    assert.ok(fs.existsSync(path.join(root, story.scenes[id].image ?? '')), id);
  }
});

test('every grenade spending onEnter is guarded', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const [id, scene] of Object.entries(parsed.package.story.scenes)) {
    for (const effect of scene.onEnter ?? []) {
      if (effect.type !== 'add_item' || effect.count >= 0) continue;
      if (effect.id !== 'smoke_grenade' && effect.id !== 'sleep_grenade') continue;
      assert.ok(effect.if, `${id}: ${effect.id} spending has no condition`);
    }
  }
});

test('SteelRat declares its win and loss endings', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.package.story.scenes['338'].ending, 'won');
  for (const id of ['162', '236', '288', '349', 'betsy_slave_loss', 'brawl_loss', 'brutes_four_loss', 'green_belly_death']) {
    assert.equal(parsed.package.story.scenes[id].ending, 'lost');
  }
  const fail = parsed.package.story.scenes['64'].choices?.find((choice) => choice.to === 'brawl_guards_missing');
  assert.ok(fail);
  assert.ok(fail.if);
  assert.equal(parsed.package.story.scenes['349_missing_grenade'].next, '349');
  const missingFight = parsed.package.story.scenes.brawl_guards_missing.activity;
  assert.equal(missingFight?.type, 'brawl');
  if (missingFight) {
    const config = missingFight.config as { winScene?: string; loseScene?: string; enemies?: string[] };
    assert.deepEqual(config.enemies, ['guard', 'guard']);
    assert.equal(config.winScene, '114_no_grenade');
    assert.equal(config.loseScene, '349');
  }
});

test('armored player has 7 HP and uses the armour sprite in guard/robot fights', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  type CharacterConfig = { name?: string; hp?: number; sprite?: string; abilities?: string[] };
  const brawl = parsed.package.story.plugins?.brawl as { characters?: Record<string, CharacterConfig> } | undefined;
  const base = brawl?.characters?.player;
  const armored = brawl?.characters?.player_armour;
  assert.ok(base);
  assert.ok(armored);
  assert.equal(armored?.hp, 7);
  assert.equal(base?.hp, 4);
  assert.equal(armored?.sprite, 'assets/enemies/player_armour/player_armour.json');
  assert.deepEqual(armored?.abilities, base?.abilities);
  for (const id of ['brawl_guard', 'brawl_robot']) {
    const activity = parsed.package.story.scenes[id].activity;
    const config = activity?.config as { party?: string[] } | undefined;
    assert.deepEqual(config?.party, ['player_armour']);
  }
});

test('package balance: HP tiers, no-debuff large enemies and weapon techniques', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  type Ability = { debuff?: string; coins?: number; need?: number; animation?: string; sound?: string; area?: boolean };
  const brawl = parsed.package.story.plugins?.brawl as {
    characters?: Record<string, { hp?: number }>;
    abilities?: Record<string, Ability>;
    equipmentAbilities?: Record<string, string[]>;
    actionPack?: string;
    items?: Array<{ id?: string; animation?: string }>;
  } | undefined;
  const characters = brawl?.characters ?? {};
  assert.equal(characters.player?.hp, 4);
  assert.equal(characters.player_armour?.hp, 7);
  for (const [id, hp] of [
    ['betsy', 5],
    ['sly', 5],
    ['guard', 6],
    ['wolf', 6],
    ['tavern-thugs', 7],
    ['bruiser', 7],
    ['arbutnot', 7],
    ['giant', 7],
    ['grunt', 8],
    ['arena-brute', 8],
    ['harry', 8],
    ['robot', 8],
    ['lion', 9],
  ] as const) {
    assert.equal(characters[id]?.hp, hp, id);
  }
  for (const id of ['heavy', 'grab_bruiser', 'swing', 'grab', 'hero_swing', 'fist', 'bear_swing', 'bite']) {
    assert.equal(brawl?.abilities?.[id]?.debuff, undefined, id);
    assert.equal(brawl?.abilities?.[id]?.coins, 3, id);
    assert.equal(brawl?.abilities?.[id]?.need, 2, id);
  }
  for (const [id, animation, sound] of [
    ['sword_slash', 'sword', 'sword'],
    ['knife_stab', 'knife', 'knife'],
    ['mace_smash', 'mace', 'mace'],
    ['staff_strike', 'staff', 'staff'],
  ] as const) {
    assert.equal(brawl?.abilities?.[id]?.animation, animation, id);
    assert.equal(brawl?.abilities?.[id]?.sound, sound, id);
  }
  assert.equal(brawl?.abilities?.staff_strike?.area, true);
  assert.equal(brawl?.abilities?.staff_strike?.coins, undefined);
  assert.equal(brawl?.abilities?.staff_strike?.need, undefined);
  assert.deepEqual(brawl?.equipmentAbilities, {
    sword: ['sword_slash'],
    morning_star: ['mace_smash'],
    knife: ['knife_stab'],
    staff: ['staff_strike'],
  });
  assert.equal(brawl?.actionPack, 'assets/player/actions/actions.json');
  assert.ok(brawl?.actionPack && fs.existsSync(path.join(root, brawl.actionPack)));
  for (const id of ['smoke', 'sleep']) {
    assert.equal(brawl?.items?.find((item) => item.id === id)?.animation, 'grenade', id);
  }
});

test('package medkit fully heals, stays in inventory and has one charge per battle', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  type ItemConfig = {
    id?: string;
    kind?: string;
    heal?: number;
    fullHeal?: boolean;
    keepInventory?: boolean;
    chargesPerBattle?: number;
  };
  const brawl = parsed.package.story.plugins?.brawl as { items?: ItemConfig[] } | undefined;
  const medkit = brawl?.items?.find((item) => item.id === 'medkit');
  assert.ok(medkit);
  assert.equal(medkit?.kind, 'heal');
  assert.equal(medkit?.fullHeal, true);
  assert.equal(medkit?.keepInventory, true);
  assert.equal(medkit?.chargesPerBattle, 1);
});

test('chapter 12 starts the Arbutnot and Betsy fight with its own defeat ending', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  assert.equal(scenes['12'].next, 'betsy_rescue_intro');
  assert.equal(scenes.betsy_rescue_intro.next, 'brawl_betsy');
  assert.ok(scenes.betsy_rescue_intro.text.includes('Арбутнот'));
  const brawl = scenes.brawl_betsy.activity;
  assert.equal(brawl?.type, 'brawl');
  if (!brawl) return;
  const config = brawl.config as { loseScene?: string };
  assert.equal(config.loseScene, 'betsy_slave_loss');
  assert.equal(scenes.betsy_slave_loss.ending, 'lost');
  assert.match(scenes.betsy_slave_loss.text, /рынке рабов/);
});

test('the second choice in chapter 94 starts the Arbutnot fight before chapter 65', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scene = parsed.package.story.scenes['94'];
  assert.equal(scene.choices?.find((choice) => choice.letter === 'А')?.to, 'brawl_betsy');
  assert.equal(scene.choices?.find((choice) => choice.letter === 'Б')?.to, '7');
  const brawl = parsed.package.story.scenes.brawl_betsy.activity;
  assert.equal(brawl?.type, 'brawl');
  if (!brawl) return;
  assert.equal((brawl.config as { winScene?: string }).winScene, '65');
});

test('Betsy and the thug brawl scenes are wired into the story', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  for (const id of ['106', '189']) {
    const scene = scenes[id];
    assert.ok(scene.onEnter?.some((effect) => effect.type === 'add_item'));
    assert.equal(scene.choices?.find((choice) => choice.letter === 'А')?.to, 'brawl_thug');
    assert.equal(scene.choices?.find((choice) => choice.letter === 'Б')?.to, 'brawl_betsy');
  }
  type BrawlConfigShape = {
    party?: string[];
    enemies?: string[];
    winScene?: string;
    allowItems?: boolean;
    availableItems?: string[];
    outcomes?: Record<string, { result?: string; scene?: string }>;
  };
  const thug = scenes.brawl_thug.activity;
  assert.equal(thug?.type, 'brawl');
  if (!thug) return;
  const thugConfig = thug.config as BrawlConfigShape;
  assert.deepEqual(thugConfig.party, ['player', 'betsy']);
  assert.deepEqual(thugConfig.enemies, ['arbutnot']);
  assert.equal(thugConfig.winScene, '94');
  assert.equal(thugConfig.allowItems, true);
  assert.deepEqual(thugConfig.availableItems, ['smoke', 'sleep', 'medkit']);
  assert.equal(thugConfig.outcomes?.smoke?.result, 'win');
  assert.equal(thugConfig.outcomes?.sleep?.result, 'win');
  const betsy = scenes.brawl_betsy.activity;
  assert.equal(betsy?.type, 'brawl');
  if (!betsy) return;
  const betsyConfig = betsy.config as BrawlConfigShape;
  assert.deepEqual(betsyConfig.party, ['player', 'arbutnot']);
  assert.deepEqual(betsyConfig.enemies, ['betsy']);
  assert.equal(betsyConfig.winScene, '65');
  assert.equal(betsyConfig.allowItems, true);
  assert.equal(betsyConfig.outcomes?.smoke?.result, 'win');
  assert.equal(betsyConfig.outcomes?.sleep?.result, 'win');
  assert.equal(scenes.brawl_loss.ending, 'lost');
});


test('slaver Sly can be fought in the story and is present in the arcade roster', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  const slyScene = scenes['216'];
  assert.equal(slyScene.onEnter?.some((effect) => effect.type === 'goto'), false);
  const afterDialogue = slyScene.nextRoutes ?? [];
  assert.equal(afterDialogue.length, 2);
  assert.equal(afterDialogue[0].target, '22');
  assert.deepEqual(afterDialogue[0].if, { flag: { id: 'sly_had_sleep', equals: true } });
  assert.equal(afterDialogue[1].target, 'brawl_sly');
  assert.ok(slyScene.onEnter?.some((effect) => effect.type === 'set_flag' && effect.id === 'sly_had_sleep' && effect.value === true));
  const sly = scenes.brawl_sly.activity;
  assert.equal(sly?.type, 'brawl');
  if (!sly) return;
  const config = sly.config as {
    enemies?: string[];
    winScene?: string;
    loseScene?: string;
    allowItems?: boolean;
    outcomes?: Record<string, { result?: string }>;
  };
  assert.deepEqual(config.enemies, ['sly']);
  assert.equal(config.winScene, '22');
  assert.equal(config.loseScene, 'brawl_loss');
  assert.equal(config.allowItems, true);
  assert.equal(config.outcomes?.smoke?.result, 'fail');
  assert.equal(config.outcomes?.sleep?.result, 'fail');
});

test('Wolodaty Harry can be fought in the story and is present in the arcade roster', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  assert.equal(scenes['179'].next, 'brawl_harry');
  const harry = scenes.brawl_harry.activity;
  assert.equal(harry?.type, 'brawl');
  if (!harry) return;
  const config = harry.config as {
    party?: string[];
    enemies?: string[];
    winScene?: string;
    loseScene?: string;
    allowItems?: boolean;
    availableItems?: string[];
    outcomes?: Record<string, { result?: string }>;
  };
  assert.deepEqual(config.party, ['player']);
  assert.deepEqual(config.enemies, ['harry']);
  assert.equal(config.winScene, '156');
  assert.equal(config.loseScene, 'brawl_loss');
  assert.equal(config.allowItems, true);
  assert.deepEqual(config.availableItems, ['smoke', 'sleep', 'medkit']);
  assert.equal(config.outcomes?.smoke?.result, 'fail');
  assert.equal(config.outcomes?.sleep?.result, 'fail');
});

test('guard and robot brawls are wired into every story branch before victory', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  for (const id of ['81', '79']) assert.equal(scenes[id].next, 'brawl_guard', id);
  for (const id of ['320', '250']) assert.equal(scenes[id].next, 'brawl_robot', id);
  for (const [id, win] of [['brawl_guard', '51'], ['brawl_robot', '316']] as const) {
    const activity = scenes[id].activity;
    assert.equal(activity?.type, 'brawl', id);
    const config = activity?.config as { winScene?: string; loseScene?: string } | undefined;
    assert.equal(config?.winScene, win, id);
    assert.equal(config?.loseScene, 'brawl_loss', id);
  }
});

test('tavern brawl replaces the story sleep-grenade check', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  const tavernChoice = scenes['139'].choices?.find((choice) => choice.letter === 'Б');
  assert.equal(tavernChoice?.to, 'brawl_tavern');
  assert.equal(tavernChoice?.if, undefined);
  assert.ok(!scenes['139'].choices?.some((choice) => choice.label.includes('Сонная')));
  assert.equal(scenes['83'].next, 'brawl_tavern');
  const tavern = scenes.brawl_tavern.activity;
  assert.equal(tavern?.type, 'brawl');
  if (!tavern) return;
  const config = tavern.config as {
    enemies?: string[];
    winScene?: string;
    allowItems?: boolean;
    outcomes?: Record<string, { result?: string }>;
  };
  assert.deepEqual(config.enemies, ['tavern-thugs', 'tavern-thugs', 'tavern-thugs', 'tavern-thugs']);
  assert.equal(config.winScene, '170');
  assert.equal(config.allowItems, true);
  assert.equal(config.outcomes?.smoke?.result, 'fail');
  assert.equal(config.outcomes?.sleep?.result, 'win');
  assert.ok(!(scenes['170'].onEnter ?? []).some((effect) => effect.type === 'goto'));
  assert.ok(!(scenes['170'].onEnter ?? []).some((effect) => effect.type === 'add_item' && effect.id === 'sleep_grenade'));
});

test('arena scenes 58 and 144 are brawls with original outcomes', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  type ArenaConfig = {
    enemies?: string[];
    allowItems?: boolean;
    winScene?: string;
    loseScene?: string;
  };
  const expected = [
    { id: '58', win: '160', lose: '283' },
    { id: '144', win: '60', lose: '282' },
  ];
  for (const item of expected) {
    const scene = scenes[item.id];
    assert.equal(scene.choices, undefined, item.id);
    assert.equal(scene.activity?.type, 'brawl', item.id);
    const config = scene.activity?.config as ArenaConfig | undefined;
    assert.ok(config, item.id);
    assert.deepEqual(config.enemies, ['arena-brute'], item.id);
    assert.equal(config.allowItems, false, item.id);
    assert.equal(config.winScene, item.win, item.id);
    assert.equal(config.loseScene, item.lose, item.id);
    assert.ok(!scene.text.includes('[А]'), item.id);
    assert.ok(!scene.text.includes('[Б]'), item.id);
  }
  assert.equal(scenes['100'].next, '58');
  assert.equal(scenes['173'].next, '144');
  for (const id of ['60', '160']) {
    assert.ok(
      (scenes[id].onEnter ?? []).some((effect) => effect.type === 'add_counter' && effect.id === 'arena_wins'),
      id,
    );
  }
});

test('lion and wolf arena scenes are brawls with arena_wins on victory', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  const expected = [
    { id: '331', enemy: 'lion', win: '303' },
    { id: '112', enemy: 'wolf', win: '305' },
  ];
  for (const item of expected) {
    const scene = scenes[item.id];
    assert.equal(scene.choices, undefined, item.id);
    assert.equal(scene.activity?.type, 'brawl', item.id);
    const config = scene.activity?.config as {
      enemies?: string[];
      allowItems?: boolean;
      winScene?: string;
      loseScene?: string;
    } | undefined;
    assert.ok(config, item.id);
    assert.deepEqual(config.enemies, [item.enemy], item.id);
    assert.equal(config.allowItems, false, item.id);
    assert.equal(config.winScene, item.win, item.id);
    assert.equal(config.loseScene, 'brawl_loss', item.id);
    assert.ok(!scene.text.includes('[А]'), item.id);
    assert.ok(!scene.text.includes('[Б]'), item.id);
  }
  for (const id of ['303', '305']) {
    assert.ok(
      (scenes[id].onEnter ?? []).some((effect) => effect.type === 'add_counter' && effect.id === 'arena_wins'),
      id,
    );
  }
  assert.equal(scenes['24'].activity, undefined);
  assert.equal(scenes['318'].activity, undefined);
  assert.deepEqual(scenes['24'].choices?.map((choice) => choice.to), ['332', '302']);
  assert.deepEqual(scenes['318'].choices?.map((choice) => choice.to), ['152', '183']);
});

test('Betsy encounter spends the grenades described in the scene', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const registry = createGenericRegistry();
  const base = createSession(story, 1, registry).state;
  const withGrenades = {
    ...base,
    player: {
      ...base.player,
      items: { smoke_grenade: { count: 1 }, sleep_grenade: { count: 1 } },
    },
  };
  const smokeScene = enterScene(story, withGrenades, '106', Math.random);
  assert.equal(smokeScene.scene, '106');
  assert.equal(smokeScene.player.items.smoke_grenade?.count ?? 0, 0);
  assert.equal(smokeScene.player.items.sleep_grenade?.count, 1);
  const sleepScene = enterScene(story, withGrenades, '189', Math.random);
  assert.equal(sleepScene.scene, '189');
  assert.equal(sleepScene.player.items.smoke_grenade?.count ?? 0, 0);
  assert.equal(sleepScene.player.items.sleep_grenade?.count ?? 0, 0);
  const cellScene = enterScene(story, withGrenades, '175', Math.random);
  assert.equal(cellScene.scene, '175');
  assert.equal(cellScene.player.items.sleep_grenade?.count ?? 0, 0);
  assert.equal(cellScene.player.items.smoke_grenade?.count, 1);
  const empty = { ...withGrenades, player: { ...withGrenades.player, items: {} } };
  assert.equal(enterScene(story, empty, '106', Math.random).scene, '349_missing_grenade');
  assert.equal(enterScene(story, empty, '189', Math.random).scene, '349_missing_grenade');
});

test('using a grenade in the Arbutnot/Betsy brawl consumes it and wins', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const registry = createGenericRegistry();
  let session = createSession(story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: 'brawl_betsy' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'add_item', id: 'smoke_grenade', count: 1 }] });
  session = dispatch(session, { type: 'activity.start' });
  const activityState = session.state.activity?.state as {
    participants?: Array<{ id: string; side: string }>;
  } | undefined;
  const enemy = activityState?.participants?.find((participant) => participant.side === 'enemies');
  assert.ok(enemy);
  if (!enemy) return;
  session = dispatch(session, {
    type: 'activity.event',
    event: { type: `item|smoke|${enemy.id}` },
  });
  const afterItem = session.state.activity?.state as { finish?: { result?: string } } | undefined;
  assert.equal(afterItem?.finish?.result, 'win');
  assert.equal(session.state.player.items.smoke_grenade?.count ?? 0, 0);
  session = dispatch(session, { type: 'activity.event', event: { type: 'finish' } });
  assert.equal(session.state.scene, '65');
});

test('scene 18 leads to a fight with four brutes in the castle kitchen', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  assert.equal(scenes['18'].next, 'brawl_brutes_four');
  const brute = scenes.brawl_brutes_four.activity;
  assert.equal(brute?.type, 'brawl');
  if (!brute) return;
  const config = brute.config as {
    enemies?: string[];
    allowItems?: boolean;
    availableItems?: string[];
    outcomes?: Record<string, { result?: string; scene?: string }>;
    winScene?: string;
    loseScene?: string;
  };
  assert.deepEqual(config.enemies, ['grunt', 'grunt', 'grunt', 'grunt']);
  assert.equal(config.allowItems, true);
  assert.deepEqual(config.availableItems, ['smoke', 'sleep', 'medkit', 'belt']);
  assert.equal(config.outcomes?.belt?.result, 'scene');
  assert.equal(config.outcomes?.belt?.scene, '87');
  assert.equal(config.winScene, 'brutes_four_win');
  assert.equal(config.loseScene, 'brutes_four_loss');
  assert.equal(scenes['18'].onEnter, undefined);
  assert.equal(scenes.brutes_four_win.next, '2');
  assert.equal(scenes.brutes_four_loss.ending, 'lost');
});

test('scene 3 leads to a fight with two brutes before the capture scene', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  assert.equal(scenes['3'].next, 'brawl_brutes');
  const brute = scenes.brawl_brutes.activity;
  assert.equal(brute?.type, 'brawl');
  if (!brute) return;
  const config = brute.config as {
    enemies?: string[];
    allowItems?: boolean;
    availableItems?: string[];
    winScene?: string;
    loseScene?: string;
  };
  assert.deepEqual(config.enemies, ['grunt', 'grunt']);
  assert.equal(config.allowItems, true);
  assert.deepEqual(config.availableItems, ['smoke', 'sleep', 'medkit']);
  assert.equal(config.winScene, '121');
  assert.equal(config.loseScene, '218');
  assert.equal(scenes['218'].next, '28');
});

test('the giant is reachable from the story branch', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  assert.equal(scenes['317'].choices?.find((choice) => choice.letter === 'А')?.to, 'brawl_giant');
  assert.equal(scenes['317'].choices?.find((choice) => choice.letter === 'Б')?.to, '268');
  const giant = scenes.brawl_giant.activity;
  assert.equal(giant?.type, 'brawl');
  if (!giant) return;
  const config = giant.config as {
    enemies?: string[];
    allowItems?: boolean;
    availableItems?: string[];
    winScene?: string;
    loseScene?: string;
  };
  assert.deepEqual(config.enemies, ['giant']);
  assert.equal(config.allowItems, true);
  assert.deepEqual(config.availableItems, ['smoke', 'sleep', 'medkit']);
  assert.equal(config.winScene, '147');
  assert.equal(config.loseScene, '70');
});

test('Betsy brawl starts and accepts a session action', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createGenericRegistry();
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: 'brawl_thug' });
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(session.state.activity?.pluginId, 'brawl');
  const plugin = registry.get('brawl');
  const state = session.state.activity?.state;
  assert.ok(plugin?.view);
  assert.ok(state);
  assert.ok(plugin.view(state));
  const runtimeConfig = (state as {
    config?: {
      finishDelayMs?: number;
      idleFps?: number;
      actionFps?: number;
      reactionFps?: number;
      actionDelayMs?: number;
      rollDelayMs?: number;
      impactRatio?: number;
      animationFps?: number;
      items?: unknown[];
      characters?: Record<string, { sprite?: string }>;
    };
  }).config;
  assert.equal(runtimeConfig?.finishDelayMs, 1000);
  assert.equal(runtimeConfig?.idleFps, 1.5);
  assert.equal(runtimeConfig?.actionFps, 1.95);
  assert.equal(runtimeConfig?.reactionFps, 2.145);
  assert.equal(runtimeConfig?.actionDelayMs, 2600);
  assert.equal(runtimeConfig?.rollDelayMs, 2000);
  assert.equal(runtimeConfig?.impactRatio, 0.7);
  assert.equal(runtimeConfig?.animationFps, 10.4);
  assert.equal(runtimeConfig?.characters?.player?.sprite, 'assets/enemies/player/player.json');
  assert.ok(Array.isArray(runtimeConfig?.items));
  type BrawlAbility = { title?: string; damage?: number; coins?: number; need?: number };
  const gameBrawl = parsed.package.story.plugins?.brawl as
    | { characters?: Record<string, { abilities?: string[] }>; abilities?: Record<string, BrawlAbility> }
    | undefined;
  assert.deepEqual(gameBrawl?.characters?.player?.abilities, ['punch', 'sneak']);
  assert.deepEqual(gameBrawl?.abilities?.punch, {
    title: 'Удар в лицо',
    damage: 1,
    debuff: 'weak',
    coins: 3,
    need: 1,
  });
  assert.deepEqual(gameBrawl?.abilities?.sneak, {
    title: 'Удар в пах',
    damage: 1,
    debuff: 'bleed',
    coins: 2,
    need: 1,
  });
  const brawlState = state as {
    participants?: Array<{ id: string; side: string; name?: string; abilities?: string[] }>;
  };
  assert.deepEqual(
    brawlState.participants?.filter((item) => item.side === 'party').map((item) => item.name),
    ['Новобранец', 'Бетси'],
  );
  assert.deepEqual(
    brawlState.participants?.filter((item) => item.side === 'enemies').map((item) => item.name),
    ['Арбутнот'],
  );
  const actor = brawlState.participants?.find((item) => item.side === 'party');
  const target = brawlState.participants?.find((item) => item.side === 'enemies');
  if (actor?.abilities?.[0] && target) {
    session = dispatch(session, {
      type: 'activity.event',
      event: { type: `ability|${actor.abilities[0]}|${target.id}` },
    });
  }
  assert.equal(session.state.activity?.pluginId, 'brawl');
});

test('every dialogue choice has a clickable tag in the dialogue text', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const [id, scene] of Object.entries(parsed.package.story.scenes)) {
    if (!scene.dialogue || !scene.choices?.length) continue;
    const text = scene.dialogue.lines.map((line) => line.text).join(' ');
    for (const choice of scene.choices) {
      if (choice.letter) assert.ok(text.includes(`[${choice.letter}]`), `${id}: [${choice.letter}]`);
    }
  }
});

test('every dialogue scene has a valid continuation', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  for (const [id, scene] of Object.entries(scenes)) {
    if (!scene.dialogue) continue;
    assert.ok(
      scene.next || scene.nextRoutes?.length || scene.choices?.length || scene.roll || scene.ending || scene.activity,
      `dialogue ${id} has no continuation`,
    );
    for (const choice of scene.choices ?? []) assert.ok(choice.to && scenes[choice.to], `${id} -> ${choice.to}`);
    if (scene.next) assert.ok(scenes[scene.next], `${id} -> ${scene.next}`);
    for (const outcome of scene.roll?.outcomes ?? []) assert.ok(scenes[outcome.to], `${id} -> roll ${outcome.to}`);
  }
});

test('Jim never uses the sad portrait', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const scene of Object.values(parsed.package.story.scenes)) {
    for (const line of scene.dialogue?.lines ?? []) {
      if (line.actor === 'jim') assert.notEqual(line.emotion, 'sad');
    }
  }
});

test('grenade spending choices require the grenade', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const [id, scene] of Object.entries(parsed.package.story.scenes)) {
    const choices = [
      ...(scene.choices ?? []),
      ...(scene.dialogue?.lines ?? []).flatMap((line) => line.choices ?? []),
    ];
    for (const choice of choices) {
      for (const effect of choice.effects ?? []) {
        if (effect.type !== 'add_item' || effect.count >= 0) continue;
        if (effect.id !== 'smoke_grenade' && effect.id !== 'sleep_grenade') continue;
        const condition = choice.if as { item?: { id?: string; min?: number } } | undefined;
        assert.equal(condition?.item?.id, effect.id, `${id}: ${effect.id} without item check`);
        assert.ok((condition?.item?.min ?? 0) >= 1, `${id}: ${effect.id} requires min 1`);
      }
    }
  }
});

test('no cast member has visually identical portraits on different paths', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const casts = new Map<string, Record<string, string>>();
  for (const scene of Object.values(parsed.package.story.scenes)) {
    for (const [actor, member] of Object.entries(scene.dialogue?.cast ?? {})) {
      if (!casts.has(actor)) casts.set(actor, member.portraits ?? {});
    }
  }
  for (const [actor, portraits] of casts) {
    const byHash = new Map<string, Set<string>>();
    for (const portrait of Object.values(portraits)) {
      const file = path.join(root, portrait);
      if (!fs.existsSync(file)) continue;
      const hash = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
      const paths = byHash.get(hash) ?? new Set<string>();
      paths.add(portrait);
      byHash.set(hash, paths);
    }
    for (const paths of byHash.values()) {
      assert.ok(paths.size <= 1, `${actor}: same image on different paths ${[...paths].join(', ')}`);
    }
  }
});

test('medkit is available in every story brawl that allows items', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const scene of Object.values(parsed.package.story.scenes)) {
    if (scene.activity?.type !== 'brawl') continue;
    const config = scene.activity.config as { allowItems?: boolean; availableItems?: string[] } | undefined;
    if (config?.allowItems !== true || !config.availableItems) continue;
    assert.ok(config.availableItems.includes('medkit'), `${scene.id}: medkit is not available`);
  }
});

test('fighting animation packs contain webp frames for every state', () => {
  const dir = path.join(root, 'assets', 'enemies');
  const ids = ['player', 'player_armour', 'betsy', 'guard', 'harry', 'robot', 'sly', 'grunt', 'bruiser', 'arbutnot', 'giant', 'lion', 'wolf'];
  for (const id of ids) {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, id, `${id}.json`), 'utf8')) as {
      canvas?: number[];
      animations?: Record<string, string[]>;
    };
    assert.deepEqual(manifest.canvas, [512, 512], id);
    assert.ok(manifest.animations, id);
    assert.equal(manifest.animations.passive?.length, 5, `${id}: idle frame count`);
    for (const state of ['passive', 'attack', 'hurt', 'death', 'block', 'static']) {
      const frames = manifest.animations?.[state] ?? [];
      assert.ok(frames.length > 0, `${id}: missing ${state}`);
      for (const frame of frames) {
        assert.match(frame, /\.webp$/, `${id}:${state}:${frame}`);
        assert.ok(fs.existsSync(path.join(dir, id, frame)), `${id}:${state}:${frame}`);
      }
    }
  }
});

test('player item-use animations are packaged as webp with five actions', () => {
  const dir = path.join(root, 'assets', 'player', 'actions');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'actions.json'), 'utf8')) as {
    canvas?: number[];
    animations?: Record<string, string[]>;
    frameHeights?: Record<string, number[]>;
  };
  assert.deepEqual(manifest.canvas, [512, 512]);
  assert.deepEqual(Object.keys(manifest.animations ?? {}).sort(), ['grenade', 'knife', 'mace', 'staff', 'sword']);
  assert.equal(manifest.animations?.grenade.length, 4);
  assert.equal(manifest.animations?.mace.length, 4);
  assert.equal(manifest.animations?.sword.length, 5);
  assert.equal(manifest.animations?.knife.length, 4);
  assert.equal(manifest.animations?.staff.length, 4);
  for (const [action, files] of Object.entries(manifest.animations ?? {})) {
    for (const file of files) {
      assert.match(file, /\.webp$/, `${action}: ${file}`);
      assert.ok(fs.existsSync(path.join(dir, file)), `${action}: ${file}`);
    }
  }
  for (const action of ['staff', 'grenade']) {
    const heights = manifest.frameHeights?.[action] ?? [];
    assert.ok(heights.length >= 4, action);
    const previous = heights.slice(0, -1);
    const average = previous.reduce((sum, height) => sum + height, 0) / previous.length;
    assert.ok(heights[heights.length - 1] >= average * 0.85, `${action}: last frame too small`);
  }
});

test('the armored player has its own action pack', async () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const pack = (parsed.package.story.plugins?.brawl as {
    characters?: Record<string, { actionPack?: string }>;
  } | undefined)?.characters?.player_armour?.actionPack;
  assert.equal(pack, 'assets/enemies/player_armour/actions/actions.json');
  const dir = path.join(root, 'assets', 'enemies', 'player_armour', 'actions');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'actions.json'), 'utf8')) as {
    canvas?: number[];
    animations?: Record<string, string[]>;
    frameHeights?: Record<string, number[]>;
  };
  assert.deepEqual(manifest.canvas, [512, 512]);
  assert.deepEqual(Object.keys(manifest.animations ?? {}).sort(), ['grenade', 'knife', 'mace', 'staff', 'sword']);
  for (const [action, files] of Object.entries(manifest.animations ?? {})) {
    assert.equal(files.length, 5, action);
    assert.equal(manifest.frameHeights?.[action]?.length, 5, action);
    for (const file of files) {
      assert.match(file, /\.webp$/, `${action}: ${file}`);
      assert.ok(fs.existsSync(path.join(dir, file)), `${action}: ${file}`);
      const meta = await sharp(path.join(dir, file)).metadata();
      assert.deepEqual([meta.width, meta.height], [512, 512], `${action}: ${file}`);
    }
  }
});

test('brawl sprites keep relative scale and mirror player attack_3', () => {
  const dir = path.join(root, 'assets', 'enemies');
  const read = (id: string) => JSON.parse(fs.readFileSync(path.join(dir, id, `${id}.json`), 'utf8')) as {
    idleHeight?: number;
    hflipped?: string[];
  };
  const player = read('player');
  const guard = read('guard');
  assert.deepEqual(player.hflipped, ['attack_3.webp']);
  assert.ok(player.idleHeight);
  assert.ok(guard.idleHeight);
  const betsy = read('betsy');
  const sly = read('sly');
  assert.ok(sly.hflipped?.includes('passive_1.webp'));
  assert.ok(sly.hflipped?.includes('attack_1.webp'));
  const bruiser = read('bruiser');
  const arbutnot = read('arbutnot');
  const grunt = read('grunt');
  const giant = read('giant');
  const harry = read('harry');
  const robot = read('robot');
  const lion = read('lion');
  const wolf = read('wolf');
  assert.ok(player.idleHeight! < betsy.idleHeight!);
  assert.ok(player.idleHeight! >= betsy.idleHeight! * 0.97);
  assert.ok(bruiser.idleHeight! >= arbutnot.idleHeight! * 1.04);
  assert.ok(bruiser.idleHeight! <= arbutnot.idleHeight! * 1.06);
  assert.ok(grunt.idleHeight! >= player.idleHeight! * 1.18);
  assert.equal(harry.idleHeight, grunt.idleHeight);
  assert.ok(giant.idleHeight! >= grunt.idleHeight! * 1.1);
  assert.equal(robot.idleHeight, arbutnot.idleHeight);
  assert.ok(lion.idleHeight! >= player.idleHeight! * 1.18);
  assert.ok(wolf.idleHeight! >= 275);
  assert.ok(player.idleHeight! < guard.idleHeight! * 0.9);
  for (const id of ['guard', 'robot', 'sly', 'arbutnot']) {
    assert.ok(player.idleHeight! < read(id).idleHeight!, id);
  }
});

test('new brawl characters giant, lion and wolf use their animation packs', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  type BrawlCharacter = { name?: string; hp?: number; sprite?: string; abilities?: string[] };
  const brawl = parsed.package.story.plugins?.brawl as {
    characters?: Record<string, BrawlCharacter>;
    abilities?: Record<string, unknown>;
  } | undefined;
  const characters = brawl?.characters;
  assert.ok(characters);
  const expected = [['giant', 'Гигант', 7], ['lion', 'Лев', 9], ['wolf', 'Волк', 6]] as const;
  for (const [id, name, hp] of expected) {
    const entry: BrawlCharacter | undefined = characters[id];
    assert.ok(entry, id);
    assert.equal(entry.name, name);
    assert.equal(entry.hp, hp);
    assert.equal(entry.sprite, `assets/enemies/${id}/${id}.json`);
    assert.equal(entry.abilities?.length, 2);
    for (const ability of entry.abilities ?? []) assert.ok(brawl?.abilities?.[ability], `${id}:${ability}`);
    assert.ok(entry.sprite && fs.existsSync(path.join(root, entry.sprite)));
  }
});

test('steel-rat references only existing package assets', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const refs = new Set<string>();
  const walk = (value: unknown) => {
    if (typeof value === 'string') {
      if (value.startsWith('assets/')) refs.add(value);
      return;
    }
    if (Array.isArray(value)) return value.forEach(walk);
    if (value && typeof value === 'object') return Object.values(value).forEach(walk);
  };
  walk(parsed.package.manifest);
  walk(parsed.package.story);
  for (const ref of refs) {
    assert.ok(fs.existsSync(path.join(root, ref)), `missing asset ${ref}`);
  }
});


test('Steel Rat instruction exposes the author rules scene', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const instruction = steelRatInstruction(parsed.package.story);
  assert.equal(instruction.title, 'Введение и правила');
  assert.match(instruction.text, /Гарри Гаррисон/);
});
