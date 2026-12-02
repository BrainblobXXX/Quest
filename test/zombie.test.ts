import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  createPluginRegistry,
  createSession,
  currentScene,
  dispatch,
  zombieCombatPlugin,
  zombiePrebattlePlugin,
  zombieAttritionPlugin,
} from '../lib/core';
import { parsePackageYaml } from '../lib/core/package';

const root = resolve(process.cwd(), 'games/zombie-blood');
const parsed = parsePackageYaml(
  readFileSync(resolve(root, 'game.yaml'), 'utf8'),
  readFileSync(resolve(root, 'story.yaml'), 'utf8'),
);

type TestSession = ReturnType<typeof createSession>;

/** Провести prebattle через новые фазы: кубик → эффект → пауза → завершение. */
function completePrebattle(session: TestSession): TestSession {
  let next = session;
  if (next.state.activity?.pluginId !== 'zombie-prebattle') return next;
  const phase = (next.state.activity.state as { phase?: string }).phase;
  if (phase === 'rolling') next = dispatch(next, { type: 'activity.event', event: { type: 'animate' } });
  if ((next.state.activity?.state as { phase?: string } | undefined)?.phase === 'animation') {
    next = dispatch(next, { type: 'activity.event', event: { type: 'resolve' } });
  }
  if ((next.state.activity?.state as { phase?: string } | undefined)?.phase === 'result') {
    next = dispatch(next, { type: 'activity.event', event: { type: 'finish' } });
  }
  return next;
}

test('zombie-blood package has all scenes and combat encounters', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.ok(Object.keys(parsed.package.story.scenes).length >= 400);
  assert.equal(parsed.package.story.scenes['8'].activity?.type, 'zombie-combat');
  assert.ok(parsed.package.story.scenes['329'].choices?.some((choice) => choice.label.includes('Купить')));
  assert.ok(parsed.package.story.scenes['4'].roll);
});

test('zombie combat activity starts with existing enemy sprite and weapons', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '8' });
  session = dispatch(session, { type: 'activity.start' });
  let state = session.state.activity?.state as { enemyCount: number; stamina: number; phase: string };
  assert.equal(session.state.activity?.pluginId, 'zombie-prebattle');
  assert.equal(state.phase, 'ready');
  session = dispatch(session, { type: 'activity.event', event: { type: 'skip' } });
  session = completePrebattle(session);
  assert.equal(session.state.activity?.pluginId, 'zombie-combat');
  state = session.state.activity?.state as typeof state;
  const plugin = registry.get('zombie-combat');
  const view = plugin?.view?.(state as never);
  const combat = view?.body.find((node) => node.type === 'combat');
  assert.ok(combat && combat.type === 'combat');
  assert.ok(combat.weapons.some((weapon) => weapon.id === 'fists'));
  session = dispatch(session, { type: 'activity.event', event: { type: 'select:fists' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'attack' } });
  assert.ok(session.state.log.some((line) => line.includes('ИГРОК:')));
});

test('zombie roll scene can be resolved', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  let session = createSession(parsed.package.story, 1);
  session = dispatch(session, { type: 'goto', scene: '4' });
  assert.ok(currentScene(session).roll);
  session = dispatch(session, { type: 'roll' });
  assert.notEqual(session.state.scene, '4');
  assert.ok(session.state.log.some((line) => line.startsWith('БРОСОК')));
});

test('prebattle browning animation and damage are configured', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '182' });
  session = dispatch(session, { type: 'activity.start' });
  const state = session.state.activity?.state as {
    phase: string;
    config: { preDamage?: string; preDamageFrames?: string[] };
  };
  assert.equal(session.state.activity?.pluginId, 'zombie-prebattle');
  assert.equal(state.phase, 'rolling');
  assert.ok(state.config.preDamageFrames?.length);
  assert.equal(state.config.preDamage, '2d6+15');
  session = completePrebattle(session);
  assert.equal(session.state.scene, '182-choice');
  assert.ok((session.state.player.counters['pre-182-enemies'] ?? 0) <= 26);
});

