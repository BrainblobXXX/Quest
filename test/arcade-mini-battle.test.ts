import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPluginRegistry,
  createSession,
  dispatch,
  type CoreStory,
  type PluginContext,
} from '../lib/core';
import { arcadeMiniBattlePlugin, type ArcadeMiniBattleState } from '../lib/books/zombie/plugins';
import { CORE_TIMING } from '../lib/core/timing';
import {
  ZOMBIE_ARCADE_GRENADE_PRICE,
  ZOMBIE_ARCADE_MAX_GRENADES,
  ZOMBIE_ARCADE_MAX_MEDKITS,
  ZOMBIE_ARCADE_WEAPON_DEFS,
  ZOMBIE_ARCADE_WEAPON_PRICES,
} from '../lib/zombieArcade';

const registry = createPluginRegistry([arcadeMiniBattlePlugin]);
const story = {
  format: 'story/1',
  id: 'test-arcade-mini-battle',
  title: 'Test arcade',
  start: 'arcade',
  scenes: {
    arcade: {
      id: 'arcade',
      title: 'Arcade',
      text: '',
      activity: {
        type: 'arcade-mini-battle',
        autoStart: true,
        config: { contest: 'zombie-blood' },
      },
    },
  },
} as CoreStory;

function context(): PluginContext {
  return {
    rng: () => 0,
    now: () => 0,
    counters: {},
    initialCounters: {},
    items: {},
    flags: {},
    encounters: {},
    getAssetUrl: (path: string) => path,
  };
}

function started(seed = 1) {
  let session = createSession(story, seed, registry);
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  return session;
}

function stateOf(session: ReturnType<typeof createSession>): ArcadeMiniBattleState {
  return session.state.activity?.state as ArcadeMiniBattleState;
}

test('arcade mini battle: starts at intro and transitions to wave 1', () => {
  let session = createSession(story, 1, registry);
  session = dispatch(session, { type: 'activity.start' });
  assert.equal(stateOf(session).phase, 'intro');
  assert.equal(stateOf(session).money, 15);
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  const state = stateOf(session);
  assert.equal(state.phase, 'battle');
  assert.equal(state.waveNumber, 1);
  assert.ok(state.wave);
  assert.ok(state.battle);
  assert.equal(state.stamina, 30);
});

test('arcade mini battle: difficulty changes the starting stamina', () => {
  const easy = arcadeMiniBattlePlugin.createState?.({ contest: 'zombie-blood', difficulty: 'easy' }, context());
  const normal = arcadeMiniBattlePlugin.createState?.({ contest: 'zombie-blood', difficulty: 'normal' }, context());
  const hard = arcadeMiniBattlePlugin.createState?.({ contest: 'zombie-blood', difficulty: 'hard' }, context());
  assert.equal(easy?.stamina, 40);
  assert.equal(normal?.stamina, 30);
  assert.equal(hard?.stamina, 20);
  assert.equal(easy?.difficulty, 'easy');
  assert.equal(normal?.difficulty, 'normal');
  assert.equal(hard?.difficulty, 'hard');
});

test('arcade mini battle: starting a wave creates a combat view', () => {
  const session = started();
  const pluginView = arcadeMiniBattlePlugin.view?.(stateOf(session));
  assert.equal(pluginView?.presentation, 'zombie-arcade');
  const node = pluginView?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    const viewState = node.state as { battleView?: { body?: unknown[] } };
    assert.ok(viewState.battleView);
    assert.ok(viewState.battleView.body?.length);
  }
});

test('arcade mini battle: shop purchases require money and are recorded', () => {
  const session = started();
  const base = stateOf(session);
  const ctx = context();
  const shop = { ...base, phase: 'shop' as const, money: 100, waveNumber: 1 };
  const bought = arcadeMiniBattlePlugin.reduce(shop, { type: 'buy-weapon', payload: { id: 'baseball_bat' } }, ctx).state;
  assert.equal(bought.money, 80);
  assert.ok(bought.weapons.includes('baseball_bat'));
  const ammo = arcadeMiniBattlePlugin.reduce(bought, { type: 'buy-ammo', payload: { id: 'ammo' } }, ctx).state;
  assert.equal(ammo.money, 70);
  assert.equal(ammo.ammo.ammo, 1);
  const medkit = arcadeMiniBattlePlugin.reduce(ammo, { type: 'buy-medkit' }, ctx).state;
  assert.equal(medkit.money, 45);
  assert.equal(medkit.medkits, 1);
  const withGrenade = arcadeMiniBattlePlugin.reduce(
    { ...shop, money: 60 },
    { type: 'buy-grenade' },
    ctx,
  ).state;
  assert.equal(withGrenade.money, 60 - ZOMBIE_ARCADE_GRENADE_PRICE);
  assert.equal(withGrenade.grenades, 1);
});

