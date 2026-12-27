import assert from 'node:assert/strict';
import test from 'node:test';
import {
  brawlPlugin,
  type BrawlConfig,
  type BrawlParticipant,
  type BrawlState,
  type PluginContext,
} from '../lib/core';

function seqRng(values: number[], fallback = 0.9): () => number {
  let index = 0;
  return () => values[index++] ?? fallback;
}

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
    party: ['player'],
    enemies: ['enemy'],
    abilities: {
      punch: { title: 'Punch', damage: 1, debuff: 'weak' },
      heavy: { title: 'Heavy', damage: 2, debuff: 'weak' },
      stun: { title: 'Stun', damage: 1, debuff: 'stun' },
      bleed: { title: 'Bleed', damage: 1, debuff: 'bleed' },
      vuln: { title: 'Vuln', damage: 1, debuff: 'vulnerable' },
      enemyHit: { title: 'Enemy Hit', damage: 1, debuff: 'weak' },
      enemyStun: { title: 'Enemy Stun', damage: 1, debuff: 'stun' },
    },
    characters: {
      player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['punch', 'heavy'] },
      enemy: { name: 'Enemy', hp: 3, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
    debuffs: {
      bleed: { title: 'Bleed' },
      stun: { title: 'Stun' },
      weak: { title: 'Weak' },
      vulnerable: { title: 'Vulnerable' },
    },
    items: [
      { id: 'smoke', itemId: 'smoke_grenade', title: 'Smoke', shortTitle: 'SMOKE', kind: 'smoke' },
      { id: 'sleep', itemId: 'sleep_grenade', title: 'Sleep', shortTitle: 'SLEEP', kind: 'sleep' },
      { id: 'belt', itemId: 'invisible_belt', counterId: 'belt_charges', title: 'Belt', shortTitle: 'BELT', kind: 'belt' },
      { id: 'medkit', itemId: 'medkit', title: 'Medkit', shortTitle: 'MEDKIT', kind: 'heal', heal: 1 },
    ],
    allowItems: false,
    finishDelayMs: 0,
    winScene: 'win',
    loseScene: 'lose',
    ...overrides,
  };
}

function create(config: BrawlConfig, ctx: PluginContext) {
  assert.ok(brawlPlugin.createState);
  return brawlPlugin.createState(config, ctx);
}

function participant(state: BrawlState, side: 'party' | 'enemies'): BrawlParticipant {
  const found = state.participants.find((item) => item.side === side);
  assert.ok(found, side);
  return found;
}

function withStatus(state: BrawlState, side: 'party' | 'enemies', status: 'weak' | 'vulnerable' | 'invisible'): BrawlState {
  return {
    ...state,
    participants: state.participants.map((item) => (
      item.side === side ? { ...item, statuses: { ...item.statuses, [status]: true } } : item
    )),
  };
}

test('brawl starts with party, enemies, 3 HP each and ability actions', () => {
  const state = create(makeConfig(), makeContext(() => 0.1));
  assert.equal(participant(state, 'party').hp, 3);
  assert.equal(participant(state, 'enemies').hp, 3);
  assert.equal(state.order.length, 2);
  assert.equal(state.round, 1);
  const view = brawlPlugin.view?.(state);
  assert.ok(view);
  assert.equal(view.presentation, 'brawl');
  const node = view.body[0];
  assert.equal(node.type, 'activity');
  if (node.type !== 'activity') return;
  assert.equal(node.layout.actions.filter((action) => action.action?.startsWith('ability|')).length, 2);
  assert.equal(node.layout.stage?.fps, 1.5);
  assert.equal(node.layout.stage?.secondary?.fps, 1.5);
  assert.equal(node.layout.stage?.asset, 'player.json');
  assert.equal(node.layout.stage?.secondary?.asset, 'enemy.json');
  assert.equal(node.layout.stage?.mirror, false);
  assert.equal(node.layout.stage?.secondary?.mirror, true);
  assert.equal(node.layout.stage?.team?.party?.length, 1);
  assert.equal(node.layout.stage?.team?.enemies?.length, 1);
  assert.equal(node.layout.stage?.team?.enemies?.[0]?.mirror, true);
});