test('attrition and horde scenes are migrated to activities', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.package.story.scenes['200-prebattle'].activity?.type, 'zombie-attrition');
  const combat17 = parsed.package.story.scenes['17'].activity?.config as {
    encounterId?: string;
    weapons?: { id: string }[];
  };
  assert.ok(!(combat17.weapons ?? []).some((weapon) => weapon.id === 'grenade'));
  assert.equal(combat17.encounterId, 'zombie-horde-17');
  assert.ok(!parsed.package.story.hiddenCounters?.includes('horde'));
});

test('combat attack is split into roll, resolve and enemy phases', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '8' });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'skip' } });
  session = completePrebattle(session);
  session = dispatch(session, { type: 'activity.event', event: { type: 'select:fists' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'attack' } });
  let state = session.state.activity?.state as { phase: string; pending?: unknown };
  assert.equal(state.phase, 'rolling');
  assert.ok(state.pending);
  session = dispatch(session, { type: 'activity.event', event: { type: 'attack:resolve' } });
  state = session.state.activity?.state as typeof state;
  assert.equal(state.phase, 'enemy');
  session = dispatch(session, { type: 'activity.event', event: { type: 'attack:enemy' } });
  state = session.state.activity?.state as typeof state;
  assert.ok(['fight', 'defeat'].includes(state.phase));
});

test('mandatory grenade prebattle consumes item and preStamina resolves', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '209' });
  session = {
    ...session,
    state: {
      ...session.state,
      player: { ...session.state.player, items: { ...session.state.player.items, grenade: { count: 1 } } },
    },
  };
  session = dispatch(session, { type: 'activity.start' });
  let state = session.state.activity?.state as { phase: string };
  assert.equal(session.state.activity?.pluginId, 'zombie-prebattle');
  assert.equal(state.phase, 'ready');
  session = dispatch(session, { type: 'activity.event', event: { type: 'use' } });
  session = completePrebattle(session);
  assert.equal(session.state.activity?.pluginId, 'zombie-combat');
  state = session.state.activity?.state as typeof state;
  assert.equal(state.phase, 'loadout');
  assert.equal(session.state.player.items.grenade, undefined);

  let staminaSession = createSession(parsed.package.story, 1, registry);
  staminaSession = dispatch(staminaSession, { type: 'goto', scene: '89' });
  staminaSession = dispatch(staminaSession, { type: 'activity.start' });
  assert.equal(staminaSession.state.activity?.pluginId, 'zombie-prebattle');
  staminaSession = dispatch(staminaSession, { type: 'activity.event', event: { type: 'use' } });
  staminaSession = completePrebattle(staminaSession);
  assert.equal(staminaSession.state.activity?.pluginId, 'zombie-combat');
  state = staminaSession.state.activity?.state as typeof state;
  assert.equal(state.phase, 'loadout');
  assert.equal(staminaSession.state.player.counters.stamina, 19);
});


test('attrition horde weakens the encounter before scene 17', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieAttritionPlugin, zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = {
    ...session,
    state: {
      ...session.state,
      player: { ...session.state.player, items: { ...session.state.player.items, grenade: { count: 2 } } },
    },
  };
  session = dispatch(session, { type: 'goto', scene: '200' });
  // Первый гранатный эффект запускается автоматически.
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'animate' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'resolve' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'finish' } });
  assert.equal(session.state.scene, '200-choice');
  const encounterCount = session.state.encounters?.['zombie-horde-17']?.count;
  assert.ok((encounterCount ?? 27) < 27);
  assert.equal((session.state.player.items.grenade as { count: number } | undefined)?.count, 1);
  session = dispatch(session, { type: 'choose', choiceId: 'choice-0' });
  assert.equal(session.state.scene, '200-prebattle');
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'animate' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'resolve' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'finish' } });
  assert.equal(session.state.scene, '108');
  assert.equal((session.state.player.items.grenade as { count: number } | undefined)?.count ?? 0, 0);

  let direct = createSession(parsed.package.story, 1, registry);
  direct = {
    ...direct,
    state: {
      ...direct.state,
      player: { ...direct.state.player, items: { ...direct.state.player.items, grenade: { count: 1 } } },
    },
  };
  direct = dispatch(direct, { type: 'goto', scene: '200' });
  direct = dispatch(direct, { type: 'activity.start' });
  direct = dispatch(direct, { type: 'activity.event', event: { type: 'start' } });
  direct = dispatch(direct, { type: 'activity.event', event: { type: 'animate' } });
  direct = dispatch(direct, { type: 'activity.event', event: { type: 'resolve' } });
  direct = dispatch(direct, { type: 'activity.event', event: { type: 'finish' } });
  direct = dispatch(direct, { type: 'choose', choiceId: 'choice-1' });
  assert.equal(direct.state.scene, '17');
});

