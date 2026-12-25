import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parsePackageYaml } from '../lib/core/package';
import { builtinPlugins } from '../lib/core/plugins';
import { createPluginRegistry, createSession, dispatch } from '../lib/core';
import { fishingChanceHit } from '../lib/core/fishingChance';
import { taphophobiaPlugin, type TaphophobiaConfig, type TaphophobiaState } from '../lib/core/plugins/taphophobia';
import type { PluginContext } from '../lib/core';

const gameYaml = readFileSync('games/taphophobia/game.yaml', 'utf8');
const storyYaml = readFileSync('games/taphophobia/story.yaml', 'utf8');
const parsed = parsePackageYaml(gameYaml, storyYaml);

function context(): PluginContext {
  return {
    rng: () => 0,
    now: () => 0,
    counters: { oxygen: 100, panic: 15, charge: 5, blood: 100 },
    initialCounters: {},
    items: {},
    flags: {},
    encounters: {},
    getAssetUrl: (path) => path,
  };
}

function create(config: TaphophobiaConfig, counters: Record<string, number> = {}): TaphophobiaState {
  const ctx = { ...context(), counters: { ...context().counters, ...counters } };
  return taphophobiaPlugin.createState!(config, ctx);
}

function reduce(state: TaphophobiaState, type: string) {
  return taphophobiaPlugin.reduce(state, { type }, context());
}

function outcome(result: { outcome?: unknown }): { result?: string } {
  return (result.outcome ?? {}) as { result?: string };
}

test('taphophobia: package has the full book graph and source opening chain', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  assert.equal(story.id, 'taphophobia');
  assert.deepEqual(story.stats?.blood?.hiddenUntilVisited, ['p101']);
  for (const [id, value] of [['p19', 1], ['p255', 2], ['p279', 0], ['p283', 0], ['p330', 3], ['p330_cloth', 3]] as const) {
    assert.ok(
      story.scenes[id].onEnter?.some((effect) => effect.type === 'set_counter' && effect.id === 'charge' && effect.value === value),
      `${id} charge ${value}`,
    );
  }
  assert.equal(story.theme, 'taphophobia');
  assert.equal(Object.keys(story.scenes).length, 378);
  for (const id of ['p36', 'p56', 'p73', 'p138', 'p213']) {
    const cast = story.scenes[id].dialogue?.cast?.biker;
    assert.ok(cast, `${id} biker cast`);
    assert.equal(cast.portraits?.neutral, 'assets/dialogue/biker/neutral.webp');
    for (const emotion of ['neutral', 'angry', 'furious', 'aggressive', 'menacing']) {
      assert.ok(cast.portraits?.[emotion], `${id} biker portrait ${emotion}`);
      assert.ok(existsSync(`games/taphophobia/${cast.portraits[emotion]}`), `${id} asset ${emotion}`);
    }
    assert.ok(story.scenes[id].dialogue?.lines.some((line) => line.actor === 'biker' && line.emotion), `${id} biker line`);
  }
  assert.equal(story.scenes.prologue.title, '136 · НАЧАЛО');
  assert.equal(story.scenes.prologue.choices?.[0]?.to, 'p138');
  assert.deepEqual(story.scenes.p138.choices?.map((choice) => choice.to), ['p73', 'p36']);
  assert.deepEqual(story.scenes.p36.choices?.map((choice) => choice.to), ['p56']);
  assert.deepEqual(story.scenes.p56.choices?.map((choice) => choice.to), ['p91', 'p213']);
  assert.deepEqual(story.scenes.p91.choices?.map((choice) => choice.to), ['p70', 'p150']);
  assert.equal(story.scenes.p91.title, 'ГЛАВА 77');
  assert.equal(story.scenes.p91.dialogue?.background, 'assets/dialogue/backgrounds/bar-ank.webp');
  assert.equal(story.scenes.p138.dialogue?.background, 'assets/dialogue/backgrounds/parking-lot.webp');
  assert.equal(story.scenes.p213.dialogue?.background, 'assets/dialogue/backgrounds/back-bar.webp');
  for (const [id, actor, prefix] of [
    ['p218', 'ex', 'ex'],
    ['p131', 'emergency', 'emergency_call'],
    ['p19', 'terror', 'terror_call'],
    ['p72', 'terror', 'terror_call'],
    ['p226', 'terror', 'terror_call'],
  ] as const) {
    const cast = story.scenes[id].dialogue?.cast?.[actor];
    assert.ok(cast?.portraits?.neutral, `${id} ${actor} neutral portrait`);
    for (const [emotion, path] of Object.entries(cast.portraits ?? {})) {
      assert.ok(existsSync(`games/taphophobia/${path}`), `${id} ${actor} ${emotion} asset`);
      assert.ok(path.startsWith(`assets/dialogue/${prefix}/`), `${id} ${actor} ${emotion} folder`);
    }
    assert.ok(story.scenes[id].dialogue?.lines.some((line) => line.actor === actor), `${id} ${actor} line`);
    if (actor === 'ex') assert.notEqual(cast.remote, true);
    else assert.equal(cast.remote, true, `${id} ${actor} phone portrait`);
  }
  for (const [actor, prefix, remote, ids] of [
    ['radio', 'radio', true, ['p255', 'radio_mg']],
    ['guard', 'guard', false, ['p337', 'p338', 'p346', 'p371']],
    ['rasporad', 'rasporad', false, ['p332', 'p345', 'p350', 'p351', 'p362', 'p366', 'p372', 'p382', 'p383', 'p388', 'p392', 'p395']],
  ] as const) {
    for (const id of ids) {
      const cast = story.scenes[id].dialogue?.cast?.[actor];
      assert.ok(cast?.portraits?.neutral, `${id} ${actor} neutral portrait`);
      assert.equal(Boolean(cast.remote), remote, `${id} ${actor} remote flag`);
      for (const [emotion, path] of Object.entries(cast.portraits ?? {})) {
        assert.ok(existsSync(`games/taphophobia/${path}`), `${id} ${actor} ${emotion} asset`);
        assert.ok(path.startsWith(`assets/dialogue/${prefix}/`), `${id} ${actor} ${emotion} folder`);
      }
      assert.ok(story.scenes[id].dialogue?.lines.some((line) => line.actor === actor), `${id} ${actor} line`);
    }
  }
  assert.equal(story.scenes.p291.dialogue?.background, 'assets/dialogue/backgrounds/therapist-office.webp');
  assert.equal(story.scenes.p18.dialogue?.background, 'assets/dialogue/backgrounds/coffin.webp');
  assert.equal(story.scenes.p128.dialogue?.background, 'assets/dialogue/backgrounds/boiler-room.webp');
  for (const id of ['p101', 'p233', 'p136', 'p199', 'p17', 'p121', 'p46']) {
    assert.equal(story.scenes[id].view, 'dialogue', `${id} wake scene should be dialogue`);
    assert.equal(story.scenes[id].dialogue?.background, 'assets/dialogue/backgrounds/darkness.webp', `${id} darkness backdrop`);
  }
  for (const id of ['p130', 'p164', 'p118', 'p250']) {
    assert.equal(story.scenes[id].view, 'dialogue', `${id} hub scene should be dialogue`);
    assert.equal(story.scenes[id].dialogue?.background, 'assets/dialogue/backgrounds/darkness.webp', `${id} pre-phone darkness backdrop`);
  }
  assert.equal(Object.values(story.scenes).filter((scene) => scene.dialogue?.background).length, 50);
  for (const id of ['p291', 'p177', 'p318', 'p287', 'p47', 'therapy_mg', 'breath_tutorial_retry']) {
    const cast = story.scenes[id].dialogue?.cast?.therapist;
    assert.ok(cast?.portraits?.neutral, `${id} therapist neutral portrait`);
    assert.ok(existsSync(`games/taphophobia/${cast.portraits.neutral}`), `${id} therapist asset`);
  }
  for (const id of ['p291', 'p177', 'p318', 'p287', 'p47']) {
    assert.equal(story.scenes[id].view, 'dialogue', `${id} should be therapist dialogue`);
    assert.ok(story.scenes[id].dialogue?.lines.length, `${id} therapist dialogue lines`);
  }
  for (const id of ['p70', 'p150', 'p264', 'p329', 'p45', 'p220']) {
    assert.equal(story.scenes[id].view, 'dialogue', `${id} should be dialogue`);
    assert.ok(story.scenes[id].dialogue?.lines.length, `${id} dialogue lines`);
  }
  assert.equal(story.scenes.authors.title, 'ОБ АВТОРАХ');
  assert.deepEqual(story.scenes.authors.choices?.map((choice) => choice.to), [
    'authors-preface', 'authors-legal', 'authors-age', 'authors-history', 'authors-contact',
  ]);
  assert.match(story.scenes.authors.text, /Алиса Глебова/);
  assert.match(story.scenes['authors-preface'].text, /Знакомо ли вам чувство/);
  assert.match(story.scenes['authors-legal'].text, /Creative Commons Attribution/);
  assert.match(story.scenes['authors-age'].text, /до 18-ти лет/);
  assert.match(story.scenes['authors-history'].text, /Михаил Шаламов/);
  assert.match(story.scenes['authors-contact'].text, /taphophobia/);
  for (const id of ['p42', 'p87', 'p90', 'p301', 'p401']) {
    assert.equal(story.scenes[id].ending, 'won', id);
  }
  const dialogueScenes = Object.values(story.scenes).filter((scene) => scene.view === 'dialogue');
  assert.equal(dialogueScenes.length, 68);
  assert.ok(dialogueScenes.every((scene) => Boolean(scene.dialogue?.lines.length)));
  assert.ok(builtinPlugins.some((plugin) => plugin.manifest.id === 'taphophobia'));
});

