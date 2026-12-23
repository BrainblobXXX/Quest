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
  assert.equal(story.theme, 'taphophobia');
  assert.equal(Object.keys(story.scenes).length, 392);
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
  assert.equal(Object.values(story.scenes).filter((scene) => scene.dialogue?.background).length, 48);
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
  assert.equal(dialogueScenes.length, 66);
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
  assert.equal(activityCount, 18);
  for (const mode of ['coffin', 'breath', 'phone', 'fire', 'cuffs', 'wound', 'lock', 'pick', 'combine', 'radio', 'inspect', 'roulette']) {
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
  assert.equal(story.scenes.p17.choices?.[0]?.to, 'breath_mg');
  assert.equal(story.scenes.p198.choices?.[0]?.to, 'coffin_mg');
  assert.equal(story.scenes.p60.choices?.[0]?.to, 'phone_police');
  assert.equal(story.scenes.p186.choices?.[0]?.to, 'p304');
  for (const id of ['p265', 'p304', 'p124']) {
    assert.equal(story.scenes[id].activity?.config?.mode, 'phone', `${id} is phone minigame`);
    assert.equal(story.scenes[id].activity?.autoStart, true, `${id} auto-start`);
  }
  assert.equal((story.scenes.p265.activity?.config as { pin?: string } | undefined)?.pin, '2012');
  assert.equal((story.scenes.p304.activity?.config as { startScreen?: string } | undefined)?.startScreen, 'contacts');
  assert.equal(story.scenes.p44.choices?.[2]?.to, 'radio_mg');
  assert.equal(story.scenes.p291.choices?.[2]?.to, 'therapy_mg');
  assert.equal(story.scenes.therapy_mg.activity, undefined, 'therapy is a dialogue quiz, not an activity');
  assert.equal(story.scenes.therapy_mg.view, 'dialogue');
  assert.equal(story.scenes.therapy_mg.dialogue?.lines.filter((line) => line.choices?.length).length, 3);
  assert.equal(story.scenes.therapy_mg.dialogue?.background, 'assets/dialogue/backgrounds/therapist-office.webp');
  assert.equal(story.scenes.therapy_mg.choices?.[0]?.to, 'p52');
  assert.equal(story.scenes.therapy_mg.choices?.[1]?.to, 'p177');
  assert.equal(story.scenes.p52.activity?.config?.mode, 'breath');
  assert.equal(story.scenes.p52.activity?.config?.tutorial, true);
  assert.equal(story.scenes.p52.activity?.config?.success, 'breath_hub_mg');
  assert.equal(story.scenes.p52.activity?.config?.failure, 'breath_tutorial_retry');
  assert.equal(story.scenes.breath_tutorial_retry.view, 'dialogue');
  assert.equal(story.scenes.breath_tutorial_retry.choices?.[0]?.to, 'p52');
  assert.equal(story.scenes.breath_tutorial_retry.ending, undefined);
  assert.ok(story.hiddenCounters?.includes('therapy_correct'));
  assert.equal(story.scenes.p282.choices?.[0]?.to, 'bar_inspect');
  assert.equal(story.scenes.p310.choices?.[0]?.to, 'fire_mg');
  assert.equal(story.scenes.p305.choices?.[0]?.to, 'cuffs_mg');
  assert.equal(story.scenes.p305.choices?.[1]?.to, 'combine_mg');
  assert.equal(story.scenes.p200.choices?.[0]?.to, 'wound_mg');
  assert.equal(story.scenes.p66.choices?.[0]?.to, 'pick_mg');
  assert.equal(story.scenes.p372.choices?.[0]?.to, 'roulette_mg');
  const lock = story.scenes.p125.activity?.config as { mode?: string; code?: string } | undefined;
  assert.equal(lock?.mode, 'lock');
  assert.equal(lock?.code, '511');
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
  choose('c1'); // 209 -> 187 (scream)
  assert.equal(session.state.scene, 'p211');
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

test('taphophobia: phone calls use battery and target contact succeeds', () => {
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
  assert.equal(state.charge, 1);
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
});

test('taphophobia: code, combine, quiz, inspect and roulette modes finish', () => {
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

  const roulette = create({ mode: 'roulette', success: 'won', failure: 'dead', chambers: 6, bullets: [2], targetPulls: 2 });
  const pulled = taphophobiaPlugin.reduce(
    taphophobiaPlugin.reduce(roulette, { type: 'roulette:pull' }, context()).state,
    { type: 'roulette:pull' }, context(),
  );
  assert.equal(outcome(pulled).result, 'success');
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
  const healed = taphophobiaPlugin.reduce(wound, { type: 'stop-chance:50' }, context());
  assert.equal(outcome(healed).result, 'success');
});
