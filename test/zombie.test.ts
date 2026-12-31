import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  createPluginRegistry,
  availableChoices,
  createSession,
  currentScene,
  dispatch,
} from '../lib/core';
import { zombieCombatPlugin, zombieAttritionPlugin } from '../lib/books/zombie/plugins';
import { parsePackageYaml } from '../lib/registry/package';
import { instructionForCore } from '../lib/coreInstructions';
import { withZombieStoryAmmoOption } from '../lib/zombieStoryAmmo';
import { withZombieStoryAutoMedkitOption } from '../lib/zombieStoryAutoMedkit';

const root = resolve(process.cwd(), 'games/zombie-blood');
const parsed = parsePackageYaml(
  readFileSync(resolve(root, 'game.yaml'), 'utf8'),
  readFileSync(resolve(root, 'story.yaml'), 'utf8'),
);

type TestSession = ReturnType<typeof createSession>;

/** Провести prebattle через новые фазы: кубик → эффект → пауза → завершение. */
function prebattlePhase(session: TestSession): string | undefined {
  const activity = session.state.activity;
  if (activity?.pluginId !== 'zombie-combat') return undefined;
  return (activity.state as { prebattle?: { phase?: string } }).prebattle?.phase;
}

function completePrebattle(session: TestSession): TestSession {
  let next = session;
  if (prebattlePhase(next) === undefined) return next;
  const phase = prebattlePhase(next);
  if (phase === 'ready') next = dispatch(next, { type: 'activity.event', event: { type: 'use' } });
  if (prebattlePhase(next) === 'rolling') next = dispatch(next, { type: 'activity.event', event: { type: 'animate' } });
  if (prebattlePhase(next) === 'animation') {
    next = dispatch(next, { type: 'activity.event', event: { type: 'resolve' } });
  }
  if (prebattlePhase(next) === 'result') {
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
  const registry = createPluginRegistry([zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '8' });
  session = dispatch(session, { type: 'activity.start' });
  let state = session.state.activity?.state as { enemyCount: number; stamina: number; phase: string; prebattle?: { phase: string } };
  assert.equal(session.state.activity?.pluginId, 'zombie-combat');
  assert.equal(state.phase, 'prebattle');
  assert.equal(state.prebattle?.phase, 'ready');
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

test('arcade grenade is a free action without an enemy counter', () => {
  const config = {
    enemy: { name: 'Зомби', count: 4, attack: 3, health: 1 },
    win: 'win', lose: 'lose',
    weapons: [{ id: 'fists', title: 'Кулаки', damage: '1d6' }],
    grenadeItem: 'grenade',
    grenadeDamage: '2d6+1',
    grenadeFreeAction: true,
  };
  const ctx = {
    rng: () => 0,
    now: () => 0,
    counters: { stamina: 20, grenade: 1 },
    initialCounters: { stamina: 20 },
    items: { grenade: { count: 1 } },
    flags: {},
    encounters: {},
    getAssetUrl: (path: string) => path,
  };
  let state = zombieCombatPlugin.createState!(config, ctx);
  state = zombieCombatPlugin.reduce(state, { type: 'start' }, ctx).state;
  state = zombieCombatPlugin.reduce(state, { type: 'use:grenade' }, ctx).state;
  state = zombieCombatPlugin.reduce(state, { type: 'attack:resolve' }, ctx).state;
  assert.equal(state.phase, 'fight');
  assert.equal(state.round, 1);
  assert.equal(state.stamina, 20);
  assert.ok(state.enemyCount < 4);
  assert.ok(!state.log.some((line) => line.startsWith('ОТВЕТ')));
});

test('zombie story auto-medkit option can disable healing at zero stamina', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const disabled = withZombieStoryAutoMedkitOption(parsed.package.story, false);
  assert.equal((disabled.scenes['8'].activity?.config as { autoMedkit?: boolean } | undefined)?.autoMedkit, false);
  assert.equal((parsed.package.story.scenes['8'].activity?.config as { autoMedkit?: boolean } | undefined)?.autoMedkit, undefined);

  const createState = (autoMedkit?: boolean) => zombieCombatPlugin.createState!(
    {
      enemy: { name: 'Зомби', count: 4, attack: 3, health: 1 },
      win: 'win', lose: 'lose',
      weapons: [{ id: 'fists', title: 'Кулаки', damage: '2d6+1' }],
      ...(autoMedkit === undefined ? {} : { autoMedkit }),
    },
    {
      rng: () => 0,
      now: () => 0,
      counters: { stamina: 0 },
      initialCounters: { stamina: 20 },
      items: { medkit: { count: 1 } },
      flags: {},
      encounters: {},
      getAssetUrl: (path: string) => path,
    },
  );
  const withHeal = createState();
  assert.equal(withHeal.phase, 'loadout');
  assert.equal(withHeal.autoMedkit, true);
  assert.equal(withHeal.stamina, 20);
  const noHeal = createState(false);
  assert.equal(noHeal.phase, 'defeat');
  assert.equal(noHeal.autoMedkit, false);
  assert.equal(noHeal.stamina, 0);
});

test('zombie story ammo option can be enabled without changing the default story', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const enabled = withZombieStoryAmmoOption(parsed.package.story, true);
  assert.equal((enabled.scenes['8'].activity?.config as { consumeAmmo?: boolean } | undefined)?.consumeAmmo, true);
  assert.equal((parsed.package.story.scenes['8'].activity?.config as { consumeAmmo?: boolean } | undefined)?.consumeAmmo, undefined);

  const registry = createPluginRegistry([zombieCombatPlugin]);
  const prepare = (story: typeof parsed.package.story) => {
    let session = createSession(story, 1, registry);
    session = dispatch(session, { type: 'goto', scene: '8' });
    session = dispatch(session, {
      type: 'effects',
      effects: [
        { type: 'add_item', id: 'ammo', count: 1 },
        { type: 'add_item', id: 'pistol', count: 1 },
      ],
    });
    session = dispatch(session, { type: 'activity.start' });
    session = dispatch(session, { type: 'activity.event', event: { type: 'skip' } });
    session = completePrebattle(session);
    session = dispatch(session, { type: 'activity.event', event: { type: 'select:pistol' } });
    return session;
  };

  const withAmmo = prepare(enabled);
  assert.equal(withAmmo.state.player.items.ammo?.count, 1);
  const spent = dispatch(withAmmo, { type: 'activity.event', event: { type: 'start' } });
  assert.equal(spent.state.player.items.ammo, undefined);
  assert.ok(spent.state.activity?.state && JSON.stringify(spent.state.activity.state).includes('ПАТРОНЫ'));

  const withoutAmmo = prepare(parsed.package.story);
  const kept = dispatch(withoutAmmo, { type: 'activity.event', event: { type: 'start' } });
  assert.equal(kept.state.player.items.ammo?.count, 1);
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

test('a single medkit is available during combat', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '13' });
  session = dispatch(session, {
    type: 'effects',
    effects: [
      { type: 'add_item', id: 'medkit', count: 1 },
      { type: 'set_counter', id: 'stamina', value: 10 },
    ],
  });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  const state = session.state.activity?.state as { hasMedkit: boolean; stamina: number; phase: string };
  assert.equal(state.phase, 'fight');
  assert.equal(state.hasMedkit, true);
  const view = zombieCombatPlugin.view?.(state as never);
  const combat = view?.body.find((node) => node.type === 'combat');
  assert.ok(combat && combat.actions?.some((action) => action.id === 'use:medkit'));
});