test('arcade mini battle: medkits and grenades are capped in the shop', () => {
  const session = started();
  const base = stateOf(session);
  const ctx = context();
  const shop = { ...base, phase: 'shop' as const, money: 500, waveNumber: 1 };

  const medkitsAtCap = arcadeMiniBattlePlugin.reduce(
    { ...shop, medkits: ZOMBIE_ARCADE_MAX_MEDKITS },
    { type: 'buy-medkit' },
    ctx,
  ).state;
  assert.equal(medkitsAtCap.medkits, ZOMBIE_ARCADE_MAX_MEDKITS);
  assert.equal(medkitsAtCap.money, 500);

  const grenadesAtCap = arcadeMiniBattlePlugin.reduce(
    { ...shop, grenades: ZOMBIE_ARCADE_MAX_GRENADES },
    { type: 'buy-grenade' },
    ctx,
  ).state;
  assert.equal(grenadesAtCap.grenades, ZOMBIE_ARCADE_MAX_GRENADES);
  assert.equal(grenadesAtCap.money, 500);

  const lastMedkit = arcadeMiniBattlePlugin.reduce(
    { ...shop, medkits: ZOMBIE_ARCADE_MAX_MEDKITS - 1 },
    { type: 'buy-medkit' },
    ctx,
  ).state;
  assert.equal(lastMedkit.medkits, ZOMBIE_ARCADE_MAX_MEDKITS);
  const lastGrenade = arcadeMiniBattlePlugin.reduce(
    { ...shop, grenades: ZOMBIE_ARCADE_MAX_GRENADES - 1 },
    { type: 'buy-grenade' },
    ctx,
  ).state;
  assert.equal(lastGrenade.grenades, ZOMBIE_ARCADE_MAX_GRENADES);
});

test('arcade mini battle: weapon balance and shop order for the alpha list', () => {
  const byId = Object.fromEntries(ZOMBIE_ARCADE_WEAPON_DEFS.map((weapon) => [weapon.id, weapon]));
  assert.equal(byId.baseball_bat.damage, '1d6-1');
  assert.equal(byId.crowbar.damage, '1d6');
  assert.equal(byId.axe.damage, '1d6+1');
  assert.equal(byId.sword.damage, '1d6+2');
  assert.equal(byId.pistol.damage, '1d6+3');
  assert.equal(ZOMBIE_ARCADE_WEAPON_PRICES.baseball_bat, 20);
  assert.equal(ZOMBIE_ARCADE_WEAPON_PRICES.crowbar, 25);
  assert.equal(ZOMBIE_ARCADE_WEAPON_PRICES.axe, 40);
  assert.equal(ZOMBIE_ARCADE_WEAPON_PRICES.sword, 50);
  assert.equal(ZOMBIE_ARCADE_WEAPON_PRICES.pistol, 50);
  const ids = ZOMBIE_ARCADE_WEAPON_DEFS.map((weapon) => weapon.id);
  assert.ok(ids.indexOf('chainsaw') > ids.indexOf('submachine'));
});

test('arcade mini battle: grenade is available in fight and is consumed on throw', () => {
  const session = started();
  const base = stateOf(session);
  assert.ok(base.battle);
  const readied = {
    ...base,
    grenades: 1,
    battle: {
      ...base.battle,
      phase: 'fight' as const,
      grenades: 1,
      selectedWeaponId: 'baseball_bat',
      lastWeaponTitle: 'Бейсбольная бита',
    },
  };
  const grenadeView = arcadeMiniBattlePlugin.view?.(readied);
  const activityNode = grenadeView?.body[0];
  assert.equal(activityNode?.type, 'activity');
  let actions: { id: string; label: string }[] = [];
  if (activityNode?.type === 'activity') {
    const viewState = activityNode.state as { battleView?: { body?: { type?: string; actions?: { id: string; label: string }[] }[] } };
    const combat = viewState.battleView?.body?.find((node) => node.type === 'combat');
    actions = combat?.actions ?? [];
  }
  assert.ok(actions.some((action) => action.id === 'use:grenade' && action.label.includes('КИНУТЬ ГРАНАТУ')));
  const thrown = arcadeMiniBattlePlugin.reduce(readied, {
    type: 'battle',
    payload: { type: 'use:grenade' },
  }, context()).state;
  assert.equal(thrown.grenades, 0);
  assert.equal(thrown.battle?.phase, 'rolling');
  assert.equal(thrown.battle?.lastAttackKind, 'grenade');
  assert.ok(thrown.battle?.log.some((line) => line.includes('Гранат')));
  const thrownView = arcadeMiniBattlePlugin.view?.(thrown);
  const thrownNode = thrownView?.body[0];
  let throwDelay = 0;
  if (thrownNode?.type === 'activity') {
    const viewState = thrownNode.state as { battleView?: { body?: { type?: string; autoDelay?: number }[] } };
    throwDelay = viewState.battleView?.body?.find((node) => node.type === 'combat')?.autoDelay ?? 0;
  }
  assert.ok(throwDelay > CORE_TIMING.resolve);
});