test('roll_counter is deterministic with a seeded session', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const run = () => {
    let session = createSession(parsed.package.story, 4242);
    session = dispatch(session, { type: 'goto', scene: '99' });
    return session.state.player.counters.stamina;
  };
  assert.equal(run(), run());
});


test('attrition before scene 17 reduces the starting enemy count', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieAttritionPlugin, zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '253' });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'animate' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'resolve' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'finish' } });
  assert.equal(session.state.scene, '17');
  const reduced = session.state.encounters?.['zombie-horde-17']?.count ?? 27;
  assert.ok(reduced < 27);
  session = dispatch(session, { type: 'activity.start' });
  const combat = session.state.activity?.state as { enemyCount: number };
  assert.equal(combat.enemyCount, reduced);
});


test('once loot in scene 105 is granted only once', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieAttritionPlugin, zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '105' });
  assert.equal(session.state.player.items.submachine?.count, 1);
  session = dispatch(session, { type: 'goto', scene: '252' });
  session = dispatch(session, { type: 'goto', scene: '105' });
  assert.equal(session.state.player.items.submachine?.count, 1);
  assert.equal(session.state.player.items.ammo?.count, 1);
});

test('opened furniture prop persists across scene transitions', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieAttritionPlugin, zombiePrebattlePlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '105' });
  session = dispatch(session, { type: 'choose', choiceId: 'choice-0' });
  assert.equal(session.state.scene, '272');
  assert.deepEqual(session.state.openedProps?.['105'], ['coffer']);
  session = dispatch(session, { type: 'choose', choiceId: 'choice-0' });
  assert.equal(session.state.scene, '105');
  assert.deepEqual(session.state.openedProps?.['272'], ['cello-case']);
});

test('story damage uses a medkit before death', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  let session = createSession(parsed.package.story, 1);
  session = {
    ...session,
    state: {
      ...session.state,
      initialCounters: { ...(session.state.initialCounters ?? {}), stamina: 25 },
      player: {
        ...session.state.player,
        counters: { ...session.state.player.counters, stamina: 0 },
        items: { ...session.state.player.items, medkit: { count: 3 } },
      },
    },
  };
  session = dispatch(session, { type: 'goto', scene: '359' });
  assert.equal(session.state.scene, '359');
  assert.equal(session.state.player.counters.stamina, 25);
  assert.equal((session.state.player.items.medkit as { count: number } | undefined)?.count, 2);
});

test('first Boris and Gregor meeting uses dialogue view', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  for (const id of ['51', '131', '229', '329', '284', '28']) {
    assert.equal(scenes[id].view, 'dialogue', `scene ${id} must use dialogue view`);
    assert.ok((scenes[id].dialogue?.lines.length ?? 0) > 0, `scene ${id} must have dialogue lines`);
    assert.ok(scenes[id].dialogue?.cast?.boris?.portraits?.neutral);
  }
  assert.equal(scenes['391'].view, undefined);
  assert.ok(scenes['391'].image);
  assert.equal(scenes['51'].dialogue?.lines[0].speaker, 'РАССКАЗ');
});