test('scene 218 consumes a medkit but only dies without one', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieCombatPlugin]);
  let withKit = createSession(parsed.package.story, 1, registry);
  withKit = dispatch(withKit, {
    type: 'effects',
    effects: [{ type: 'add_item', id: 'medkit', count: 1 }],
  });
  withKit = dispatch(withKit, { type: 'goto', scene: '218' });
  assert.equal(withKit.state.scene, '218');
  assert.equal(withKit.state.player.items.medkit?.count ?? 0, 0);

  let withoutKit = createSession(parsed.package.story, 1, registry);
  withoutKit = dispatch(withoutKit, { type: 'goto', scene: '218' });
  assert.equal(withoutKit.state.scene, '218_death');
});

test('multiple medkits can be used one by one in combat', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '13' });
  session = dispatch(session, {
    type: 'effects',
    effects: [
      { type: 'add_item', id: 'medkit', count: 2 },
      { type: 'set_counter', id: 'stamina', value: 10 },
    ],
  });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'use:medkit' } });
  let state = session.state.activity?.state as { medkits?: number; hasMedkit: boolean; stamina: number };
  assert.equal(state.medkits, 1);
  assert.equal(state.hasMedkit, true);
  assert.equal(session.state.player.items.medkit?.count, 1);

  const activity = session.state.activity!;
  session = {
    ...session,
    state: {
      ...session.state,
      activity: {
        ...activity,
        state: { ...(activity.state as Record<string, unknown>), stamina: 10 },
      },
    },
  };
  session = dispatch(session, { type: 'activity.event', event: { type: 'use:medkit' } });
  state = session.state.activity?.state as { medkits?: number; hasMedkit: boolean; stamina: number };
  assert.equal(state.medkits, 0);
  assert.equal(state.hasMedkit, false);
  assert.equal(session.state.player.items.medkit?.count ?? 0, 0);
});

