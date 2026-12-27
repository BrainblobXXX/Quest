import assert from 'node:assert/strict';
import test from 'node:test';
import {
  brawlPlugin,
  coinChance,
  type BrawlConfig,
  type PluginContext,
} from '../lib/core';

function makeContext(rng: () => number, overrides: Partial<PluginContext> = {}): PluginContext {
  return {
    rng,
    now: () => 1,
    counters: {},
    initialCounters: {},
    items: {},
    flags: {},
    encounters: {},
    getAssetUrl: (path) => path,
    ...overrides,
  };
}

function makeConfig(overrides: Partial<BrawlConfig> = {}): BrawlConfig {
  return {
    enemy: {
      id: 'test-enemy',
      name: 'Тестовый враг',
      hp: 6,
      intents: [{ id: 'hit', title: 'Удар', kind: 'attack', damage: 2 }],
    },
    weapon: { id: 'fists', title: 'Кулаки', damage: 2, defense: 0 },
    allowItems: false,
    winScene: 'win',
    loseScene: 'lose',
    ...overrides,
  };
}

function create(config: BrawlConfig, ctx: PluginContext) {
  const plugin = brawlPlugin;
  assert.ok(plugin.createState);
  return plugin.createState(config, ctx);
}

test('coinChance matches binomial probabilities', () => {
  assert.equal(coinChance(1, 1), 0.5);
  assert.equal(coinChance(2, 1), 0.75);
  assert.equal(coinChance(2, 2), 0.25);
  assert.equal(coinChance(3, 1), 0.875);
  assert.equal(coinChance(3, 2), 0.5);
  assert.equal(coinChance(3, 3), 0.125);
  assert.equal(coinChance(1, 2), 0);
});

test('brawl starts with a visible enemy intent and view layout', () => {
  const state = create(makeConfig(), makeContext(() => 0));
  assert.equal(state.round, 1);
  assert.equal(state.heroHp, 8);
  assert.equal(state.anger, 2);
  assert.equal(state.intent?.title, 'Удар');
  const view = brawlPlugin.view?.(state);
  assert.ok(view);
  assert.equal(view.presentation, 'brawl');
  const node = view.body[0];
  assert.equal(node.type, 'activity');
  if (node.type !== 'activity') return;
  assert.equal(node.presentation, 'brawl');
  assert.ok(node.layout.status.some((item) => item.label.includes('НАМЕРЕНИЕ')));
  assert.ok(node.layout.actions.some((action) => action.action === 'hit'));
  assert.ok(node.layout.actions.some((action) => action.action === 'dodge'));
  assert.equal(node.layout.stage?.state, 'passive');
  assert.equal(node.layout.stage?.secondary?.state, 'passive');
  assert.equal(node.layout.stage?.secondary?.asset, 'assets/enemies/player/player.json');
});