test('taphophobia: every graph transition points to an existing scene', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  for (const [id, scene] of Object.entries(story.scenes)) {
    assert.ok(scene.text.trim().length > 0, `empty text in ${id}`);
    for (const choice of scene.choices ?? []) {
      assert.ok(choice.label.trim().length > 0, `empty choice label in ${id}`);
      assert.ok(choice.to && story.scenes[choice.to], `${id} -> ${choice.to}`);
    }
  }
  const won = Object.values(story.scenes).filter((scene) => scene.ending === 'won');
  const lost = Object.values(story.scenes).filter((scene) => scene.ending === 'lost');
  assert.equal(won.length, 5);
  assert.equal(lost.length, 63);
});

test('taphophobia: mini-games are embedded into source pages and configs are valid', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const registry = createPluginRegistry(builtinPlugins);
  const ctx = context();
  const modes = new Set<string>();
  let activityCount = 0;
  for (const scene of Object.values(story.scenes)) {
    if (!scene.activity || scene.activity.type !== 'taphophobia') continue;
    activityCount += 1;
    const config = scene.activity.config as unknown as TaphophobiaConfig;
    modes.add(config.mode);
    assert.deepEqual(registry.get('taphophobia')?.validate?.(config) ?? [], [], `invalid config ${scene.id}`);
    assert.ok(story.scenes[config.success], `${scene.id}: success ${config.success}`);
    if (config.failure) assert.ok(story.scenes[config.failure], `${scene.id}: failure ${config.failure}`);
    const state = taphophobiaPlugin.createState!(config, ctx);
    const view = taphophobiaPlugin.view!(state);
    assert.equal(view.presentation, 'taphophobia', scene.id);
  }
  assert.equal(activityCount, 19);
  for (const mode of ['breath', 'nails', 'phone', 'roulette', 'wound', 'pick']) {
    assert.ok(modes.has(mode), `missing mode ${mode}`);
  }
  for (const id of ['p45', 'p91', 'p218', 'p220', 'p264']) {
    const cast = story.scenes[id].dialogue?.cast;
    assert.ok(cast?.friend1 && cast?.friend2, `${id} should have both friends`);
    for (const actor of ['friend1', 'friend2']) {
      const portraits = cast?.[actor]?.portraits;
      assert.ok(portraits?.neutral, `${id} ${actor} neutral portrait`);
      assert.ok(existsSync(`games/taphophobia/${portraits.neutral}`), `${id} ${actor} asset`);
    }
    assert.ok(story.scenes[id].dialogue?.lines.some((line) => line.actor === 'friend1' || line.actor === 'friend2'));
  }
  assert.equal(story.scenes.p250.choices?.[0]?.to, 'p265');
  assert.equal(story.scenes.p250.choices?.[1]?.to, 'p48');
  assert.equal(story.scenes.p48.choices?.[0]?.to, 'p165');
  assert.equal(story.scenes.p48.choices?.[2]?.to, 'p306');
  assert.equal(story.scenes.p306.choices?.[0]?.to, 'p198');
  assert.equal(story.scenes.p198.choices?.[0]?.to, 'coffin_mg');
  assert.equal(story.scenes.p51.choices?.[0]?.to, 'p286');
  assert.equal(story.scenes.p51.choices?.[1]?.to, 'p262');
  assert.equal(story.scenes.p198.choices?.[0]?.to, 'coffin_mg');
  assert.equal(story.scenes.coffin_mg.activity?.config?.mode, 'nails');
  assert.equal(story.scenes.coffin_mg.activity?.config?.success, 'p51');
  assert.equal((story.scenes.coffin_mg.activity?.config as { nails?: unknown[] } | undefined)?.nails?.length, 4);
  assert.equal((story.scenes.coffin_mg.activity?.config as { nails?: { initialState?: number }[] } | undefined)?.nails?.[0]?.initialState, 2);
  assert.equal((story.scenes.coffin_mg.activity?.config as { nails?: { speed?: number }[] } | undefined)?.nails?.[0]?.speed, 150);
  assert.equal(story.scenes.p96.activity?.config?.mode, 'pick');
  assert.equal(story.scenes.p96.activity?.config?.success, 'p282');
  assert.equal(story.scenes.p96.activity?.config?.failure, 'p30');
  assert.equal(story.scenes.p96.activity?.config?.steps, 4);
  assert.equal(story.scenes.p96.choices, undefined);
  assert.equal(story.scenes.p305.choices?.[0]?.to, 'p207');
  assert.equal(story.scenes.p305.choices?.[1]?.to, 'p219');
  assert.equal(story.scenes.p219.choices?.[0]?.to, 'warn_p219');
  assert.ok(story.scenes.p219.onEnter?.some((effect) => effect.type === 'add_counter' && effect.id === 'blood' && effect.delta === -10));
  assert.equal(story.scenes.p219.choices?.[1]?.to, 'p270');
  assert.equal(story.scenes.p219.choices?.[2]?.to, 'p200');
  assert.equal(story.scenes.p227.choices?.[0]?.to, 'p311');
  assert.equal(story.scenes.p311.choices?.[0]?.to, 'p207');
  assert.equal(story.scenes.p311.choices?.[1]?.to, 'warn_p311');
  assert.equal(story.scenes.p311.choices?.[2]?.to, 'p270');
  assert.equal(story.scenes.p330.choices?.[0]?.to, 'p304');
  assert.equal(story.scenes.p17.choices?.[0]?.to, 'breath_mg');
  assert.equal(story.scenes.p17.choices?.[1]?.to, 'warn_p17');
  assert.equal(story.scenes.p17.choices?.[2]?.to, 'p211');
  assert.equal(story.scenes.p186.choices?.[0]?.to, 'p304');
  for (const id of ['p265', 'p304', 'p124']) {
    assert.equal(story.scenes[id].activity?.config?.mode, 'phone', `${id} is phone minigame`);
    assert.equal(story.scenes[id].activity?.autoStart, true, `${id} auto-start`);
  }
  assert.equal((story.scenes.p265.activity?.config as { pin?: string; pinUnlockTarget?: string; success?: string } | undefined)?.pin, '2012');
  assert.equal((story.scenes.p265.activity?.config as { pinUnlockTarget?: string } | undefined)?.pinUnlockTarget, 'p35');
  assert.equal((story.scenes.p265.activity?.config as { success?: string } | undefined)?.success, 'p35');
  assert.equal(story.scenes.p35.choices?.[0]?.to, 'p227');
  assert.equal((story.scenes.p304.activity?.config as { startScreen?: string } | undefined)?.startScreen, 'contacts');
  assert.equal(story.scenes.p44.choices?.[2]?.to, 'radio_mg');
  assert.equal(story.scenes.radio_mg.view, 'dialogue');
  assert.equal(story.scenes.radio_mg.activity, undefined);
  assert.equal(story.scenes.radio_mg.dialogue?.lines.filter((line) => line.choices?.length).length, 2);
  assert.equal(story.scenes.radio_mg.choices?.[0]?.to, 'p255');
  assert.equal(story.scenes.radio_mg.choices?.[1]?.to, 'p331');
  assert.equal(story.scenes.p291.choices?.[0]?.to, 'p121');
  assert.equal(story.scenes.p291.choices?.[1]?.to, 'p177');
  assert.equal(story.scenes.p291.choices?.[2]?.to, 'therapy_mg');
  assert.equal(story.effects?.stress_vulnerable?.title, 'СТРЕСС ×2');
  assert.equal(story.scenes.therapy_mg.activity, undefined, 'therapy is a dialogue quiz, not an activity');
  assert.equal(story.scenes.therapy_mg.view, 'dialogue');
  assert.equal(story.scenes.therapy_mg.dialogue?.lines.filter((line) => line.choices?.length).length, 3);
  assert.equal(story.scenes.therapy_mg.dialogue?.background, 'assets/dialogue/backgrounds/therapist-office.webp');
  assert.equal(story.scenes.therapy_mg.choices?.[0]?.to, 'p52');
  assert.equal(story.scenes.therapy_mg.choices?.[1]?.to, 'p177');
  assert.equal(story.scenes.p52.activity?.config?.mode, 'breath');
  assert.equal(story.scenes.p52.activity?.config?.tutorial, true);
  assert.equal(story.scenes.p52.activity?.config?.success, 'p17');
  assert.equal(story.scenes.p52.activity?.config?.failure, 'breath_tutorial_retry');
  assert.equal(story.scenes.breath_tutorial_retry.view, 'dialogue');
  assert.equal(story.scenes.breath_tutorial_retry.choices?.[0]?.to, 'p52');
  assert.equal(story.scenes.breath_tutorial_retry.ending, undefined);
  assert.ok(story.hiddenCounters?.includes('therapy_correct'));
  assert.ok(story.hiddenCounters?.includes('radio_correct'));
  assert.equal(story.scenes.p282.choices?.[0]?.to, 'p65');
  assert.equal(story.scenes.p310.choices?.[0]?.to, 'p295');
  assert.equal(story.scenes.p305.choices?.[0]?.to, 'p207');
  assert.equal(story.scenes.p305.choices?.[1]?.to, 'p219');
  assert.equal(story.scenes.p200.choices?.[0]?.to, 'wound_mg');
  assert.equal(story.scenes.p200.choices?.[1]?.to, 'warn_wound');
  assert.equal(story.scenes.p200.choices?.[2]?.to, 'p34');
  assert.equal(story.scenes.p200.choices?.[3]?.to, 'wound_cloth_mg');
  assert.equal((story.scenes.wound_mg.activity?.config as { bloodCost?: number } | undefined)?.bloodCost, 10);
  assert.equal((story.scenes.wound_cloth_mg.activity?.config as { chance?: number; bloodCost?: number; success?: string } | undefined)?.chance, 0.35);
  assert.equal((story.scenes.wound_cloth_mg.activity?.config as { bloodCost?: number } | undefined)?.bloodCost, 15);
  assert.equal((story.scenes.wound_mg.activity?.config as { tensionMin?: number; tensionMax?: number } | undefined)?.tensionMin, 55);
  assert.equal((story.scenes.wound_mg.activity?.config as { tensionMin?: number; tensionMax?: number } | undefined)?.tensionMax, 75);
  assert.equal((story.scenes.wound_cloth_mg.activity?.config as { tensionMin?: number; tensionMax?: number } | undefined)?.tensionMin, 65);
  assert.equal((story.scenes.wound_cloth_mg.activity?.config as { tensionMin?: number; tensionMax?: number } | undefined)?.tensionMax, 75);
  assert.equal((story.scenes.wound_cloth_mg.activity?.config as { success?: string } | undefined)?.success, 'p330_cloth');
  assert.equal(story.scenes.p330_cloth.choices?.[0]?.to, 'p304');
  assert.equal(story.scenes.warn_wound.next, 'p200');
  assert.equal(story.scenes.p118.choices?.[0]?.to, 'p118_retry');
  assert.equal(story.scenes.p118_retry.choices?.[0]?.to, 'p118_retry_2');
  assert.equal(story.scenes.p118_retry_2.choices?.[0]?.to, 'p250');
  assert.equal(story.scenes.p118_retry_2.choices?.[1]?.to, 'p164');
  const rouletteRounds: [string, 'player' | 'host', number, string, string][] = [
    ['p347', 'player', 1, 'p335', 'p340'],
    ['p335', 'host', 1, 'p345', 'p360'],
    ['p345', 'player', 2, 'p382', 'p340'],
    ['p382', 'host', 2, 'p332', 'p360'],
    ['p332', 'player', 3, 'p352', 'p340'],
    ['p352', 'host', 3, 'p392', 'p360'],
    ['p392', 'player', 4, 'p394', 'p340'],
    ['p394', 'host', 4, 'p350', 'p360'],
    ['p350', 'player', 5, 'p370', 'p340'],
    ['p370', 'host', 5, 'p366', 'p338'],
  ];
  for (const [id, turn, bullets, success, failure] of rouletteRounds) {
    const config = story.scenes[id].activity?.config as {
      mode?: string; turn?: string; bulletCount?: number; success?: string; failure?: string;
    } | undefined;
    assert.equal(config?.mode, 'roulette', id);
    assert.equal(config?.turn, turn, id);
    assert.equal(config?.bulletCount, bullets, id);
    assert.equal(config?.success, success, id);
    assert.equal(config?.failure, failure, id);
  }
  assert.equal((story.scenes.p350.activity?.config as { doubleTarget?: string } | undefined)?.doubleTarget, 'p333');
});

