import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('taphophobia: package has scenes, theme and all activity modes', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  assert.equal(story.id, 'taphophobia');
  assert.equal(story.theme, 'taphophobia');
  assert.ok(Object.keys(story.scenes).length >= 40);
  const modes = new Set<string>();
  for (const scene of Object.values(story.scenes)) {
    if (scene.activity?.type === 'taphophobia') {
      modes.add(String(scene.activity.config?.mode));
    }
  }
  for (const mode of ['coffin', 'breath', 'phone', 'fire', 'cuffs', 'wound', 'lock', 'pick', 'combine', 'radio', 'therapy', 'inspect', 'roulette']) {
    assert.ok(modes.has(mode), `missing mode ${mode}`);
  }
  assert.ok(Object.keys(story.scenes).includes('ending_taste'));
  assert.ok(Object.keys(story.scenes).includes('ending_cleopatra'));
  assert.ok(Object.keys(story.scenes).includes('ending_ifrit'));
  assert.ok(Object.keys(story.scenes).includes('ending_therapy'));
  assert.ok(Object.keys(story.scenes).includes('ending_no_bets'));
  assert.ok(builtinPlugins.some((plugin) => plugin.manifest.id === 'taphophobia'));
});

test('taphophobia: every activity config is valid and returns a mini-game view', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const story = parsed.package.story;
  const registry = createPluginRegistry(builtinPlugins);
  const ctx = context();
  for (const scene of Object.values(story.scenes)) {
    if (!scene.activity || scene.activity.type !== 'taphophobia') continue;
    const plugin = registry.get('taphophobia');
    assert.ok(plugin);
    const config = scene.activity.config as unknown as TaphophobiaConfig;
    assert.deepEqual(plugin.validate?.(config) ?? [], [], `invalid config ${scene.id}`);
    const state = taphophobiaPlugin.createState!(config, ctx);
    const view = taphophobiaPlugin.view!(state);
    assert.equal(view.presentation, 'taphophobia', scene.id);
    const node = view.body[0];
    assert.equal(node.type, 'activity', scene.id);
    if (node.type === 'activity') {
      assert.ok(node.layout.actions.length > 0 || Boolean(node.layout.stopChance), `no controls in ${scene.id}`);
    }
  }
});

test('taphophobia: a full story route reaches an ending through activities', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry(builtinPlugins);
  let session = createSession(parsed.package.story, 42, registry);
  const choose = (id: string) => { session = dispatch(session, { type: 'choose', choiceId: id }); };
  const start = () => { session = dispatch(session, { type: 'activity.start' }); };
  const event = (type: string) => { session = dispatch(session, { type: 'activity.event', event: { type } }); };
  choose('park');
  choose('pay');
  choose('toilet');
  choose('calm');
  start();
  for (let index = 0; index < 3; index += 1) {
    const position = [0, 1, 2, 3, 4, 5, 6].find((value) => fishingChanceHit(0.55, value)) ?? 50;
    event(`stop-chance:${position}`);
  }
  assert.equal(session.state.scene, 'coffin_mg');
  start();
  event('coffin:nails');
  event('coffin:kick');
  event('coffin:push');
  assert.equal(session.state.scene, 'crypt_hub');
  choose('phone-police');
  start();
  event('call:police');
  assert.equal(session.state.scene, 'police_call');
  choose('wait');
  assert.equal(session.state.scene, 'ending_taste');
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

  const wound = create({ mode: 'wound', success: 'hub', failure: 'dead', steps: 1, chance: 0.5, maxMisses: 2 });
  const healed = taphophobiaPlugin.reduce(wound, { type: 'stop-chance:50' }, context());
  assert.equal(outcome(healed).result, 'success');
});