test('scene 135 offers only the matching armor branch', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '135' });
  let choices = availableChoices(parsed.package.story, session.state).map((choice) => choice.id);
  assert.deepEqual(choices, ['choice-1']);

  session = dispatch(session, {
    type: 'effects',
    effects: [{ type: 'add_item', id: 'body_armor', count: 1 }],
  });
  choices = availableChoices(parsed.package.story, session.state).map((choice) => choice.id);
  assert.deepEqual(choices, ['choice-0']);
});

test('door states match the scene description', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const door = (id: string) => (parsed.package.story.scenes[id].props ?? [])
    .find((prop) => prop.image?.includes('/furniture/doors/'))?.image;
  assert.match(door('386') ?? '', /wooden-door-closed\.webp$/);
  assert.match(door('223') ?? '', /janitors-door-closed\.webp$/);
  assert.match(door('265') ?? '', /one-meter-door-closed\.webp$/);
  assert.match(door('362') ?? '', /safe-in-wall-closed\.webp$/);
  assert.match(door('25') ?? '', /white-door-closed\.webp$/);
  assert.match(door('47') ?? '', /white-door-closed\.webp$/);
  assert.match(door('160') ?? '', /white-door-closed\.webp$/);
  assert.match(door('107') ?? '', /gate-door-closed\.webp$/);
  assert.match(door('66') ?? '', /white-door-locked\.webp$/);
  assert.match(door('129') ?? '', /white-door-closed\.webp$/);
  assert.equal(door('158'), undefined);
  assert.equal(door('204'), undefined);
  assert.equal(door('237'), undefined);
  assert.equal(door('301'), undefined);
  assert.equal(door('222'), undefined);
  assert.equal(door('304'), undefined);
});

test('illustration and battle scenes do not duplicate doors', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const scene of Object.values(parsed.package.story.scenes)) {
    if (!scene.image && !scene.activity) continue;
    const doors = (scene.props ?? []).filter((prop) =>
      prop.id !== 'door-passage' && (prop.id?.startsWith('door-') || prop.image?.includes('/furniture/doors/')));
    assert.deepEqual(doors, [], `scene ${scene.id} duplicates a door over ${scene.image ? 'illustration' : 'battle'}`);
  }
});

test('door props use available furniture door assets', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  let count = 0;
  for (const scene of Object.values(parsed.package.story.scenes)) {
    for (const prop of [...(scene.props ?? []), ...(scene.prop ? [{ ...scene.prop, id: 'prop' }] : [])]) {
      if (!prop.image?.includes('/furniture/doors/')) continue;
      count += 1;
      assert.match(prop.image, /\/furniture\/doors\/[a-z0-9-]+\.webp$/);
      assert.ok(readFileSync(resolve(root, prop.image)));
    }
  }
  assert.ok(count >= 60);
});

test('zombie-blood has its own rules', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const rules = instructionForCore(parsed.package.story);
  assert.equal(rules.title, 'Правила «Кровь зомби»');
  assert.match(rules.text, /2d6/);
  assert.match(rules.text, /АПТЕЧКА/);
  assert.match(rules.text, /ГРАНАТЫ/);
  assert.match(rules.text, /БРАУНИНГ|Браунинг/);
  assert.doesNotMatch(rules.text, /минимум по одной штуке каждого вида/);
});

test('prebattle browning animation and damage are configured', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '182' });
  session = dispatch(session, { type: 'activity.start' });
  const state = session.state.activity?.state as {
    phase: string;
    prebattle?: { phase: string; config: { preDamage?: string; preDamageFrames?: string[] } };
  };
  assert.equal(session.state.activity?.pluginId, 'zombie-combat');
  assert.equal(state.phase, 'prebattle');
  assert.equal(state.prebattle?.phase, 'ready');
  assert.ok(state.prebattle?.config.preDamageFrames?.length);
  assert.equal(state.prebattle?.config.preDamage, '2d6+15');
  session = dispatch(session, { type: 'activity.event', event: { type: 'use' } });
  assert.equal(prebattlePhase(session), 'rolling');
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
  const registry = createPluginRegistry([zombieCombatPlugin]);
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
  const registry = createPluginRegistry([zombieCombatPlugin]);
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
  let state = session.state.activity?.state as { phase: string; prebattle?: { phase: string } };
  assert.equal(session.state.activity?.pluginId, 'zombie-combat');
  assert.equal(state.phase, 'prebattle');
  assert.equal(state.prebattle?.phase, 'ready');
  session = dispatch(session, { type: 'activity.event', event: { type: 'use' } });
  session = completePrebattle(session);
  assert.equal(session.state.activity?.pluginId, 'zombie-combat');
  state = session.state.activity?.state as typeof state;
  assert.equal(state.phase, 'loadout');
  assert.equal(session.state.player.items.grenade, undefined);

  let staminaSession = createSession(parsed.package.story, 1, registry);
  staminaSession = dispatch(staminaSession, { type: 'goto', scene: '89' });
  assert.equal(staminaSession.state.player.counters.stamina, 19);
  staminaSession = dispatch(staminaSession, { type: 'activity.start' });
  assert.equal(staminaSession.state.activity?.pluginId, 'zombie-combat');
  state = staminaSession.state.activity?.state as typeof state;
  assert.equal(state.phase, 'loadout');
  assert.equal(staminaSession.state.player.counters.stamina, 19);
});