test('taphophobia: a full story route reaches an ending through the book graph', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  const choose = (id: string) => { session = dispatch(session, { type: 'choose', choiceId: id }); };
  choose('c1'); // prologue -> 114
  assert.equal(session.state.scene, 'p138');
  choose('c1'); // 114 -> 59
  choose('c1'); // 59 -> 42
  assert.equal(session.state.scene, 'p56');
  choose('c1'); // 42 -> 77 (bar)
  assert.equal(session.state.scene, 'p91');
  choose('c1'); // 77 -> 56
  choose('c1'); // 56 -> 86
  choose('c1'); // 86 -> 13
  choose('c1'); // 13 -> 87
  choose('c1'); // 87 -> 209
  choose('c1-safe'); // 209 -> 187 (scream, not lethal yet)
  assert.equal(session.state.scene, 'warn_p233');
  assert.equal(parsed.package.story.scenes.warn_p233.heartbeat, true);
  session = dispatch(session, { type: 'advance' });
  assert.equal(session.state.scene, 'p233');
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'panic', value: 90 }] });
  choose('c1-lethal');
  assert.equal(session.state.scene, 'p211');
});

test('taphophobia: wrong panic choices warn first and only kill at the limits', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  const cases: { scene: string; safe: string; lethal: string; warning: string; death: string; oxygen: boolean }[] = [
    { scene: 'p233', safe: 'c1-safe', lethal: 'c1-lethal', warning: 'warn_p233', death: 'p211', oxygen: true },
    { scene: 'p121', safe: 'c2-safe', lethal: 'c2-lethal', warning: 'warn_p121', death: 'p211', oxygen: true },
    { scene: 'p46', safe: 'c2-safe', lethal: 'c2-lethal', warning: 'warn_p46', death: 'p211', oxygen: false },
    { scene: 'p17', safe: 'c2-safe', lethal: 'c2-lethal', warning: 'warn_p17', death: 'p211', oxygen: true },
    { scene: 'p326', safe: 'c2-safe', lethal: 'c2-lethal', warning: 'warn_p326', death: 'p131', oxygen: false },
    { scene: 'p219', safe: 'c1-safe', lethal: 'c1-lethal', warning: 'warn_p219', death: 'p270', oxygen: false },
    { scene: 'p311', safe: 'c2-safe', lethal: 'c2-lethal', warning: 'warn_p311', death: 'p270', oxygen: false },
  ];
  for (const item of cases) {
    let session = createSession(parsed.package.story, 42, registry);
    session = dispatch(session, { type: 'goto', scene: item.scene });
    session = dispatch(session, { type: 'choose', choiceId: item.safe });
    assert.equal(session.state.scene, item.warning, `${item.scene} warning`);
    assert.equal(session.state.player.counters.oxygen, item.oxygen ? 90 : 98, `${item.scene} oxygen`);
    assert.equal(session.state.player.counters.panic, 27, `${item.scene} panic`);
    session = dispatch(session, { type: 'advance' });
    assert.equal(session.state.scene, item.scene, `${item.scene} return`);
    session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'panic', value: 90 }] });
    session = dispatch(session, { type: 'choose', choiceId: item.lethal });
    assert.equal(session.state.scene, item.death, `${item.scene} lethal`);
  }
  const transitionCosts = parsed.package.story.transitionCosts ?? [];
  assert.equal(transitionCosts[0]?.counter, 'oxygen');
  assert.equal(transitionCosts[0]?.amount, 1);
  assert.equal(transitionCosts[0]?.deathScene, 'oxygen_death');
  assert.equal(transitionCosts[0]?.unlessFlag, 'breath_calm');
  assert.equal(transitionCosts[1]?.counter, 'blood');
  assert.equal(transitionCosts[1]?.amount, 1);
  assert.equal(transitionCosts[1]?.deathScene, 'p34');
  assert.equal(transitionCosts[1]?.unlessFlag, 'wound_stopped');
  assert.deepEqual(transitionCosts[1]?.if, { visited: 'p101' });
  assert.equal(parsed.package.story.scenes.p164.choices?.[0]?.to, 'p53');
  assert.equal(parsed.package.story.scenes.p207.choices?.[1]?.to, 'p300');
  assert.equal(parsed.package.story.scenes.warn_breath.next, 'p17');
});

