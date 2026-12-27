import fs from 'node:fs';
import { parsePackageYaml } from '../lib/core/package';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createBuiltinRegistry } from '../lib/core/plugins';
import { tacticalPlugin } from '../lib/core/plugins/tactical';
import { hexDistance, hexPath, reachableHexes } from '../lib/core/hex';

test('all magik-battle spells use vector assets', () => {
  const parsed = parsePackageYaml(
    fs.readFileSync('games/magik-battle/game.yaml', 'utf8'),
    fs.readFileSync('games/magik-battle/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  const spells = (parsed.package.story.scenes.training.activity?.config as {
    spells?: { icon?: string; projectile?: string }[];
  } | undefined)?.spells ?? [];
  assert.ok(spells.length > 0);
  for (const spell of spells) {
    for (const asset of [spell.icon, spell.projectile]) {
      assert.ok(asset && asset.endsWith('.svg'), `spell asset must be svg: ${asset}`);
      assert.equal(fs.existsSync(`games/magik-battle/${asset}`), true, `missing ${asset}`);
    }
  }
});

test('magik-battle has its own mystical theme and tactical layout is present', () => {
  const parsed = parsePackageYaml(
    fs.readFileSync('games/magik-battle/game.yaml', 'utf8'),
    fs.readFileSync('games/magik-battle/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  assert.equal(parsed.package.story.theme, 'magik-battle');
  assert.equal(parsed.package.story.scenes.training.activity?.config?.width, 36);
  assert.equal(parsed.package.story.scenes.training.activity?.config?.height, 8);
  assert.equal(fs.existsSync('games/magik-battle/theme.css'), true);
  const css = fs.readFileSync('games/magik-battle/theme.css', 'utf8');
  assert.match(css, /data-book-theme="magik-battle"/);
  assert.match(css, /tactical-panel \.combat-layout-with-visual/);
  assert.match(css, /order: -1/);
});

test('hex distance and reachable area on a 10x10 board', () => {
  assert.equal(hexDistance({ q: 4, r: 4 }, { q: 7, r: 3 }), 3);
  assert.equal(hexPath({ q: 4, r: 4 }, { q: 6, r: 5 }).length, 3);
  assert.equal(reachableHexes({ q: 4, r: 4 }, 10, 10, 4).length, 60);
});

test('tactical plugin is registered', () => {
  const registry = createBuiltinRegistry();
  assert.equal(registry.get('tactical')?.manifest.presentation, 'tactical');
});

test('tactical move consumes steps and returns a tactical view', () => {
  const state = tacticalPlugin.createState!({ width: 10, height: 10, start: { q: 4, r: 4 }, movesPerTurn: 4 }, {} as never);
  const result = tacticalPlugin.reduce(state, { type: 'move:5:4' }, {} as never);
  assert.equal(result.status, 'active');
  assert.equal(result.state.q, 5);
  assert.equal(result.state.r, 4);
  assert.equal(result.state.movesLeft, 3);
  const view = tacticalPlugin.view?.(result.state);
  assert.equal(view?.body[0]?.type, 'tactical');
  if (view?.body[0]?.type === 'tactical') {
    assert.equal(view.body[0].width, 10);
    assert.equal(view.body[0].height, 10);
    assert.ok(view.body[0].reachable.length > 0);
  }
});

test('tactical cast flow: spell -> target -> cast -> flight -> move', () => {
  const config = {
    width: 10,
    height: 10,
    start: { q: 4, r: 4 },
    movesPerTurn: 4,
    spells: [{ id: 'fireball', title: 'ОГНЕННЫЙ ШАР', range: 5 }],
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  assert.equal(state.phase, 'select-spell');
  state = tacticalPlugin.reduce(state, { type: 'select-spell:fireball' }, {} as never).state;
  assert.equal(state.phase, 'select-target');
  state = tacticalPlugin.reduce(state, { type: 'cast:7:4' }, {} as never).state;
  assert.equal(state.phase, 'casting');
  assert.deepEqual(state.castTarget, { q: 7, r: 4 });
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  assert.equal(state.phase, 'spell-flying');
  state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  assert.equal(state.phase, 'move');
  assert.equal(state.castTarget, undefined);
});


test('stone wall remains on the board after the spell finishes', () => {
  const config = {
    width: 10,
    height: 10,
    start: { q: 4, r: 4 },
    movesPerTurn: 4,
    spells: [{ id: 'stonewall', title: 'КАМЕННАЯ СТЕНА', range: 4, visual: 'wall' as const }],
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:stonewall' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:6:4' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  assert.deepEqual(state.walls, [{ q: 6, r: 4 }]);
  state = tacticalPlugin.reduce(state, { type: 'end-turn' }, {} as never).state;
  assert.deepEqual(state.walls, [{ q: 6, r: 4 }]);
  const view = tacticalPlugin.view?.(state);
  if (view?.body[0]?.type === 'tactical') assert.deepEqual(view.body[0].walls, [{ q: 6, r: 4 }]);
});


test('another spell destroys a stone wall', () => {
  const config = {
    width: 10,
    height: 10,
    start: { q: 4, r: 4 },
    movesPerTurn: 4,
    spells: [
      { id: 'fireball', title: 'ОГНЕННЫЙ ШАР', range: 5, visual: 'projectile' as const },
      { id: 'stonewall', title: 'КАМЕННАЯ СТЕНА', range: 4, visual: 'wall' as const },
    ],
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:stonewall' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:6:4' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  assert.deepEqual(state.walls, [{ q: 6, r: 4 }]);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:fireball' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:6:4' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  assert.deepEqual(state.walls, []);
  assert.ok(state.log.some((line) => line.includes('разрушена')));
});


test('shield is cast on the mage and lasts three turns', () => {
  const config = {
    width: 10,
    height: 10,
    start: { q: 4, r: 4 },
    spells: [{ id: 'air_shield', title: 'ВОЗДУШНЫЙ ЩИТ', range: 0, visual: 'shield' as const, target: 'self' as const, turns: 3 }],
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:air_shield' }, {} as never).state;
  assert.equal(state.phase, 'casting');
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  assert.equal(state.phase, 'move');
  assert.equal(state.shield?.turnsLeft, 3);
  state = tacticalPlugin.reduce(state, { type: 'end-turn' }, {} as never).state;
  assert.equal(state.shield?.turnsLeft, 2);
  state = tacticalPlugin.reduce(state, { type: 'end-turn' }, {} as never).state;
  assert.equal(state.shield?.turnsLeft, 1);
  state = tacticalPlugin.reduce(state, { type: 'end-turn' }, {} as never).state;
  assert.equal(state.shield, undefined);
});

test('wall spells keep their own asset', () => {
  const config = {
    width: 10,
    height: 10,
    start: { q: 4, r: 4 },
    spells: [{ id: 'iceberg', title: 'ЛЕДЯНАЯ СТЕНА', range: 4, visual: 'wall' as const, projectile: 'assets/vector/iceberg.svg' }],
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:iceberg' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:6:4' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  assert.equal(state.walls[0]?.asset, 'assets/vector/iceberg.svg');
});


test('mage faces movement and cast direction', () => {
  const config = { width: 10, height: 10, start: { q: 4, r: 4 }, movesPerTurn: 4, spells: [{ id: 'fireball', title: 'ОГНЕННЫЙ ШАР', range: 5 }] };
  let state = tacticalPlugin.createState!(config, {} as never);
  assert.equal(state.facing, 'right');
  state = tacticalPlugin.reduce(state, { type: 'move:2:4' }, {} as never).state;
  assert.equal(state.facing, 'left');
  state = tacticalPlugin.reduce(state, { type: 'move:6:4' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:fireball' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:2:4' }, {} as never).state;
  assert.equal(state.facing, 'left');
});


test('zombie chases the mage one hex per turn', () => {
  const config = {
    width: 10,
    height: 10,
    start: { q: 4, r: 4 },
    movesPerTurn: 4,
    enemy: { name: 'ЗОМБИ', hp: 5, start: { q: 8, r: 7 } },
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  const before = state.enemy!;
  const distanceBefore = hexDistance(before, { q: state.q, r: state.r });
  state = tacticalPlugin.reduce(state, { type: 'end-turn' }, {} as never).state;
  const after = state.enemy!;
  const distanceAfter = hexDistance(after, { q: state.q, r: state.r });
  assert.ok(distanceAfter < distanceBefore);
  assert.equal(hexDistance(after, before), 1);
});

test('fireball damages the zombie, kills it and leaves a corpse', () => {
  const config = {
    width: 10,
    height: 10,
    start: { q: 4, r: 4 },
    spells: [{ id: 'fireball', title: 'ОГНЕННЫЙ ШАР', range: 5, damage: 1 }],
    enemy: { name: 'ЗОМБИ', hp: 2, start: { q: 6, r: 4 } },
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  for (let hit = 0; hit < 2; hit += 1) {
    state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
    state = tacticalPlugin.reduce(state, { type: 'select-spell:fireball' }, {} as never).state;
    state = tacticalPlugin.reduce(state, { type: 'cast:6:4' }, {} as never).state;
    state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
    state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  }
  assert.equal(state.enemy, undefined);
  assert.deepEqual(state.corpses, [{ q: 6, r: 4 }]);
  assert.equal(state.phase, 'move');
});

test('tactical rejection and end turn', () => {
  const state = tacticalPlugin.createState!({ width: 10, height: 10, start: { q: 0, r: 0 }, movesPerTurn: 1 }, {} as never);
  const rejected = tacticalPlugin.reduce(state, { type: 'move:9:9' }, {} as never);
  assert.equal(rejected.state.q, 0);
  assert.equal(rejected.state.r, 0);
  const ended = tacticalPlugin.reduce(state, { type: 'end-turn' }, {} as never);
  assert.equal(ended.state.turn, 2);
  assert.equal(ended.state.movesLeft, 1);
});

test('enemy attacks hero HP and armor reduces elemental damage', () => {
  const ctx = { counters: { health: 70, armor_fire: 2 } } as never;
  const config = {
    width: 8,
    height: 6,
    start: { q: 2, r: 2 },
    movesPerTurn: 3,
    spells: [{ id: 'fireball', title: 'ОГНЕННЫЙ ШАР', range: 5, damage: 3, element: 'fire' as const }],
    hero: { hp: 100, maxHp: 100, hpCounter: 'health', armorCounters: { fire: 'armor_fire' } },
    enemy: { name: 'ОГНЕННЫЙ БЕС', hp: 10, start: { q: 3, r: 2 }, attack: 6, attackRange: 2, element: 'fire' as const },
  };
  let state = tacticalPlugin.createState!(config, ctx);
  assert.equal(state.heroHp, 70);
  assert.equal(state.heroMaxHp, 100);
  const result = tacticalPlugin.reduce(state, { type: 'end-turn' }, ctx);
  assert.equal(result.state.heroHp, 66);
  assert.ok(result.effects.some((effect) => effect.type === 'set_counter' && effect.id === 'health' && effect.value === 66));
  const view = tacticalPlugin.view?.(result.state);
  if (view?.body[0]?.type === 'tactical') {
    assert.equal(view.body[0].heroHp, 66);
    assert.equal(view.body[0].enemy?.element, 'fire');
  }
});

test('elemental resistance halves or blocks spell damage', () => {
  const config = {
    width: 8,
    height: 6,
    start: { q: 2, r: 2 },
    movesPerTurn: 3,
    spells: [
      { id: 'water', title: 'ЛЕДЯНАЯ СТРЕЛА', range: 5, damage: 5, element: 'water' as const },
      { id: 'air', title: 'ВОЗДУШНЫЙ КУЛАК', range: 5, damage: 5, element: 'air' as const },
    ],
    enemy: { name: 'ГОЛЕМ', hp: 10, start: { q: 4, r: 2 }, resistances: { water: 0.5, air: 0 } },
  };
  let state = tacticalPlugin.createState!(config, {} as never);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:water' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:4:2' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  assert.equal(state.enemy?.hp, 8);
  assert.ok(state.log.some((line) => line.includes('половина урона')));
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:air' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:4:2' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, {} as never).state;
  state = tacticalPlugin.reduce(state, { type: 'spell-done' }, {} as never).state;
  assert.equal(state.enemy?.hp, 8);
  assert.ok(state.log.some((line) => line.includes('иммунитет')));
});

test('spellEndsTurn lets the enemy answer after a cast', () => {
  const ctx = { counters: { health: 100 } } as never;
  const config = {
    width: 8,
    height: 6,
    start: { q: 2, r: 2 },
    movesPerTurn: 3,
    spellEndsTurn: true,
    spells: [{ id: 'fireball', title: 'ОГНЕННЫЙ ШАР', range: 5, damage: 3, element: 'fire' as const }],
    hero: { hp: 100, maxHp: 100, hpCounter: 'health' },
    enemy: { name: 'БЕС', hp: 10, start: { q: 4, r: 2 }, attack: 4, attackRange: 5, element: 'fire' as const },
  };
  let state = tacticalPlugin.createState!(config, ctx);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, ctx).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:fireball' }, ctx).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:4:2' }, ctx).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, ctx).state;
  const result = tacticalPlugin.reduce(state, { type: 'spell-done' }, ctx);
  assert.equal(result.state.turn, 2);
  assert.equal(result.state.enemy?.hp, 7);
  assert.equal(result.state.heroHp, 96);
});

test('win and lose scenes complete the activity and follow the story', () => {
  const ctx = { counters: { health: 5 } } as never;
  const loseConfig = {
    width: 8,
    height: 6,
    start: { q: 2, r: 2 },
    hero: { hp: 5, maxHp: 100, hpCounter: 'health' },
    enemy: { name: 'БОСС', hp: 10, start: { q: 3, r: 2 }, attack: 10, attackRange: 2, element: 'earth' as const },
    loseScene: 'defeat',
  };
  const loseState = tacticalPlugin.createState!(loseConfig, ctx);
  const lost = tacticalPlugin.reduce(loseState, { type: 'end-turn' }, ctx);
  assert.equal(lost.status, 'completed');
  assert.equal(lost.state.finished, true);
  assert.ok(lost.effects.some((effect) => effect.type === 'goto' && effect.scene === 'defeat'));

  const winConfig = {
    width: 8,
    height: 6,
    start: { q: 2, r: 2 },
    spells: [{ id: 'fireball', title: 'ОГНЕННЫЙ ШАР', range: 5, damage: 5, element: 'fire' as const }],
    hero: { hp: 100, maxHp: 100, hpCounter: 'health' },
    enemy: { name: 'БОСС', hp: 3, start: { q: 4, r: 2 }, attack: 10, attackRange: 2, element: 'fire' as const },
    winScene: 'reward',
  };
  let state = tacticalPlugin.createState!(winConfig, ctx);
  state = tacticalPlugin.reduce(state, { type: 'cast-menu' }, ctx).state;
  state = tacticalPlugin.reduce(state, { type: 'select-spell:fireball' }, ctx).state;
  state = tacticalPlugin.reduce(state, { type: 'cast:4:2' }, ctx).state;
  state = tacticalPlugin.reduce(state, { type: 'cast-done' }, ctx).state;
  const won = tacticalPlugin.reduce(state, { type: 'spell-done' }, ctx);
  assert.equal(won.status, 'completed');
  assert.ok(won.effects.some((effect) => effect.type === 'goto' && effect.scene === 'reward'));
});