test('lower HP acts first and order is fixed for the round', () => {
  const config = makeConfig({
    characters: {
      player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['punch', 'heavy'] },
      enemy: { name: 'Enemy', hp: 2, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
  });
  const state = create(config, makeContext(() => 0.9));
  assert.equal(state.order[0], 'enemies:0:enemy');
  assert.equal(state.order[1], 'party:0:player');
  assert.equal(state.round, 1);
});

test('hit check is 3 coins and hit applies damage and debuff', () => {
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1, 0.1]));
  const state = create(makeConfig(), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'action');
  assert.equal(participant(result.state, 'enemies').hp, 3);
  assert.ok(result.state.log.some((line) => line.includes('3/3 heads')));
  const continued = brawlPlugin.reduce(result.state, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 2);
  assert.ok(continued.state.log.some((line) => line.includes('Weak')));
});

test('blocked attack does not deal damage or apply a debuff', () => {
  const ctx = makeContext(seqRng([0.1]));
  const state = create(makeConfig(), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'action');
  assert.equal(result.state.lastCheck?.heads, 0);
  const continued = brawlPlugin.reduce(result.state, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 3);
  assert.equal(after.statuses.weak, undefined);
});

test('attack and block are paused and play at actionFps', () => {
  const ctx = makeContext(seqRng([0.1, 0.9, 0.9, 0.9]));
  const state = create(makeConfig({ idleFps: 1.5, actionFps: 2, actionDelayMs: 2500 }), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'action');
  assert.equal(participant(result.state, 'enemies').visual, 'block');
  const view = brawlPlugin.view?.(result.state);
  assert.ok(view);
  const node = view.body[0];
  assert.equal(node.type, 'activity');
  if (node.type !== 'activity') return;
  assert.equal(node.layout.actions.length, 0);
  assert.equal(node.layout.stage?.fps, 2);
  assert.equal(node.layout.stage?.secondary?.fps, 2);
  assert.ok(view.body.some((item) => item.type === 'auto' && item.action === 'continue' && item.delayMs === 2500));
});

test('lethal attack shows animation first and applies death/finish after continue', () => {
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1, 0.1]));
  const state = create(makeConfig({
    characters: {
      player: { name: 'Player', hp: 1, sprite: 'player.json', abilities: ['heavy', 'punch'] },
      enemy: { name: 'Enemy', hp: 2, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
  }), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|heavy|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'action');
  assert.equal(result.state.finish, undefined);
  assert.equal(participant(result.state, 'enemies').hp, 2);
  const continued = brawlPlugin.reduce(result.state, { type: 'continue' }, ctx);
  assert.equal(participant(continued.state, 'enemies').hp, 0);
  assert.equal(participant(continued.state, 'enemies').visual, 'death');
  assert.equal(continued.state.finish?.result, 'win');
});

test('weak reduces the next attack damage', () => {
  let state = create(makeConfig(), makeContext(() => 0.1));
  const enemy = participant(state, 'enemies');
  state = withStatus(state, 'party', 'weak');
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1]));
  const result = brawlPlugin.reduce(
    state,
    { type: `ability|heavy|${enemy.id}` },
    ctx,
  );
  assert.equal(participant(result.state, 'enemies').hp, 3);
  const continued = brawlPlugin.reduce(result.state, { type: 'continue' }, ctx);
  assert.equal(participant(continued.state, 'enemies').hp, 2);
  assert.equal(participant(continued.state, 'party').statuses.weak, false);
});