test('taphophobia: refusing therapy removes immediate panic and doubles later stress gains', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  session = dispatch(session, { type: 'goto', scene: 'p291' });
  session = dispatch(session, { type: 'choose', choiceId: 'c1' });
  assert.equal(session.state.scene, 'p121');
  assert.equal(session.state.player.counters.panic, 16);
  assert.equal(session.state.flags.effect_stress_vulnerable, true);

  session = dispatch(session, { type: 'goto', scene: 'p46' });
  session = dispatch(session, { type: 'choose', choiceId: 'c2-safe' });
  assert.equal(session.state.scene, 'warn_p46');
  assert.equal(session.state.player.counters.panic, 42);
  session = dispatch(session, { type: 'advance' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'panic', value: 80 }] });
  session = dispatch(session, { type: 'choose', choiceId: 'c2-lethal' });
  assert.equal(session.state.scene, 'p211');
});

test('taphophobia: every scene transition spends oxygen and zero triggers suffocation', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  assert.equal(session.state.player.counters.oxygen, 100);
  session = dispatch(session, { type: 'goto', scene: 'p233' });
  assert.equal(session.state.player.counters.oxygen, 99);
  session = dispatch(session, { type: 'goto', scene: 'p233' });
  assert.equal(session.state.player.counters.oxygen, 99, 'same scene does not spend oxygen');
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'oxygen', value: 1 }] });
  session = dispatch(session, { type: 'goto', scene: 'p138' });
  assert.equal(session.state.scene, 'oxygen_death');
  assert.equal(session.state.status, 'lost');
  assert.equal(session.state.player.counters.oxygen, 0);
});

