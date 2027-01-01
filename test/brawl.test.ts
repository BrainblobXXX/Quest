import assert from 'node:assert/strict';
import test from 'node:test';
import type { PluginContext } from '../lib/core';
import { brawlPlugin, type BrawlConfig, type BrawlParticipant, type BrawlState } from '../lib/mechanics';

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
      {
        id: 'medkit',
        itemId: 'medkit',
        title: 'Medkit',
        shortTitle: 'MEDKIT',
        kind: 'heal',
        fullHeal: true,
        keepInventory: true,
        chargesPerBattle: 1,
      },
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

function rollToAction(state: BrawlState, ctx: PluginContext): BrawlState {
  let current = state;
  if (current.pause === 'roll') {
    current = brawlPlugin.reduce(current, { type: 'roll:done' }, ctx).state;
  }
  assert.equal(current.pause, 'attack');
  current = brawlPlugin.reduce(current, { type: 'impact' }, ctx).state;
  assert.equal(current.pause, 'action');
  return current;
}

test('per-character actionPack overrides the global action pack for weapon animations', () => {
  const base = makeConfig();
  const config = makeConfig({
    actionPack: 'player/actions/actions.json',
    abilities: {
      ...base.abilities,
      knife_stab: { title: 'Knife', damage: 2, animation: 'knife', sound: 'knife' },
    },
    characters: {
      ...base.characters,
      player: {
        name: 'Player',
        hp: 3,
        sprite: 'player.json',
        actionPack: 'player_armour/actions/actions.json',
        abilities: ['knife_stab', 'punch'],
      },
    },
  });
  const ctx = makeContext(seqRng([0.1, 0.9, 0.9, 0.9]));
  const state = create(config, ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|knife_stab|${enemy.id}` }, ctx);
  const view = brawlPlugin.view?.(rollToAction(result.state, ctx));
  const node = view?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type !== 'activity') return;
  assert.equal(node.layout.stage?.team?.party?.[0]?.actionAsset, 'player_armour/actions/actions.json');
  assert.equal(node.layout.stage?.team?.party?.[0]?.actionState, 'knife');
});

test('area ability rolls one coin per enemy and resolves each target independently', () => {
  const config = makeConfig({
    party: ['player'],
    enemies: ['enemyA', 'enemyB'],
    abilities: {
      sweep: { title: 'Sweep', damage: 2, debuff: 'weak', area: true },
      enemyHit: { title: 'Enemy Hit', damage: 1, debuff: 'weak' },
    },
    characters: {
      player: { name: 'Player', hp: 1, sprite: 'player.json', abilities: ['sweep'] },
      enemyA: { name: 'Enemy A', hp: 3, sprite: 'enemy.json', abilities: ['enemyHit'] },
      enemyB: { name: 'Enemy B', hp: 4, sprite: 'enemy.json', abilities: ['enemyHit'] },
    },
  });
  const ctx = makeContext(seqRng([0.1, 0.9]));
  let state = create(config, ctx);
  assert.equal(state.order[state.turnIndex], 'party:0:player');
  state = brawlPlugin.reduce(state, { type: 'ability|sweep' }, ctx).state;
  assert.equal(state.pause, 'roll');
  assert.equal(state.pending?.targets?.length, 2);
  assert.equal(state.lastCheck?.coins, 2);
  assert.equal(state.lastCheck?.faces.length, 2);
  assert.deepEqual(state.pending?.targets?.map((target) => target.hit), [true, false]);
  assert.ok(state.log.some((line) => line.includes('all enemies')));
  state = rollToAction(state, ctx);
  state = brawlPlugin.reduce(state, { type: 'continue' }, ctx).state;
  assert.equal(state.participants.find((item) => item.id === 'enemies:0:enemyA')?.hp, 1);
  assert.equal(state.participants.find((item) => item.id === 'enemies:1:enemyB')?.hp, 4);
  assert.equal(state.participants.find((item) => item.id === 'enemies:0:enemyA')?.statuses.weak, true);
  assert.equal(state.participants.find((item) => item.id === 'enemies:1:enemyB')?.statuses.weak, undefined);
});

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
  assert.equal(node.layout.stage?.team?.party?.[0]?.hp, 3);
  assert.equal(node.layout.stage?.team?.party?.[0]?.maxHp, 3);
  assert.equal(node.layout.stage?.team?.enemies?.[0]?.hp, 3);
  assert.equal(node.layout.stage?.crossfadeMs, 140);
  assert.equal(node.layout.stage?.team?.party?.[0]?.crossfadeMs, 140);
  assert.equal(node.layout.stage?.team?.party?.[0]?.desync, true);
  assert.equal(node.layout.stage?.team?.party?.[0]?.loopPauseMs, 700);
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

test('ability can override coin count and required heads', () => {
  const config = makeConfig({
    abilities: {
      face: { title: 'Face', damage: 1, debuff: 'weak', coins: 3, need: 1 },
      groin: { title: 'Groin', damage: 1, debuff: 'bleed', coins: 2, need: 1 },
      enemyHit: { title: 'Enemy Hit', damage: 1, debuff: 'weak' },
      enemyStun: { title: 'Enemy Stun', damage: 1, debuff: 'stun' },
    },
    characters: {
      player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['face', 'groin'] },
      enemy: { name: 'Enemy', hp: 3, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
  });

  // Order: player first; three coins: one head — face hit with need=1.
  const faceCtx = makeContext(seqRng([0.1, 0.1, 0.9, 0.9]));
  const faceState = create(config, faceCtx);
  const faceEnemy = participant(faceState, 'enemies');
  const faceResult = brawlPlugin.reduce(faceState, { type: `ability|face|${faceEnemy.id}` }, faceCtx);
  assert.equal(faceResult.state.pause, 'roll');
  assert.equal(faceResult.state.lastCheck?.coins, 3);
  assert.equal(faceResult.state.lastCheck?.need, 1);
  assert.equal(faceResult.state.lastCheck?.heads, 1);
  assert.equal(faceResult.state.lastCheck?.success, true);
  assert.equal(faceResult.state.lastCheck?.chance, 0.875);
  assert.equal(faceResult.state.lastCheck?.faces.length, 3);
  const faceView = brawlPlugin.view?.(faceResult.state);
  const faceNode = faceView?.body[0];
  assert.equal(faceNode?.type, 'activity');
  if (faceNode?.type !== 'activity') return;
  assert.equal(faceNode.layout.dice?.formula, '3d2');
  assert.equal(faceNode.layout.dice?.faces.length, 3);
  assert.equal(faceNode.layout.dice?.total, 1);

  // Two coins: one head — groin hit with need=1.
  const groinCtx = makeContext(seqRng([0.1, 0.9, 0.1]));
  const groinState = create(config, groinCtx);
  const groinEnemy = participant(groinState, 'enemies');
  const groinResult = brawlPlugin.reduce(groinState, { type: `ability|groin|${groinEnemy.id}` }, groinCtx);
  assert.equal(groinResult.state.pause, 'roll');
  assert.equal(groinResult.state.lastCheck?.coins, 2);
  assert.equal(groinResult.state.lastCheck?.need, 1);
  assert.equal(groinResult.state.lastCheck?.heads, 1);
  assert.equal(groinResult.state.lastCheck?.success, true);
  assert.equal(groinResult.state.lastCheck?.chance, 0.75);
  assert.equal(groinResult.state.lastCheck?.faces.length, 2);
});

test('hit check is 3 coins and hit applies damage and debuff', () => {
  const ctx = makeContext(seqRng([0.1, 0.1, 0.1, 0.1]));
  const state = create(makeConfig(), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'roll');
  assert.equal(participant(result.state, 'enemies').hp, 3);
  assert.ok(result.state.log.some((line) => line.includes('3/3 heads')));
  const rolled = rollToAction(result.state, ctx);
  assert.equal(participant(rolled, 'enemies').visual, 'hurt');
  const continued = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 2);
  assert.ok(continued.state.log.some((line) => line.includes('Weak')));
  const afterView = brawlPlugin.view?.(continued.state);
  const afterNode = afterView?.body[0];
  assert.equal(afterNode?.type, 'activity');
  if (afterNode?.type === 'activity') {
    assert.equal(afterNode.layout.stage?.team?.enemies?.[0]?.hp, 2);
  }
});

test('blocked attack does not deal damage or apply a debuff', () => {
  const ctx = makeContext(seqRng([0.1]));
  const state = create(makeConfig(), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'roll');
  assert.equal(result.state.lastCheck?.heads, 0);
  const rolled = rollToAction(result.state, ctx);
  assert.equal(participant(rolled, 'enemies').visual, 'block');
  const continued = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 3);
  assert.equal(after.statuses.weak, undefined);
});

test('attack and block are paused and play at actionFps', () => {
  const ctx = makeContext(seqRng([0.1, 0.9, 0.9, 0.9]));
  const state = create(makeConfig({ idleFps: 1.5, actionFps: 2, actionDelayMs: 2500 }), ctx);
  const enemy = participant(state, 'enemies');
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'roll');
  assert.equal(participant(result.state, 'enemies').visual, 'passive');
  const rollView = brawlPlugin.view?.(result.state);
  assert.ok(rollView);
  const rollNode = rollView.body[0];
  assert.equal(rollNode.type, 'activity');
  if (rollNode.type !== 'activity') return;
  assert.equal(rollNode.layout.dice?.formula, '3d2');
  assert.equal(rollNode.layout.actions.length, 0);
  assert.ok(rollView.body.some((item) => item.type === 'auto' && item.action === 'roll:done' && item.delayMs === 2000));

  const attackState = brawlPlugin.reduce(result.state, { type: 'roll:done' }, ctx).state;
  assert.equal(attackState.pause, 'attack');
  assert.equal(participant(attackState, 'enemies').visual, 'passive');
  const attackView = brawlPlugin.view?.(attackState);
  assert.ok(attackView?.body.some((item) => item.type === 'auto' && item.action === 'impact' && item.delayMs === 1750));

  const impacted = brawlPlugin.reduce(attackState, { type: 'impact' }, ctx).state;
  assert.equal(impacted.pause, 'action');
  assert.equal(participant(impacted, 'enemies').visual, 'block');
  const view = brawlPlugin.view?.(impacted);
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
  assert.equal(result.state.pause, 'roll');
  assert.equal(result.state.finish, undefined);
  assert.equal(participant(result.state, 'enemies').hp, 2);
  const rolled = rollToAction(result.state, ctx);
  const continued = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
  assert.equal(participant(continued.state, 'enemies').hp, 0);
  assert.equal(participant(continued.state, 'enemies').visual, 'death');
  assert.equal(continued.state.finish?.result, 'win');
  const deadView = brawlPlugin.view?.(continued.state);
  const deadNode = deadView?.body[0];
  assert.equal(deadNode?.type, 'activity');
  if (deadNode?.type !== 'activity') return;
  const deadAnimationKey = deadNode.layout.stage?.team?.enemies?.[0]?.animationKey;
  const nextActionState = { ...continued.state, actionSeq: continued.state.actionSeq + 1 };
  const nextView = brawlPlugin.view?.(nextActionState);
  const nextNode = nextView?.body[0];
  assert.equal(nextNode?.type, 'activity');
  if (nextNode?.type !== 'activity') return;
  assert.equal(nextNode.layout.stage?.team?.enemies?.[0]?.animationKey, deadAnimationKey);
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
  const rolled = rollToAction(result.state, ctx);
  const continued = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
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
  assert.equal(result.state.pause, 'roll');
  assert.equal(participant(result.state, 'enemies').statuses.stun, undefined);
  const rolled = rollToAction(result.state, ctx);
  assert.equal(participant(rolled, 'enemies').visual, 'hurt');
  const continued = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 2);
  assert.equal(after.statuses.stun, false);
  assert.equal(after.statuses.stunResist, true);
  assert.ok(continued.state.log.some((line) => line.toLowerCase().includes('stunned')));
  assert.equal(continued.state.round, 2);
});

test('stun has 75% resistance after a previous stun', () => {
  const makeState = (rngValue: number) => {
    // Фиксируем порядок хода: игрок должен ходить первым.
    const createCtx = makeContext(() => 0.1, { items: { smoke_grenade: { count: 1 } } });
    const state = create(makeConfig({ allowItems: true }), createCtx);
    return {
      state: {
        ...state,
        participants: state.participants.map((item) => (
          item.side === 'enemies' ? { ...item, statuses: { ...item.statuses, stunResist: true } } : item
        )),
      },
      ctx: makeContext(() => rngValue, { items: { smoke_grenade: { count: 1 } } }),
    };
  };
  const enemy = (rngValue: number) => {
    const { state, ctx } = makeState(rngValue);
    const target = participant(state, 'enemies');
    return brawlPlugin.reduce(state, { type: `item|smoke|${target.id}` }, ctx).state;
  };
  const resisted = enemy(0.1);
  assert.equal(participant(resisted, 'enemies').statuses.stun, undefined);
  assert.ok(resisted.log.some((line) => line.toLowerCase().includes('resists')));
  const applied = enemy(0.9);
  assert.equal(participant(applied, 'enemies').statuses.stun, true);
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
  assert.equal(result.state.pause, 'roll');
  const rolled = rollToAction(result.state, ctx);
  const continued = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
  const after = participant(continued.state, 'enemies');
  assert.equal(after.hp, 1);
  assert.equal(after.statuses.bleed, false);
  assert.equal(continued.state.pause, 'bleed');
  assert.equal(after.visual, 'hurt');
  const bleedView = brawlPlugin.view?.(continued.state);
  const bleedNode = bleedView?.body[0];
  assert.equal(bleedNode?.type, 'activity');
  if (bleedNode?.type !== 'activity') return;
  assert.equal(bleedNode.layout.stage?.team?.enemies?.[0]?.actionSound, 'bleed');
  assert.ok(bleedView?.body.some((item) => item.type === 'auto' && item.action === 'bleed:done' && item.delayMs === 2600));
  const resumed = brawlPlugin.reduce(continued.state, { type: 'bleed:done' }, ctx);
  assert.notEqual(resumed.state.pause, 'bleed');
});

test('vulnerable skips the block check and is consumed', () => {
  let state = create(makeConfig(), makeContext(() => 0.1));
  state = withStatus(state, 'enemies', 'vulnerable');
  const enemy = participant(state, 'enemies');
  const ctx = makeContext(() => 0.9);
  const result = brawlPlugin.reduce(state, { type: `ability|punch|${enemy.id}` }, ctx);
  assert.equal(result.state.pause, 'attack');
  const action = rollToAction(result.state, ctx);
  const continued = brawlPlugin.reduce(action, { type: 'continue' }, ctx);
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

test('medkit fully heals, stays in inventory and has one charge per battle', () => {
  const ctx = makeContext(() => 0.1, { items: { medkit: { count: 2 } } });
  let state = create(makeConfig({ allowItems: true }), ctx);
  state = {
    ...state,
    participants: state.participants.map((item) => (
      item.side === 'party' ? { ...item, hp: 1 } : item
    )),
  };
  const result = brawlPlugin.reduce(state, { type: 'item|medkit' }, ctx);
  assert.equal(participant(result.state, 'party').hp, 3);
  assert.equal(result.state.items.medkit, 2);
  assert.equal(result.state.itemCharges?.medkit, 0);
  assert.equal(result.effects.length, 0);

  const nextTurn = {
    ...result.state,
    itemUsed: false,
    participants: result.state.participants.map((item) => (
      item.side === 'party' ? { ...item, hp: 1 } : item
    )),
  };
  const view = brawlPlugin.view?.(nextTurn);
  const node = view?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    assert.ok(!node.layout.actions.some((action) => action.action?.startsWith('item|medkit')));
  }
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
  assert.equal(attacked.state.pause, 'roll');
  const rolled = rollToAction(attacked.state, ctx);
  const committed = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
  assert.equal(committed.state.pause, 'attack');
  const enemyAction = rollToAction(committed.state, ctx);
  const continued = brawlPlugin.reduce(enemyAction, { type: 'continue' }, ctx);
  assert.equal(participant(continued.state, 'party').hp, 3);
  assert.equal(participant(continued.state, 'party').statuses.invisible, false);
  assert.ok(continued.state.log.some((line) => line.toLowerCase().includes('blocks')));
});

test('belt can leave the battle through a scene outcome', () => {
  const ctx = makeContext(() => 0.1, { counters: { belt_charges: 1 } });
  const config = makeConfig({
    allowItems: true,
    outcomes: { belt: { result: 'scene', scene: 'escape-scene', message: 'You slip away.' } },
  });
  const state = create(config, ctx);
  const result = brawlPlugin.reduce(state, { type: 'item|belt' }, ctx);
  assert.equal(result.status, 'completed');
  assert.deepEqual(result.outcome, { result: 'scene', scene: 'escape-scene' });
  assert.equal(result.state.done, 'scene');
  assert.equal(result.state.exitScene, 'escape-scene');
  assert.equal(result.state.items.belt, 0);
  assert.deepEqual(result.effects, [
    { type: 'set_counter', id: 'belt_charges', value: 0 },
    { type: 'goto', scene: 'escape-scene' },
  ]);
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

test('ally party members act by bot, not by player input', () => {
  const config = makeConfig({
    party: ['player', 'ally'],
    enemies: ['enemy'],
    characters: {
      player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['punch', 'heavy'] },
      ally: { name: 'Ally', hp: 1, sprite: 'ally.json', abilities: ['punch', 'heavy'] },
      enemy: { name: 'Enemy', hp: 3, sprite: 'enemy.json', abilities: ['enemyHit', 'enemyStun'] },
    },
  });
  const state = create(config, makeContext(() => 0.1));
  // Ally has the lowest HP, so its bot turn starts immediately.
  assert.equal(state.pending?.actorId, 'party:1:ally');
  assert.equal(state.pause, 'roll');
  const view = brawlPlugin.view?.(state);
  const node = view?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type !== 'activity') return;
  assert.equal(node.layout.actions.length, 0);
  assert.ok(node.layout.dice);
  assert.ok(state.log.some((line) => line.includes('Ally uses')));
  assert.ok(state.log.some((line) => line.includes('Enemy')));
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
  const rolled = rollToAction(state, ctx);
  const continued = brawlPlugin.reduce(rolled, { type: 'continue' }, ctx);
  assert.equal(continued.state.participants.find((item) => item.characterId === 'ally')?.hp, 1);
  assert.equal(participant(continued.state, 'party').hp, 3);
});

test('participants up to 4 on each side get unique instances', () => {
  const state = create(makeConfig({
    party: ['player', 'player', 'player', 'player'],
    enemies: ['enemy', 'enemy', 'enemy', 'enemy'],
  }), makeContext(() => 0.9));
  assert.equal(state.participants.length, 8);
  assert.equal(new Set(state.participants.map((item) => item.id)).size, 8);
  assert.equal(state.order.length, 8);
  assert.equal(state.participants.filter((item) => item.name === 'Player 1').length, 1);
  assert.equal(state.participants.filter((item) => item.name === 'Enemy 4').length, 1);
});

test('brawl validation requires characters/abilities and checks the default party', () => {
  const validate = brawlPlugin.validate;
  assert.ok(validate);
  assert.deepEqual(validate(makeConfig()), []);
  const noCharacters = makeConfig({ characters: undefined });
  assert.ok(validate(noCharacters).some((message) => message.includes('characters must be')));
  const noAbilities = makeConfig({ abilities: undefined });
  assert.ok(validate(noAbilities).some((message) => message.includes('abilities must be an object')));
  const enemyOnly = makeConfig({ characters: { enemy: makeConfig().characters!.enemy } });
  assert.ok(validate(enemyOnly).some((message) => message.includes('unknown character: player')));
});

test('brawl parameterizes controlled character and armor equipment', () => {
  const base = makeConfig();
  const config = makeConfig({
    party: undefined,
    playerCharacterId: 'hero',
    armoredPlayerCharacterId: 'hero_armored',
    playerArmorItemIds: ['vest', 'helm'],
    equipmentAbilities: { vest: ['punch'] },
    characters: {
      ...base.characters,
      hero: { name: 'Hero', hp: 3, abilities: ['heavy'] },
      hero_armored: { name: 'Hero Armored', hp: 5, abilities: ['heavy'] },
    },
  } as Partial<BrawlConfig>);
  const armored = create(config, makeContext(seqRng([]), { items: { vest: { count: 1 }, helm: { count: 1 } } }));
  const armoredHero = participant(armored, 'party');
  assert.equal(armoredHero.characterId, 'hero_armored');
  assert.equal(armoredHero.controlled, true);
  assert.ok(armoredHero.abilities.includes('punch'));

  const plain = create(config, makeContext(seqRng([])));
  const plainHero = participant(plain, 'party');
  assert.equal(plainHero.characterId, 'hero');
  assert.equal(plainHero.controlled, true);
});

test('legacy tavern medkit config migrates to reusable full heal', () => {
  const oldConfig = makeConfig({
    allowItems: true,
    items: [
      {
        id: 'medkit',
        itemId: 'medkit',
        title: 'Medkit',
        shortTitle: 'MEDKIT',
        kind: 'heal',
        heal: 1,
      },
    ],
  });
  const ctx = makeContext(() => 0.1, { items: { medkit: { count: 1 } } });
  const state = create(oldConfig, ctx);
  const migrated = brawlPlugin.migrate?.(
    { ...state, participants: state.participants.map((item) => item.side === 'party' ? { ...item, hp: 1 } : item) },
    '3',
  ) as BrawlState;
  const medkit = migrated.config.items?.find((item) => item.id === 'medkit');
  assert.equal(medkit?.fullHeal, true);
  assert.equal(medkit?.keepInventory, true);
  assert.equal(medkit?.chargesPerBattle, 1);
  assert.equal(migrated.itemCharges?.medkit, 1);
  const used = brawlPlugin.reduce(migrated, { type: 'item|medkit' }, ctx);
  assert.equal(participant(used.state, 'party').hp, 3);
  assert.equal(used.state.items.medkit, 1);
  assert.equal(used.state.itemCharges?.medkit, 0);
});

test('legacy active fight migrates to a safe pending loss', () => {
  assert.ok(brawlPlugin.migrate);
  const migrated = brawlPlugin.migrate({ config: { loseScene: 'old-loss' } }, '2');
  assert.equal(migrated.finish?.result, 'lose');
  assert.equal(migrated.finish?.scene, 'old-loss');
  assert.equal(migrated.participants.length, 0);
});

test('brawl view exposes configured scene background for the team stage', () => {
  const state = create(makeConfig({ background: 'assets/forest.webp' }), makeContext(seqRng([0.1])));
  const view = brawlPlugin.view?.(state);
  assert.ok(view);
  const activity = view.body.find((node) => node.type === 'activity');
  assert.ok(activity && activity.type === 'activity');
  assert.equal(activity.layout.stage?.background, 'assets/forest.webp');
});