test('Amy and Otto dialogue scenes use dialogue view', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  for (const id of ['19', '68', '72', '100', '161', '193', '264', '287', '333', '372', '400']) {
    assert.equal(scenes[id].view, 'dialogue', `scene ${id} must use dialogue view`);
    assert.ok(scenes[id].dialogue?.cast?.amy?.portraits?.neutral, `scene ${id} must have Amy portraits`);
    assert.ok((scenes[id].dialogue?.lines.length ?? 0) > 0);
  }
  assert.equal(scenes['194'].view, 'dialogue');
  assert.ok(scenes['194'].dialogue?.cast?.otto?.portraits?.smug);
  assert.equal(scenes['59'].view, 'dialogue');
  assert.equal(scenes['73'].view, 'dialogue');
  assert.ok(scenes['73'].dialogue?.cast?.otto?.portraits?.afraid);
  assert.equal(scenes['21'].view, 'dialogue');
  assert.ok(scenes['21'].dialogue?.cast?.otto?.portraits?.sad);
  assert.equal(scenes['345'].view, 'dialogue');
  assert.ok(scenes['345'].dialogue?.cast?.otto?.portraits?.concerned);
  assert.ok(scenes['59'].dialogue?.cast?.otto?.portraits?.angry);
  assert.equal(scenes['215'].view, 'dialogue');
  assert.ok(scenes['215'].dialogue?.cast?.boris?.portraits?.pleading);
  assert.equal(scenes['299'].view, 'dialogue');
  assert.ok(scenes['299'].dialogue?.cast?.otto?.portraits?.rage);
});

test('Otto dialogue in scene 194 offers three insult replies', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const line = parsed.package.story.scenes['194'].dialogue?.lines.find((item) => item.choices?.length);
  assert.equal(line?.choices?.length, 3);
  assert.ok(line?.choices?.some((reply) => reply.label.includes('мертвых лягушек')));
  assert.ok(line?.choices?.some((reply) => reply.label.includes('хлеву')));
  assert.ok(line?.choices?.some((reply) => reply.label.includes('прямой кишки')));
});

test('laptop and phone dialogue scenes expose scene objects', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const scenes = parsed.package.story.scenes;
  assert.deepEqual(scenes['77'].dialogue?.objects?.map((object) => object.id), ['laptop', 'phone']);
  assert.deepEqual(scenes['264'].dialogue?.objects?.map((object) => object.id), ['laptop']);
  assert.deepEqual(scenes['323'].dialogue?.objects?.map((object) => object.id), ['phone', 'laptop']);
  assert.equal(scenes['358'].view, 'dialogue');
});

test('scene 400 routes to 333 by kill count or note333, otherwise 165', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const make = (kills: number, note: boolean) => {
    let session = createSession(parsed.package.story, 1);
    session = {
      ...session,
      state: {
        ...session.state,
        scene: '400',
        visited: ['400'],
        player: {
          ...session.state.player,
          counters: { ...session.state.player.counters, zombiesKilled: kills },
          items: note ? { ...session.state.player.items, note333: { count: 1 } } : session.state.player.items,
        },
      },
    };
    session = dispatch(session, { type: 'advance' });
    return session.state.scene;
  };
  assert.equal(make(333, false), '333');
  assert.equal(make(332, true), '333');
  assert.equal(make(332, false), '165');
  assert.equal(make(333, true), '333');
});

test('prebattle stamina loss to zero becomes defeat or auto-medkit', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombiePrebattlePlugin, zombieCombatPlugin]);
  const run = (medkit: boolean) => {
    let session = createSession(parsed.package.story, 1, registry);
    session = dispatch(session, { type: 'goto', scene: '168' });
    session = {
      ...session,
      state: {
        ...session.state,
        player: {
          ...session.state.player,
          counters: { ...session.state.player.counters, stamina: 4 },
          items: medkit ? { medkit: { count: 1 } } : {},
        },
      },
    };
    session = dispatch(session, { type: 'activity.start' });
    session = dispatch(session, { type: 'activity.event', event: { type: 'use' } });
    session = completePrebattle(session);
    return session.state.activity?.state as { phase: string; stamina: number };
  };
  const defeated = run(false);
  assert.equal(defeated.phase, 'defeat');
  assert.equal(defeated.stamina, 0);
  const healed = run(true);
  assert.equal(healed.phase, 'loadout');
  assert.equal(healed.stamina, 20);
});
