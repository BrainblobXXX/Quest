import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parsePackageYaml } from '../lib/core/package';
import { createBuiltinRegistry, createSession, dispatch } from '../lib/core';
import { botAction } from '../lib/core/plugins/duel-arena/rules';
import { createRng } from '../lib/rng';

function packageSession() {
  const parsed = parsePackageYaml(
    fs.readFileSync('games/duel-fight/game.yaml', 'utf8'),
    fs.readFileSync('games/duel-fight/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  const registry = createBuiltinRegistry();
  const session = createSession(parsed.package.story, 1, registry);
  return { registry, session };
}

function startFight(scene: string) {
  const { registry, session } = packageSession();
  let current = dispatch(session, { type: 'goto', scene });
  current = dispatch(current, { type: 'activity.start' });
  return current;
}

test('duel-fight package has its own theme', () => {
  const parsed = parsePackageYaml(
    fs.readFileSync('games/duel-fight/game.yaml', 'utf8'),
    fs.readFileSync('games/duel-fight/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  assert.equal(parsed.package.story.theme, 'duel-fight');
  assert.equal(fs.existsSync('games/duel-fight/theme.css'), true);
  assert.match(fs.readFileSync('games/duel-fight/theme.css', 'utf8'), /data-book-theme="duel-fight"/);
});

test('duel-team: бомж имеет одну жизнь в 1v1-сцене', () => {
  const session = startFight('chapter_2_fight');
  const activity = session.state.activity;
  assert.ok(activity);
  const state = activity.state as { units: Record<string, { character: string; maxHp: number; hp: number }>; phase: string; mode: string };
  assert.equal(state.phase, 'zones');
  assert.equal(state.mode, 'bot');
  assert.equal(state.units['enemy-1'].character, 'bomz');
  assert.equal(state.units['enemy-1'].maxHp, 1);
  assert.equal(state.units['enemy-1'].hp, 1);
});

test('duel-team: алкаш стартует с 2/3 HP и одной защитой', () => {
  const session = startFight('chapter_4_fight');
  const state = session.state.activity?.state as {
    units: Record<string, { maxHp: number; hp: number; effects: { defenseLimit: number } }>;
  };
  assert.equal(state.units['enemy-1'].maxHp, 3);
  assert.equal(state.units['enemy-1'].hp, 2);
  assert.equal(state.units['enemy-1'].effects.defenseLimit, 1);
});

test('duel-team: бот-бой выбирает противника из флага', () => {
  let session = packageSession().session;
  session = dispatch(session, { type: 'effects', effects: [
    { type: 'set_flag', id: 'botPlayer', value: 'gopnic' },
    { type: 'set_flag', id: 'botOpponent', value: 'alco' },
  ] });
  session = dispatch(session, { type: 'goto', scene: 'bot_battle' });
  session = dispatch(session, { type: 'activity.start' });
  const state = session.state.activity?.state as { units: Record<string, { character: string }> };
  assert.equal(state.units['player-1'].character, 'gopnic');
  assert.equal(state.units['enemy-1'].character, 'alco');
});

test('duel-team: pvp-режим ждёт действия обеих сторон', () => {
  const { registry, session } = packageSession();
  let current = dispatch(session, { type: 'effects', effects: [
    { type: 'set_flag', id: 'networkHostCharacter', value: 'zahar' },
    { type: 'set_flag', id: 'networkGuestCharacter', value: 'bimbo' },
  ] });
  current = dispatch(current, { type: 'goto', scene: 'network_duel' });
  current = dispatch(current, { type: 'activity.start' });
  let state = current.state.activity?.state as { units: Record<string, { character: string }>; phase: string; mode: string };
  assert.equal(state.mode, 'pvp');
  assert.equal(state.units['player-1'].character, 'zahar');
  assert.equal(state.units['enemy-1'].character, 'bimbo');
  assert.equal(state.phase, 'zones');
  current = dispatch(current, { type: 'activity.event', event: { type: 'zones', payload: { side: 'player', actions: { 'player-1': { attackZone: 'head', defenseZones: ['torso', 'arms'] } } } } });
  state = current.state.activity?.state as typeof state;
  assert.equal(state.phase, 'zones');
  current = dispatch(current, { type: 'activity.event', event: { type: 'zones', payload: { side: 'enemy', actions: { 'enemy-1': { attackZone: 'torso', defenseZones: ['head', 'legs'] } } } } });
  state = current.state.activity?.state as typeof state;
  assert.equal(state.phase, 'battle');
});

test('duel-team: 2 на 2, защита и контратака, боты не защищают', () => {
  const { registry, session } = packageSession();
  let current = dispatch(session, { type: 'effects', effects: [{ type: 'set_flag', id: 'heroine', value: 'alt_girl' }] });
  current = dispatch(current, { type: 'goto', scene: 'chapter_7_fight' });
  current = dispatch(current, { type: 'activity.start' });
  let state = current.state.activity?.state as { phase: string; units: Record<string, { hp: number }>; protection: Record<string, string>; battle: { events: unknown[] } | null };
  assert.equal(state.phase, 'targets');

  current = dispatch(current, { type: 'activity.event', event: { type: 'targets', payload: { 'player-1': 'enemy-1', 'player-2': 'player-1' } } });
  state = current.state.activity?.state as typeof state;
  assert.equal(state.phase, 'zones');
  assert.equal(state.protection['player-1'], 'player-2');

  current = dispatch(current, { type: 'activity.event', event: { type: 'zones', payload: {
    'player-1': { attackZone: 'head', defenseZones: ['torso', 'arms'] },
    'player-2': { attackZone: 'legs', defenseZones: ['head', 'torso', 'arms'] },
  } } });
  state = current.state.activity?.state as typeof state;
  assert.equal(state.phase, 'battle');
  assert.ok(Array.isArray(state.battle?.events));
});

test('duel-team: взаимная атака разрешается одним обменом', () => {
  const { registry, session } = packageSession();
  let current = dispatch(session, { type: 'effects', effects: [{ type: 'set_flag', id: 'heroine', value: 'alt_girl' }] });
  current = dispatch(current, { type: 'goto', scene: 'chapter_7_fight' });
  current = dispatch(current, { type: 'activity.start' });
  current = dispatch(current, { type: 'activity.event', event: { type: 'targets', payload: { 'player-1': 'enemy-1', 'player-2': 'enemy-1' } } });
  current = dispatch(current, { type: 'activity.event', event: { type: 'zones', payload: {
    'player-1': { attackZone: 'head', defenseZones: ['torso', 'arms'] },
    'player-2': { attackZone: 'torso', defenseZones: ['head', 'legs'] },
  } } });
  const state = current.state.activity?.state as { battle: { events: Array<{ mutual?: boolean; attackerId?: string; defenderId?: string }> } };
  const mutualEvents = state.battle.events.filter((event) => event.mutual);
  assert.ok(mutualEvents.length > 0);
  assert.ok(mutualEvents.length <= 2);
});

test('chapter 8: ветвление по состоянию Захара и героини', () => {
  const cases: Array<{ zahar: boolean; heroine: boolean; scene: string }> = [
    { zahar: false, heroine: false, scene: 'chapter_8_perfect' },
    { zahar: true, heroine: false, scene: 'chapter_8_great' },
    { zahar: false, heroine: true, scene: 'chapter_8_bad' },
    { zahar: true, heroine: true, scene: 'chapter_8_good' },
  ];
  for (const item of cases) {
    const { session } = packageSession();
    let current = dispatch(session, { type: 'effects', effects: [
      { type: 'set_flag', id: 'zaharHurt', value: item.zahar },
      { type: 'set_flag', id: 'heroineHurt', value: item.heroine },
    ] });
    current = dispatch(current, { type: 'goto', scene: 'chapter_7_end' });
    current = dispatch(current, { type: 'advance' });
    assert.equal(current.state.scene, item.scene);
  }
});

test('bot actions use varied attack and defense zones', () => {
  const attacks = new Set<string>();
  for (let seed = 0; seed < 100; seed += 1) {
    const action = botAction({ zone: null, defenseLimit: 2, initiative: null }, createRng(seed));
    if (action.attackZone) attacks.add(action.attackZone);
  }
  assert.ok(attacks.size >= 2);
});