test('taphophobia: leaving an activity for a scene also spends oxygen', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  session = dispatch(session, { type: 'goto', scene: 'p265' });
  assert.equal(session.state.player.counters.oxygen, 99);
  session = dispatch(session, { type: 'activity.start' });
  for (const digit of '2012') {
    session = dispatch(session, { type: 'activity.event', event: { type: `phone:digit:${digit}` } });
  }
  assert.equal(session.state.scene, 'p35');
  assert.equal(session.state.player.counters.oxygen, 98);
});

test('taphophobia: each failed attempt to break the cuffs costs one blood', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  session = dispatch(session, { type: 'goto', scene: 'p118' });
  assert.equal(session.state.player.counters.blood, 99);
  session = dispatch(session, { type: 'choose', choiceId: 'c1' });
  assert.equal(session.state.scene, 'p118_retry');
  assert.equal(session.state.player.counters.blood, 98);
  session = dispatch(session, { type: 'choose', choiceId: 'c1' });
  assert.equal(session.state.scene, 'p118_retry_2');
  assert.equal(session.state.player.counters.blood, 97);
});

test('taphophobia: coffin stress raises panic each transition and is removed by breathing or pills', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  session = dispatch(session, { type: 'goto', scene: 'p101' });
  assert.equal(session.state.flags.effect_stress_vulnerable, true);
  assert.equal(session.state.player.counters.panic, 15);
  session = dispatch(session, { type: 'goto', scene: 'p233' });
  assert.equal(session.state.player.counters.panic, 16);

  let breathing = createSession(parsed.package.story, 42, registry);
  breathing = dispatch(breathing, { type: 'goto', scene: 'breath_mg' });
  breathing = dispatch(breathing, { type: 'activity.start' });
  breathing = dispatch(breathing, { type: 'activity.event', event: { type: 'breath:success' } });
  assert.equal(breathing.state.flags.effect_stress_vulnerable, false);
  const panicAfterBreath = breathing.state.player.counters.panic;
  breathing = dispatch(breathing, { type: 'goto', scene: 'p233' });
  assert.equal(breathing.state.player.counters.panic, panicAfterBreath);

  let pills = createSession(parsed.package.story, 42, registry);
  pills = dispatch(pills, { type: 'goto', scene: 'p101' });
  pills = dispatch(pills, { type: 'goto', scene: 'p46' });
  pills = dispatch(pills, { type: 'choose', choiceId: 'c1' });
  assert.equal(pills.state.flags.effect_stress_vulnerable, false);
  const panicAfterPills = pills.state.player.counters.panic;
  pills = dispatch(pills, { type: 'goto', scene: 'p233' });
  assert.equal(pills.state.player.counters.panic, panicAfterPills);
});

test('taphophobia: successful breathing stops transition oxygen loss', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  session = dispatch(session, { type: 'goto', scene: 'breath_mg' });
  assert.equal(session.state.player.counters.oxygen, 99);
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'breath:success' } });
  assert.equal(session.state.scene, 'p181');
  assert.equal(session.state.flags.breath_calm, true);
  assert.equal(session.state.player.counters.oxygen, 99);
  session = dispatch(session, { type: 'goto', scene: 'p233' });
  assert.equal(session.state.player.counters.oxygen, 99, 'transitions no longer drain oxygen');
  session = dispatch(session, { type: 'choose', choiceId: 'c1-safe' });
  assert.equal(session.state.player.counters.oxygen, 91, 'wrong choices still cost oxygen');
  session = dispatch(session, { type: 'goto', scene: 'p233' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'oxygen', value: 5 }] });
  session = dispatch(session, { type: 'choose', choiceId: 'c1-lethal' });
  assert.equal(session.state.scene, 'oxygen_death');
});

test('taphophobia: opening transitions follow the source page links', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  const choose = (id: string) => { session = dispatch(session, { type: 'choose', choiceId: id }); };
  choose('c1'); // 136 -> 114
  assert.equal(session.state.scene, 'p138');
  choose('c2'); // 114 -> 22
  assert.equal(session.state.scene, 'p36');
  choose('c1'); // 22 -> 42
  assert.equal(session.state.scene, 'p56');
  choose('c2'); // 42 -> 189 (follow biker)
  assert.equal(session.state.scene, 'p213');

  session = createSession(parsed.package.story, 42, registry);
  choose('c1');
  choose('c1');
  choose('c1');
  assert.equal(session.state.scene, 'p56');
  choose('c1');
  assert.equal(session.state.scene, 'p91');
  choose('c2');
  assert.equal(session.state.scene, 'p150');
});

test('taphophobia: breathing timing success and failure consume the stage', () => {
  const config: TaphophobiaConfig = {
    mode: 'breath', success: 'coffin_mg', failure: 'death_coffin', steps: 1, chance: 0.5, maxMisses: 2,
  };
  const state = create(config);
  const won = taphophobiaPlugin.reduce(state, { type: 'stop-chance:50' }, context());
  assert.equal(won.status, 'completed');
  assert.equal(outcome(won).result, 'success');
  assert.ok(won.effects.some((effect) => effect.type === 'goto' && effect.scene === 'coffin_mg'));

  const lost = taphophobiaPlugin.reduce(
    taphophobiaPlugin.reduce(create(config), { type: 'stop-chance:0' }, context()).state,
    { type: 'stop-chance:0' },
    context(),
  );
  assert.equal(lost.status, 'completed');
  assert.equal(outcome(lost).result, 'failure');
});

test('taphophobia: breathing penalties restart without ending the activity', () => {
  const config: TaphophobiaConfig = { mode: 'breath', success: 'hub', failure: 'dead', steps: 1, chance: 0.5, maxMisses: 2 };
  const tutorial = create({ ...config, tutorial: true }, { oxygen: 100, panic: 15 });
  const tutorialResult = taphophobiaPlugin.reduce(tutorial, { type: 'breath:penalty' }, context());
  assert.equal(tutorialResult.status, 'active');
  assert.equal(tutorialResult.effects.filter((effect) => effect.type === 'set_counter' && effect.id === 'oxygen').length, 1);
  assert.equal(tutorialResult.state.oxygen, 100);
  const game = create(config, { oxygen: 100, panic: 15 });
  const gameResult = taphophobiaPlugin.reduce(game, { type: 'breath:penalty' }, context());
  assert.equal(gameResult.status, 'active');
  assert.equal(gameResult.state.oxygen, 92);
  assert.equal(gameResult.state.panic, 27);
});

