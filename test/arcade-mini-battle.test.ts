import assert from 'node:assert/strict';
import test from 'node:test';
import {
  arcadeMiniBattlePlugin,
  createPluginRegistry,
  createSession,
  dispatch,
  type ArcadeMiniBattleState,
  type CoreStory,
  type PluginContext,
} from '../lib/core';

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
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  const state = stateOf(session);
  assert.equal(state.phase, 'battle');
  assert.equal(state.waveNumber, 1);
  assert.ok(state.wave);
  assert.ok(state.battle);
  assert.equal(state.stamina, 32);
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
  assert.equal(bought.money, 75);
  assert.ok(bought.weapons.includes('baseball_bat'));
  const ammo = arcadeMiniBattlePlugin.reduce(bought, { type: 'buy-ammo', payload: { id: 'ammo' } }, ctx).state;
  assert.equal(ammo.money, 65);
  assert.equal(ammo.ammo.ammo, 1);
  const medkit = arcadeMiniBattlePlugin.reduce(ammo, { type: 'buy-medkit' }, ctx).state;
  assert.equal(medkit.money, 40);
  assert.equal(medkit.medkits, 1);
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

test('arcade mini battle: restart returns to intro with fresh inventory', () => {
  const session = started();
  const base = stateOf(session);
  const restarted = arcadeMiniBattlePlugin.reduce({ ...base, phase: 'defeat' as const, money: 99, weapons: ['fists', 'pistol'] }, { type: 'restart' }, context()).state;
  assert.equal(restarted.phase, 'intro');
  assert.equal(restarted.money, 0);
  assert.deepEqual(restarted.weapons, ['fists']);
  assert.equal(restarted.waveNumber, 1);
});