test('hit is deterministic and enemy acts after surviving', () => {
  const ctx = makeContext(() => 0);
  const state = create(makeConfig({ enemy: { id: 'e', name: 'Враг', hp: 5, intents: [{ id: 'hit', title: 'Удар', kind: 'attack', damage: 2 }] }, weapon: { id: 'f', title: 'Кулаки', damage: 2, defense: 0 } }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'hit' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.enemy.hp, 3);
  assert.equal(result.state.heroHp, 6);
  assert.equal(result.state.heroVisual, 'attack');
  assert.equal(result.state.enemyVisual, 'attack');
});

test('block reduces incoming damage by 1 + defense', () => {
  const ctx = makeContext(() => 0);
  const state = create(makeConfig({
    enemy: { id: 'e', name: 'Враг', hp: 6, intents: [{ id: 'swing', title: 'Замах', kind: 'attack', damage: 4 }] },
    weapon: { id: 'sword', title: 'Меч', damage: 2, defense: 1 },
  }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'block' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.heroHp, 6);
  assert.equal(result.state.heroVisual, 'block');
  assert.equal(result.state.enemyVisual, 'attack');
  assert.ok(result.state.log.some((line) => line.includes('закрываешься')));
});

test('dodge succeeds on heads and avoids enemy action', () => {
  const ctx = makeContext(() => 0.1);
  const state = create(makeConfig({ enemy: { id: 'e', name: 'Враг', hp: 6, intents: [{ id: 'swing', title: 'Замах', kind: 'attack', damage: 4 }] } }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'dodge' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.heroHp, 8);
  assert.ok(result.state.log.some((line) => line.includes('уклоняешься')));
});

test('dodge fails on tails and takes full damage', () => {
  const ctx = makeContext(() => 0.9);
  const state = create(makeConfig({ enemy: { id: 'e', name: 'Враг', hp: 6, intents: [{ id: 'swing', title: 'Замах', kind: 'attack', damage: 4 }] } }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'dodge' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.heroHp, 4);
});

test('dodge with anger spends one token and rolls two coins', () => {
  const ctx = makeContext(() => 0.1);
  const state = create(makeConfig(), ctx);
  const result = brawlPlugin.reduce(state, { type: 'dodge-boost' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.anger, 1);
  assert.equal(result.state.lastCheck?.coins, 2);
  assert.equal(result.state.lastCheck?.success, true);
});

test('trick cancels the intent and can deal one damage for anger', () => {
  const ctx = makeContext(() => 0.1);
  const state = create(makeConfig(), ctx);
  const result = brawlPlugin.reduce(state, { type: 'trick' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.anger, 1);
  assert.equal(result.state.enemy.hp, 5);
  assert.equal(result.state.heroHp, 8);
});

test('trick on tails still cancels the intent but deals no damage', () => {
  const ctx = makeContext(() => 0.9);
  const state = create(makeConfig(), ctx);
  const result = brawlPlugin.reduce(state, { type: 'trick' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.anger, 1);
  assert.equal(result.state.enemy.hp, 6);
  assert.equal(result.state.heroHp, 8);
});

test('victory completes the activity with goto winScene', () => {
  const ctx = makeContext(() => 0);
  const state = create(makeConfig({ enemy: { id: 'e', name: 'Враг', hp: 1, intents: [{ id: 'hit', title: 'Удар', kind: 'attack', damage: 2 }] } }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'hit' }, ctx);
  assert.equal(result.status, 'completed');
  assert.equal(result.outcome && (result.outcome as { result: string }).result, 'win');
  assert.equal(result.state.enemyVisual, 'death');
  assert.deepEqual(result.effects.at(-1), { type: 'goto', scene: 'win' });
});

test('defeat completes the activity with goto loseScene', () => {
  const ctx = makeContext(() => 0.9);
  const state = create(makeConfig({
    heroHp: 2,
    enemy: { id: 'e', name: 'Враг', hp: 6, intents: [{ id: 'swing', title: 'Замах', kind: 'attack', damage: 4 }] },
  }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'dodge' }, ctx);
  assert.equal(result.status, 'completed');
  assert.equal((result.outcome as { result: string }).result, 'lose');
  assert.equal(result.state.heroVisual, 'death');
  assert.deepEqual(result.effects.at(-1), { type: 'goto', scene: 'lose' });
});

test('items are available only when allowed; smoke stuns and is consumed', () => {
  const ctx = makeContext(() => 0.1, {
    items: {
      smoke_grenade: { count: 2 },
      sleep_grenade: { count: 1 },
      medkit: { count: 1 },
    },
    counters: { belt_charges: 2 },
  });
  const state = create(makeConfig({ allowItems: true }), ctx);
  assert.equal(state.items.smoke, 2);
  assert.equal(state.items.belt, 2);
  const view = brawlPlugin.view?.(state);
  assert.ok(view);
  const node = view.body[0];
  assert.equal(node.type, 'activity');
  if (node.type !== 'activity') return;
  assert.ok(node.layout.actions.some((action) => action.action === 'item:smoke'));
  assert.ok(node.layout.actions.some((action) => action.action === 'item:sleep'));
  assert.ok(node.layout.actions.some((action) => action.action === 'item:belt'));
  assert.ok(node.layout.actions.some((action) => action.action === 'item:medkit'));

  const smoke = brawlPlugin.reduce(state, { type: 'item:smoke' }, ctx);
  assert.equal(smoke.status, 'active');
  assert.equal(smoke.state.heroHp, 8);
  assert.equal(smoke.state.enemy.hp, 6);
  assert.equal(smoke.state.items.smoke, 1);
  assert.deepEqual(smoke.effects[0], { type: 'add_item', id: 'smoke_grenade', count: -1 });

  const smokeOff = create(makeConfig({ allowItems: false }), ctx);
  const skipped = brawlPlugin.reduce(smokeOff, { type: 'item:smoke' }, ctx);
  assert.equal(skipped.status, 'active');
  assert.equal(skipped.effects.length, 0);
  assert.equal(skipped.state.items.smoke, 0);
});

test('sleep grenade wins against an ordinary enemy, without a coin flip', () => {
  const ctx = makeContext(() => 0.9, { items: { sleep_grenade: { count: 1 } } });
  const state = create(makeConfig({ allowItems: true }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'item:sleep' }, ctx);
  assert.equal(result.status, 'completed');
  assert.equal((result.outcome as { result: string }).result, 'win');
  assert.equal(result.state.items.sleep, 0);
  assert.equal(result.state.lastCheck, undefined);
  assert.deepEqual(result.effects.at(-1), { type: 'goto', scene: 'win' });
});

test('sleep grenade fails against a gas-immune enemy and gives the enemy a turn', () => {
  const ctx = makeContext(() => 0.9, {
    items: { sleep_grenade: { count: 1 } },
  });
  const state = create(makeConfig({
    allowItems: true,
    enemy: {
      id: 'immune',
      name: 'Иммунный',
      hp: 6,
      intents: [{ id: 'hit', title: 'Удар', kind: 'attack', damage: 2 }],
      traits: { gasImmune: true },
    },
  }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'item:sleep' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.heroHp, 6);
  assert.equal(result.state.items.sleep, 0);
  assert.ok(result.state.log.some((line) => line.includes('не действует')));
});

test('custom fail outcome consumes the grenade and gives the enemy a turn', () => {
  const ctx = makeContext(() => 0.9, {
    items: { smoke_grenade: { count: 1 } },
  });
  const state = create(makeConfig({
    allowItems: true,
    grenadeOutcomes: { smoke_grenade: { result: 'fail', message: 'Дым рассеивается без пользы.' } },
  }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'item:smoke' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.heroHp, 6);
  assert.equal(result.state.items.smoke, 0);
  assert.deepEqual(result.effects[0], { type: 'add_item', id: 'smoke_grenade', count: -1 });
  assert.ok(result.state.log.some((line) => line.includes('без пользы')));
});

test('custom scene outcome completes the fight and goes to the escape scene', () => {
  const ctx = makeContext(() => 0.1, {
    items: { smoke_grenade: { count: 1 } },
  });
  const state = create(makeConfig({
    allowItems: true,
    grenadeOutcomes: { smoke_grenade: { result: 'scene', scene: 'escape', message: 'Ты уходишь в дыму.' } },
  }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'item:smoke' }, ctx);
  assert.equal(result.status, 'completed');
  assert.equal((result.outcome as { result: string }).result, 'scene');
  assert.deepEqual(result.effects.at(-1), { type: 'goto', scene: 'escape' });
});

test('itemIds restricts which items are available', () => {
  const ctx = makeContext(() => 0.1, {
    items: { smoke_grenade: { count: 1 }, sleep_grenade: { count: 1 } },
  });
  const state = create(makeConfig({ allowItems: true, itemIds: ['sleep_grenade'] }), ctx);
  const view = brawlPlugin.view?.(state);
  assert.ok(view);
  const node = view.body[0];
  assert.equal(node.type, 'activity');
  if (node.type !== 'activity') return;
  assert.ok(!node.layout.actions.some((action) => action.action === 'item:smoke'));
  assert.ok(node.layout.actions.some((action) => action.action === 'item:sleep'));

  const smoke = brawlPlugin.reduce(state, { type: 'item:smoke' }, ctx);
  assert.equal(smoke.status, 'active');
  assert.equal(smoke.effects.length, 0);
  assert.equal(smoke.state.items.smoke, 1);

  const sleep = brawlPlugin.reduce(state, { type: 'item:sleep' }, ctx);
  assert.equal(sleep.status, 'completed');
});

test('enemy traits: armor and counterattack', () => {
  const armored = create(makeConfig({
    enemy: {
      id: 'robot',
      name: 'Робот',
      hp: 8,
      intents: [{ id: 'hit', title: 'Удар', kind: 'attack', damage: 2 }],
      traits: { armor: 2 },
    },
  }), makeContext(() => 0.9));
  const hit = brawlPlugin.reduce(armored, { type: 'hit' }, makeContext(() => 0.9));
  assert.equal(hit.state.enemy.hp, 8);

  const counterCtx = makeContext(() => 0.1);
  const counterState = create(makeConfig({
    enemy: {
      id: 'betsy',
      name: 'Бетси',
      hp: 6,
      intents: [{ id: 'karate', title: 'Каратэ', kind: 'attack', damage: 3 }],
      traits: { counterOnDodge: 1 },
    },
  }), counterCtx);
  const dodged = brawlPlugin.reduce(counterState, { type: 'dodge' }, counterCtx);
  assert.equal(dodged.state.heroHp, 7);
});