test('taphophobia: breath failure uses the same oxygen/panic warning rule', () => {
  const config: TaphophobiaConfig = {
    mode: 'breath', success: 'hub', failure: 'dead', failureWarning: 'warn_breath',
    steps: 1, chance: 0.5, maxMisses: 2,
  };
  const warned = taphophobiaPlugin.reduce(create(config, { oxygen: 100, panic: 15 }), { type: 'breath:failure' }, context());
  assert.equal(warned.status, 'completed');
  assert.equal(outcome(warned).result, 'failure');
  assert.equal(warned.state.oxygen, 92);
  assert.equal(warned.state.panic, 27);
  assert.ok(warned.effects.some((effect) => effect.type === 'goto' && effect.scene === 'warn_breath'));
  const fatal = taphophobiaPlugin.reduce(create(config, { oxygen: 8, panic: 15 }), { type: 'breath:failure' }, context());
  assert.equal(fatal.status, 'completed');
  assert.ok(fatal.effects.some((effect) => effect.type === 'goto' && effect.scene === 'dead'));
  const debuffed = taphophobiaPlugin.reduce(
    create(config, { oxygen: 100, panic: 15 }),
    { type: 'breath:failure' },
    { ...context(), flags: { effect_stress_vulnerable: true } },
  );
  assert.equal(debuffed.state.panic, 39);
  assert.equal(debuffed.state.oxygen, 92);
});

test('taphophobia: phone calls do not spend charge outside story directions', () => {
  const config: TaphophobiaConfig = {
    mode: 'phone', success: 'police_call', failure: 'phone_fail',
    contacts: [
      { id: 'wrong', label: 'Неверный номер', reply: 'Гудки.' },
      { id: 'police', label: 'Служба спасения', target: true },
    ],
  };
  let state = create(config, { charge: 2 });
  let result = taphophobiaPlugin.reduce(state, { type: 'call:wrong' }, context());
  state = result.state;
  assert.equal(state.charge, 2);
  assert.equal(result.status, 'active');
  result = taphophobiaPlugin.reduce(state, { type: 'call:police' }, context());
  assert.equal(result.status, 'completed');
  assert.equal(outcome(result).result, 'success');
  assert.ok(result.effects.some((effect) => effect.type === 'goto' && effect.scene === 'police_call'));
});

test('taphophobia: phone pin unlock and routed contact work', () => {
  const config: TaphophobiaConfig = {
    mode: 'phone', success: 'fallback', failure: 'blocked', pin: '2810', startScreen: 'pin',
    contacts: [
      { id: 'police', label: 'Служба спасения', reply: 'Гудки.', route: 'operator_dialogue' },
    ],
  };
  let state = create(config, { charge: 5 });
  for (const digit of ['2', '8', '1', '0']) {
    const result = taphophobiaPlugin.reduce(state, { type: `phone:digit:${digit}` }, context());
    state = result.state;
  }
  assert.equal(state.phoneScreen, 'contacts');
  assert.equal(state.entered, '');
  const call = taphophobiaPlugin.reduce(state, { type: 'call:police' }, context());
  assert.equal(call.status, 'completed');
  assert.equal(outcome(call).result, 'success');
  assert.ok(call.effects.some((effect) => effect.type === 'goto' && effect.scene === 'operator_dialogue'));
  const locked = create({ ...config, startScreen: 'pin' }, { charge: 5 });
  const wrong = taphophobiaPlugin.reduce(locked, { type: 'phone:digit:1' }, context());
  assert.equal(wrong.status, 'active');
  assert.equal(wrong.state.entered, '1');
  const cleared = taphophobiaPlugin.reduce(wrong.state, { type: 'phone:clear' }, context());
  assert.equal(cleared.state.entered, '');
});

test('taphophobia: phone PIN quiz reveals a memory before the first try and one more after each miss', () => {
  const hints = [
    'Нас было двое.',
    'В квартире остался только ноль.',
    'Один звонок.',
    'И снова двое.',
  ];
  const config: TaphophobiaConfig = {
    mode: 'phone', success: 'fallback', failure: 'blocked', pin: '2012', pinAttempts: 4, pinHints: hints, startScreen: 'pin',
    contacts: [{ id: 'police', label: 'Служба спасения', route: 'operator_dialogue' }],
  };
  const phone = (state: TaphophobiaState) => {
    const view = taphophobiaPlugin.view!(state);
    return (view.body[0] as unknown as { layout: { phone?: { hints?: string[]; hintTotal?: number } } }).layout.phone;
  };
  const enter = (state: TaphophobiaState, digits: string): TaphophobiaState => {
    let current = state;
    for (const digit of digits) {
      current = taphophobiaPlugin.reduce(current, { type: `phone:digit:${digit}` }, context()).state;
    }
    return current;
  };
  let state = create(config, { charge: 5 });
  assert.deepEqual(phone(state)?.hints, [hints[0]], 'one hint before the first attempt');
  assert.equal(phone(state)?.hintTotal, hints.length);
  state = enter(state, '0000');
  assert.deepEqual(phone(state)?.hints, hints.slice(0, 2), 'second hint after one miss');
  state = enter(state, '0000');
  assert.deepEqual(phone(state)?.hints, hints.slice(0, 3), 'third hint after two misses');
  state = enter(state, '0000');
  assert.deepEqual(phone(state)?.hints, hints, 'fourth hint after three misses');
  state = enter(state, '2012');
  assert.equal(state.phoneScreen, 'contacts');
  assert.deepEqual(phone(state)?.hints, []);
  let routed = create({ ...config, pinUnlockTarget: 'p35', success: 'p35' }, { charge: 5 });
  for (const digit of '201') routed = taphophobiaPlugin.reduce(routed, { type: `phone:digit:${digit}` }, context()).state;
  const routedResult = taphophobiaPlugin.reduce(routed, { type: 'phone:digit:2' }, context());
  assert.equal(routedResult.status, 'completed');
  assert.ok(routedResult.effects.some((effect) => effect.type === 'goto' && effect.scene === 'p35'));
});

test('taphophobia: old nail saves get randomized zones on first action', () => {
  const config: TaphophobiaConfig = {
    mode: 'nails', success: 'out', failure: 'dead', nails: [
      { greenDegrees: 80 }, { greenDegrees: 64 }, { greenDegrees: 48 }, { greenDegrees: 36 },
    ],
  };
  const state = create(config);
  delete (state as { nailGreenCenters?: number[] }).nailGreenCenters;
  const values = [0.1, 0.2, 0.3, 0.4];
  let index = 0;
  const ctx = { ...context(), rng: () => values[index++] ?? 0 };
  const next = taphophobiaPlugin.reduce(state, { type: 'nail:select:0' }, ctx).state;
  assert.deepEqual(next.nailGreenCenters, [36, 72, 108, 144]);
});