test('stun skips the target turn and is then removed', () => {
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1, 0.1]));
  const state = create(makeConfig({
    characters: {
      player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['stun', 'punch'] },
      enemy: { name: 'Enemy', hp: 3, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
  }), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|stun|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'action');
  assert.equal(participant(result.state, 'enemies').statuses.stun, undefined);
  const continued = brawlPlugin.reduce(result.state, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 2);
  assert.equal(after.statuses.stun, false);
  assert.ok(continued.state.log.some((line) => line.toLowerCase().includes('stunned')));
  assert.equal(continued.state.round, 2);
});

test('bleed deals 1 damage at the start of the target turn', () => {
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1, 0.1]));
  const state = create(makeConfig({
    characters: {
      player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['bleed', 'punch'] },
      enemy: { name: 'Enemy', hp: 3, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
  }), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|bleed|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'action');
  const continued = brawlPlugin.reduce(result.state, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 1);
  assert.equal(after.statuses.bleed, false);
});

test('vulnerable skips the block check and is consumed', () => {
  let state = create(makeConfig(), makeContext(() => 0.1));
  state = withStatus(state, 'enemies', 'vulnerable');
  const enemy = participant(state, 'enemies');
  const ctx = makeContext(() => 0.9);
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  const continued = brawlPlugin.reduce(result.state, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 2);
  assert.equal(after.statuses.vulnerable, false);
});

test('item is a free action once per turn; smoke stuns and is consumed', () => {
  const ctx = makeContext(() => 0.1, {
    items: { smoke_grenade: { count: 2 }, medkit: { count: 1 } },
    counters: { belt_charges: 2 },
  });
  const state = create(makeConfig({ allowItems: true }), ctx);
  const enemy = participant(state, 'enemies');
  assert.equal(state.items.smoke, 2);

  const first = brawlPlugin.reduce(state, { type: `item|smoke|${enemy.id}` }, ctx);
  assert.equal(participant(first.state, 'enemies').statuses.stun, true);
  assert.equal(first.state.itemUsed, true);
  assert.equal(first.state.items.smoke, 1);
  assert.deepEqual(first.effects[0], { type: 'add_item', id: 'smoke_grenade', count: -1 });
  const afterItemView = brawlPlugin.view?.(first.state);
  assert.ok(afterItemView);
  const node = afterItemView.body[0];
  assert.equal(node.type, 'activity');
  if (node.type !== 'activity') return;
  assert.ok(node.layout.actions.some((action) => action.action?.startsWith('ability|')));
  assert.ok(!node.layout.actions.some((action) => action.action?.startsWith('item|')));

  const second = brawlPlugin.reduce(first.state, { type: `item|medkit` }, ctx);
  assert.equal(second.state.items.smoke, 1);
  assert.equal(second.effects.length, 0);
});

test('medkit heals 1 HP and consumes the item', () => {
  const ctx = makeContext(() => 0.1, { items: { medkit: { count: 1 } } });
  let state = create(makeConfig({ allowItems: true }), ctx);
  state = {
    ...state,
    participants: state.participants.map((item) => (
      item.side === 'party' ? { ...item, hp: 1 } : item
    )),
  };
  const result = brawlPlugin.reduce(state, { type: 'item|medkit' }, ctx);
  assert.equal(participant(result.state, 'party').hp, 2);
  assert.equal(result.state.items.medkit, 0);
});

test('belt clears debuffs and blocks the next hit', () => {
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1, 0.1]), {
    counters: { belt_charges: 1 },
  });
  let state = create(makeConfig({ allowItems: true }), ctx);
  state = {
    ...state,
    participants: state.participants.map((item) => (
      item.side === 'party' ? { ...item, statuses: { weak: true, bleed: true } } : item
    )),
  };
  const enemy = participant(state, 'enemies');
  const belt = brawlPlugin.reduce(state, { type: 'item|belt' }, ctx);
  assert.equal(participant(belt.state, 'party').statuses.invisible, true);
  assert.equal(participant(belt.state, 'party').statuses.weak, false);
  const attacked = brawlPlugin.reduce(belt.state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(attacked.state.pause, 'action');
  const committed = brawlPlugin.reduce(attacked.state, { type: 'continue' }, ctx);
  assert.equal(committed.state.pause, 'action');
  const continued = brawlPlugin.reduce(committed.state, { type: 'continue' }, ctx);
  assert.equal(participant(continued.state, 'party').hp, 3);
  assert.equal(participant(continued.state, 'party').statuses.invisible, false);
  assert.ok(continued.state.log.some((line) => line.toLowerCase().includes('blocks')));
});