test('arcade mini battle: grenades are disabled in the final fight with Yurr', () => {
  const session = started();
  const base = stateOf(session);
  const ctx = context();
  const wave10 = arcadeMiniBattlePlugin.reduce(
    { ...base, phase: 'shop' as const, waveNumber: 9, money: 100 },
    { type: 'next-wave' },
    ctx,
  ).state;
  assert.equal(wave10.waveNumber, 10);
  assert.equal(wave10.wave?.enemy.kind, 'yurr');
  assert.ok(wave10.battle);

  const readied = {
    ...wave10,
    grenades: 1,
    battle: {
      ...wave10.battle,
      phase: 'fight' as const,
      grenades: 1,
      selectedWeaponId: 'sword',
      lastWeaponTitle: 'Меч',
    },
  };
  const view = arcadeMiniBattlePlugin.view?.(readied);
  const activityNode = view?.body[0];
  let actions: { id: string; label: string }[] = [];
  if (activityNode?.type === 'activity') {
    const viewState = activityNode.state as { battleView?: { body?: { type?: string; actions?: { id: string; label: string }[] }[] } };
    const combat = viewState.battleView?.body?.find((node) => node.type === 'combat');
    actions = combat?.actions ?? [];
  }
  assert.ok(!actions.some((action) => action.id === 'use:grenade'));

  const blocked = arcadeMiniBattlePlugin.reduce(readied, {
    type: 'battle',
    payload: { type: 'use:grenade' },
  }, ctx).state;
  assert.equal(blocked.battle?.phase, 'fight');
  assert.equal(blocked.grenades, 1);
});

test('arcade mini battle: finishing a won battle adds loot and opens the shop', () => {
  const session = started();
  const base = stateOf(session);
  const battle = base.battle ? { ...base.battle, phase: 'victory' as const } : undefined;
  assert.ok(battle);
  const ctx = context();
  const won = arcadeMiniBattlePlugin.reduce({ ...base, battle }, {
    type: 'battle',
    payload: { type: 'finish' },
  }, ctx).state;
  assert.equal(won.phase, 'shop');
  assert.ok(won.money >= 15);
  assert.ok(won.lastLoot >= 15);
  assert.equal(won.battle, undefined);
});

test('arcade mini battle: Kong has 10 armor/15 HP and Yurr has 30 HP, 1d6 fists and cold weapons only', () => {
  const session = started();
  const base = stateOf(session);
  const ctx = context();
  const kong = arcadeMiniBattlePlugin.reduce({ ...base, phase: 'shop', waveNumber: 8, money: 100 }, {
    type: 'next-wave',
  }, ctx).state;
  assert.equal(kong.wave?.enemy.kind, 'kong');
  assert.equal(kong.battle?.config.enemy.health, 15);
  assert.equal(kong.battle?.config.threshold, 10);
  const yurr = arcadeMiniBattlePlugin.reduce({ ...base, phase: 'shop', waveNumber: 9, money: 100 }, {
    type: 'next-wave',
  }, ctx).state;
  assert.equal(yurr.wave?.enemy.kind, 'yurr');
  assert.equal(yurr.battle?.config.enemy.health, 30);
  assert.equal(yurr.battle?.config.enemyAttackRoll, '1d6');
  assert.deepEqual(yurr.battle?.config.allowedWeapons, ['fists', 'penknife', 'baseball_bat', 'axe', 'crowbar', 'sword']);
});

test('arcade mini battle: restart returns to intro with fresh inventory', () => {
  const session = started();
  const base = stateOf(session);
  const restarted = arcadeMiniBattlePlugin.reduce({ ...base, phase: 'defeat' as const, money: 99, weapons: ['fists', 'pistol'] }, { type: 'restart' }, context()).state;
  assert.equal(restarted.phase, 'intro');
  assert.equal(restarted.money, 15);
  assert.deepEqual(restarted.weapons, ['fists']);
  assert.equal(restarted.waveNumber, 1);
});