test('taphophobia: lockpick positions pins and fails on a mismatched fix', () => {
  const config: TaphophobiaConfig = {
    mode: 'pick', success: 'out', failure: 'retry', steps: 4, pickTolerance: 9,
  };
  let state = create(config);
  assert.deepEqual(state.pickTargets, [20, 20, 20, 20]);
  assert.equal(state.pickPosition, 50);
  state = reduce(state, 'pick:move:20').state;
  state = reduce(state, 'pick:fix').state;
  assert.equal(state.progress, 1);
  state = reduce(state, 'pick:move:20').state;
  state = reduce(state, 'pick:fix').state;
  assert.equal(state.progress, 2);
  state = reduce(state, 'pick:move:20').state;
  state = reduce(state, 'pick:fix').state;
  assert.equal(state.progress, 3);
  state = reduce(state, 'pick:move:20').state;
  const finished = taphophobiaPlugin.reduce(state, { type: 'pick:fix' }, context());
  assert.equal(finished.status, 'completed');
  assert.equal(outcome(finished).result, 'success');

  let failed = create(config);
  failed = reduce(failed, 'pick:move:80').state;
  const miss = taphophobiaPlugin.reduce(failed, { type: 'pick:fix' }, context());
  assert.equal(miss.status, 'completed');
  assert.equal(outcome(miss).result, 'failure');
});

test('taphophobia: nails randomize the luck zone at minigame start', () => {
  const config: TaphophobiaConfig = {
    mode: 'nails', success: 'out', failure: 'dead', nails: [
      { greenDegrees: 80 }, { greenDegrees: 64 }, { greenDegrees: 48 }, { greenDegrees: 36 },
    ],
  };
  const values = [0.1, 0.2, 0.3, 0.4];
  let index = 0;
  const state = taphophobiaPlugin.createState!(config, {
    ...context(),
    rng: () => values[index++] ?? 0,
  });
  assert.deepEqual(state.nailGreenCenters, [36, 72, 108, 144]);
  const layout = (taphophobiaPlugin.view!(state).body[0] as unknown as {
    layout: { nails?: { items: { greenCenter: number }[] } };
  }).layout.nails;
  assert.equal(layout?.items[0]?.greenCenter, 36);
  let next = taphophobiaPlugin.reduce(state, { type: 'nail:select:0' }, context()).state;
  next = taphophobiaPlugin.reduce(next, { type: 'nail:press:0:36' }, context()).state;
  assert.equal(next.nailProgress[0], 1);
});

test('taphophobia: nails mode needs two hits per nail and makes the second pull easier', () => {
  const config: TaphophobiaConfig = {
    mode: 'nails', success: 'out', failure: 'dead', nails: [
      { greenDegrees: 80, speed: 150 }, { greenDegrees: 64, speed: 150 },
      { greenDegrees: 48, speed: 150 }, { greenDegrees: 36, speed: 150 },
    ],
  };
  let state = create(config);
  state = taphophobiaPlugin.reduce(state, { type: 'nail:select:0' }, context()).state;
  const miss = taphophobiaPlugin.reduce(state, { type: 'nail:press:0:180' }, context());
  assert.equal(miss.state.nailProgress[0], 0);
  state = taphophobiaPlugin.reduce(miss.state, { type: 'nail:press:0:0' }, context()).state;
  assert.equal(state.nailProgress[0], 1);
  const viewAfterFirst = (taphophobiaPlugin.view!(state).body[0] as unknown as {
    layout: { nails?: { items: { greenDegrees: number; speed: number }[] } };
  }).layout.nails;
  assert.equal(viewAfterFirst?.items[0]?.greenDegrees, 160);
  assert.equal(viewAfterFirst?.items[0]?.speed, 75);
  state = taphophobiaPlugin.reduce(state, { type: 'nail:press:0:70' }, context()).state;
  assert.equal(state.nailProgress[0], 2);
  assert.equal(state.nailSelected, null);
  for (const index of [1, 2, 3]) {
    state = taphophobiaPlugin.reduce(state, { type: `nail:select:${index}` }, context()).state;
    state = taphophobiaPlugin.reduce(state, { type: `nail:press:${index}:0` }, context()).state;
    state = taphophobiaPlugin.reduce(state, { type: `nail:press:${index}:0` }, context()).state;
  }
  assert.equal(state.phase, 'done');
  assert.equal(state.outcome, 'success');
});

test('taphophobia: wound tension misses spend blood and only kill at zero', () => {
  const config: TaphophobiaConfig = {
    mode: 'wound', success: 'p330', failure: 'p34', failureWarning: 'warn_wound',
    steps: 1, chance: 0.5, maxMisses: 2, bloodCost: 10, tensionMin: 45, tensionMax: 85,
  };
  const first = taphophobiaPlugin.reduce(create(config, { blood: 25 }), { type: 'wound:release:10' }, context());
  assert.equal(first.status, 'active');
  assert.equal(first.state.blood, 15);
  assert.equal(first.state.panic, 23);
  assert.ok(first.effects.some((effect) => effect.type === 'set_counter' && effect.id === 'blood' && effect.value === 15));
  assert.ok(first.state.log.some((line) => line.includes('Кровь уходит')));
  const second = taphophobiaPlugin.reduce(first.state, { type: 'wound:release:10' }, context());
  assert.equal(second.status, 'active');
  assert.equal(second.state.blood, 5);
  assert.ok(second.effects.some((effect) => effect.type === 'set_counter' && effect.id === 'blood' && effect.value === 5));
  const fatal = taphophobiaPlugin.reduce(create(config, { blood: 5 }), { type: 'wound:release:10' }, context());
  assert.equal(fatal.status, 'completed');
  assert.ok(fatal.effects.some((effect) => effect.type === 'goto' && effect.scene === 'p34'));
  const success = taphophobiaPlugin.reduce(create(config, { blood: 25 }), { type: 'wound:release:60' }, context());
  assert.equal(outcome(success).result, 'success');
});

test('taphophobia: blood loss starts in the coffin and stops after the wound is tied', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  session = dispatch(session, { type: 'goto', scene: 'p101' });
  assert.equal(session.state.player.counters.blood, 100, 'entering the coffin scene itself does not bleed');
  session = dispatch(session, { type: 'goto', scene: 'p233' });
  assert.equal(session.state.player.counters.blood, 99);
  session = dispatch(session, { type: 'goto', scene: 'p200' });
  assert.equal(session.state.player.counters.blood, 98);
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_flag', id: 'wound_stopped', value: true }] });
  session = dispatch(session, { type: 'goto', scene: 'p233' });
  assert.equal(session.state.player.counters.blood, 98, 'successful tourniquet stops bleeding');
});