test('sleep item default wins and uses the finishing pause', () => {
  const ctx = makeContext(() => 0.1, { items: { sleep_grenade: { count: 1 } } });
  const state = create(makeConfig({ allowItems: true, finishDelayMs: 1500 }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'item|sleep' }, ctx);
  assert.equal(result.status, 'active');
  assert.equal(result.state.finish?.result, 'win');
  assert.equal(result.state.done, undefined);
  const view = brawlPlugin.view?.(result.state);
  assert.ok(view);
  assert.ok(view.body.some((node) => node.type === 'auto' && node.action === 'finish' && node.delayMs === 1500));
  const done = brawlPlugin.reduce(result.state, { type: 'finish' }, ctx);
  assert.equal(done.status, 'completed');
  assert.deepEqual(done.effects.at(-1), { type: 'goto', scene: 'win' });
});

test('custom fail outcome consumes item without applying its effect', () => {
  const ctx = makeContext(() => 0.1, { items: { smoke_grenade: { count: 1 } } });
  const state = create(makeConfig({
    allowItems: true,
    outcomes: { smoke: { result: 'fail', message: 'No effect.' } },
  }), ctx);
  const result = brawlPlugin.reduce(state, { type: 'item|smoke' }, ctx);
  assert.equal(participant(result.state, 'enemies').statuses.stun, undefined);
  assert.equal(result.state.itemUsed, true);
  assert.ok(result.state.log.some((line) => line.includes('No effect.')));
});

test('AI picks one of its abilities by coin and targets the lowest HP party member', () => {
  const config = makeConfig({
    party: ['player', 'ally'],
    enemies: ['enemy'],
    characters: {
      player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['punch', 'heavy'] },
      ally: { name: 'Ally', hp: 2, sprite: 'ally.json', abilities: ['punch', 'heavy'] },
      enemy: { name: 'Enemy', hp: 1, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
  });
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1, 0.1]));
  const state = create(config, ctx);
  assert.equal(state.order[0], 'enemies:0:enemy');
  const ally = state.participants.find((item) => item.characterId === 'ally');
  const player = participant(state, 'party');
  assert.ok(ally);
  assert.equal(ally.hp, 2);
  assert.equal(player.hp, 3);
  const continued = brawlPlugin.reduce(state, { type: 'continue' }, ctx);
  assert.equal(continued.state.participants.find((item) => item.characterId === 'ally')?.hp, 1);
  assert.equal(participant(continued.state, 'party').hp, 3);
});

test('participants up to 3 on each side get unique instances', () => {
  const state = create(makeConfig({
    party: ['player', 'player'],
    enemies: ['enemy', 'enemy', 'enemy'],
  }), makeContext(() => 0.9));
  assert.equal(state.participants.length, 5);
  assert.equal(new Set(state.participants.map((item) => item.id)).size, 5);
  assert.equal(state.order.length, 5);
  assert.equal(state.participants.filter((item) => item.name === 'Player 1').length, 1);
  assert.equal(state.participants.filter((item) => item.name === 'Enemy 3').length, 1);
});

test('legacy active fight migrates to a safe pending loss', () => {
  assert.ok(brawlPlugin.migrate);
  const migrated = brawlPlugin.migrate({ config: { loseScene: 'old-loss' } }, '2');
  assert.equal(migrated.finish?.result, 'lose');
  assert.equal(migrated.finish?.scene, 'old-loss');
  assert.equal(migrated.participants.length, 0);
});