test('scene 200 waits for the grenade button before applying damage', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieAttritionPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = {
    ...session,
    state: {
      ...session.state,
      player: { ...session.state.player, items: { ...session.state.player.items, grenade: { count: 2 } } },
    },
  };
  session = dispatch(session, { type: 'goto', scene: '200' });
  session = dispatch(session, { type: 'activity.start' });
  const activity = session.state.activity!;
  const view = zombieAttritionPlugin.view?.(activity.state as never);
  const combat = view?.body.find((node) => node.type === 'combat');
  assert.equal(combat?.autoAction, undefined);
  assert.ok(combat?.actions?.some((action) => action.id === 'start'));

  session = dispatch(session, { type: 'activity.event', event: { type: 'start' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'animate' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'resolve' } });
  const resultActivity = session.state.activity!;
  const resultView = zombieAttritionPlugin.view?.(resultActivity.state as never);
  const resultCombat = resultView?.body.find((node) => node.type === 'combat');
  assert.equal(resultCombat?.autoAction, undefined);
  assert.ok(resultCombat?.actions?.some((action) => action.id === 'finish'));
});

test('attrition horde weakens the encounter before scene 17', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieAttritionPlugin, zombieCombatPlugin]);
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
  assert.equal((session.state.player.items.grenade as { count: number } | undefined)?.count, 2);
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
  const registry = createPluginRegistry([zombieAttritionPlugin, zombieCombatPlugin]);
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
  const registry = createPluginRegistry([zombieAttritionPlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '105' });
  assert.equal(session.state.player.items.submachine?.count, 1);
  session = dispatch(session, { type: 'goto', scene: '252' });
  session = dispatch(session, { type: 'goto', scene: '105' });
  assert.equal(session.state.player.items.submachine?.count, 1);
  assert.equal(session.state.player.items.ammo?.count, 1);
});

test('every openProp target exists in the destination scene', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const scene of Object.values(parsed.package.story.scenes)) {
    for (const choice of scene.choices ?? []) {
      if (!choice.openProp || !choice.to) continue;
      const destination = parsed.package.story.scenes[choice.to];
      assert.ok(destination, `missing destination ${choice.to}`);
      assert.ok(
        (destination.props ?? []).some((prop) => prop.id === choice.openProp),
        `${scene.id} opens ${choice.openProp}, but ${choice.to} has no such prop`,
      );
    }
  }
});

test('dialogue scenes do not carry scene props', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const scene of Object.values(parsed.package.story.scenes)) {
    if (!scene.dialogue) continue;
    assert.deepEqual(scene.props ?? [], [], `dialogue scene ${scene.id} has furniture props`);
  }
  assert.equal(parsed.package.story.scenes['255'].props, undefined);
});

test('dice result prose is not duplicated in scene text', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  for (const scene of Object.values(parsed.package.story.scenes)) {
    assert.doesNotMatch(scene.text, /Если выпадет|Если выпало/i, `scene ${scene.id}`);
  }
});

test('opened furniture prop persists across scene transitions', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieAttritionPlugin, zombieCombatPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'goto', scene: '105' });
  session = dispatch(session, { type: 'choose', choiceId: 'choice-0' });
  assert.equal(session.state.scene, '272');
  assert.deepEqual(session.state.openedProps?.['105'], ['coffer', 'cello-case']);
  session = dispatch(session, { type: 'choose', choiceId: 'choice-0' });
  assert.equal(session.state.scene, '105');
  assert.deepEqual(session.state.openedProps?.['272'], ['cello-case', 'coffer']);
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

test('stamina-only scenes lose stamina on entry, then die or use a medkit', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieCombatPlugin]);
  const run = (medkit: boolean) => {
    let session = createSession(parsed.package.story, 1, registry);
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
    session = dispatch(session, { type: 'goto', scene: '168' });
    return session;
  };
  const defeated = run(false);
  assert.equal(defeated.state.status, 'lost');
  assert.equal(defeated.state.player.counters.stamina, 0);
  const healed = run(true);
  assert.equal(healed.state.status, 'active');
  assert.equal(healed.state.player.counters.stamina, 20);
  const afterStart = dispatch(healed, { type: 'activity.start' });
  assert.equal((afterStart.state.activity?.state as { phase: string }).phase, 'loadout');
});