test('taphophobia: doing nothing at the wound drains blood, warns, then kills at zero', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  session = dispatch(session, { type: 'goto', scene: 'p200' });
  session = dispatch(session, { type: 'choose', choiceId: 'c2-safe' });
  assert.equal(session.state.scene, 'warn_wound');
  assert.equal(session.state.player.counters.blood, 85);
  session = dispatch(session, { type: 'advance' });
  assert.equal(session.state.scene, 'p200');
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'blood', value: 10 }] });
  session = dispatch(session, { type: 'choose', choiceId: 'c2-lethal' });
  assert.equal(session.state.scene, 'p34');
});

test('taphophobia: one nail can start already pulled out', () => {
  const config: TaphophobiaConfig = {
    mode: 'nails', success: 'out', failure: 'dead', nails: [
      { initialState: 2, greenDegrees: 80 }, { greenDegrees: 64 }, { greenDegrees: 48 }, { greenDegrees: 36 },
    ],
  };
  const state = create(config);
  assert.deepEqual(state.nailProgress, [2, 0, 0, 0]);
  const view = taphophobiaPlugin.view!(state);
  const layout = (view.body[0] as unknown as { layout: { status: { label: string; value: number; max?: number }[]; nails?: { items: { state: number }[] } } }).layout;
  assert.equal(layout.nails?.items[0]?.state, 2);
  assert.equal(layout.status.find((item) => item.label === 'ГВОЗДИ')?.value, 1);
});

test('taphophobia: code, combine, quiz and inspect modes finish', () => {
  const lock = create({ mode: 'lock', success: 'open', failure: 'closed', code: '1746' });
  let result = taphophobiaPlugin.reduce(lock, { type: 'digit:1' }, context());
  result = taphophobiaPlugin.reduce(result.state, { type: 'digit:7' }, context());
  result = taphophobiaPlugin.reduce(result.state, { type: 'digit:4' }, context());
  result = taphophobiaPlugin.reduce(result.state, { type: 'digit:6' }, context());
  assert.equal(result.status, 'completed');
  assert.equal(outcome(result).result, 'success');

  const combine = create({
    mode: 'combine', success: 'done', failure: 'back', reward: 'rite_kit',
    items: [{ id: 'ankh', label: 'Анх' }, { id: 'matches', label: 'Спички' }], recipe: ['ankh', 'matches'],
  });
  const combined = taphophobiaPlugin.reduce(
    taphophobiaPlugin.reduce(combine, { type: 'combine:ankh' }, context()).state,
    { type: 'combine:matches' }, context(),
  );
  assert.equal(outcome(combined).result, 'success');
  assert.ok(combined.effects.some((effect) => effect.type === 'add_item' && effect.id === 'rite_kit'));

  const radio = create({
    mode: 'radio', success: 'air', failure: 'silence', minCorrect: 1,
    questions: [{ prompt: 'Как ответить?', options: ['Шутить', 'Просить помощи'], answer: 1 }],
  });
  const answered = taphophobiaPlugin.reduce(radio, { type: 'answer:1' }, context());
  assert.equal(outcome(answered).result, 'success');

  const inspect = create({
    mode: 'inspect', success: 'clue', reward: 'coin',
    hotspots: [{ id: 'note', label: 'Записка', required: true }, { id: 'coin', label: 'Монета', required: true }],
  });
  const found = taphophobiaPlugin.reduce(
    taphophobiaPlugin.reduce(inspect, { type: 'inspect:note' }, context()).state,
    { type: 'inspect:coin' }, context(),
  );
  assert.equal(outcome(found).result, 'success');
  assert.ok(found.effects.some((effect) => effect.type === 'add_item' && effect.id === 'coin'));

});

test('taphophobia: roulette player uses a green zone and the host uses chance', () => {
  const player: TaphophobiaConfig = {
    mode: 'roulette', success: 'next-host', failure: 'dead', turn: 'player',
    chambers: 6, bulletCount: 1, guardTarget: 'guard-death',
  };
  const safeShot = taphophobiaPlugin.reduce(create(player), { type: 'roulette:fire:0' }, context());
  assert.equal(outcome(safeShot).result, 'success');
  assert.ok(safeShot.effects.some((effect) => effect.type === 'goto' && effect.scene === 'next-host'));
  const fatalShot = taphophobiaPlugin.reduce(create(player), { type: 'roulette:fire:180' }, context());
  assert.equal(outcome(fatalShot).result, 'failure');
  assert.ok(fatalShot.effects.some((effect) => effect.type === 'goto' && effect.scene === 'dead'));
  const guard = taphophobiaPlugin.reduce(create(player), { type: 'roulette:guard' }, context());
  assert.ok(guard.effects.some((effect) => effect.type === 'goto' && effect.scene === 'guard-death'));

  const host: TaphophobiaConfig = {
    mode: 'roulette', success: 'host-lives', failure: 'host-dies', turn: 'host',
    chambers: 6, bulletCount: 1,
  };
  const hostDies = taphophobiaPlugin.reduce(create(host), { type: 'roulette:host' }, context());
  assert.equal(outcome(hostDies).result, 'failure');
  const hostLives = taphophobiaPlugin.reduce(create(host), { type: 'roulette:host' }, { ...context(), rng: () => 0.9 });
  assert.equal(outcome(hostLives).result, 'success');
});

test('taphophobia: coffin sequence and wound timing can complete', () => {
  const coffin = create({ mode: 'coffin', success: 'hub', failure: 'dead' });
  let state = coffin;
  for (const action of ['coffin:nails', 'coffin:kick', 'coffin:push']) {
    const result = taphophobiaPlugin.reduce(state, { type: action }, context());
    state = result.state;
    if (result.status === 'completed') {
      assert.equal(outcome(result).result, 'success');
      return;
    }
  }
  assert.fail('coffin sequence did not complete');

  const suffocating = create({ mode: 'coffin', success: 'hub', failure: 'dead' }, { oxygen: 8 });
  const suffocated = taphophobiaPlugin.reduce(suffocating, { type: 'coffin:nails' }, context());
  assert.equal(suffocated.status, 'completed');
  assert.equal(outcome(suffocated).result, 'failure');

  const panicking = create({ mode: 'coffin', success: 'hub', failure: 'dead' }, { panic: 92 });
  const panicked = taphophobiaPlugin.reduce(panicking, { type: 'coffin:kick' }, context());
  assert.equal(panicked.status, 'completed');
  assert.equal(outcome(panicked).result, 'failure');

  const wound = create({ mode: 'wound', success: 'hub', failure: 'dead', steps: 1, chance: 0.5, maxMisses: 2 });
  const healed = taphophobiaPlugin.reduce(wound, { type: 'wound:release:60' }, context());
  assert.equal(outcome(healed).result, 'success');
});
