import assert from 'node:assert/strict';
import test from 'node:test';
import { rybalkaFishingPlugin } from '../lib/books/rybalka/plugins';
import { taphophobiaPlugin, type TaphophobiaState } from '../lib/books/taphophobia/plugins';
import type { RybalkaFishingConfig } from '../lib/books/rybalka/plugins';

const ctx = { rng: () => 0, counters: { fatigue: 0, intoxication: 0, fishingTime: 240, money: 0, oxygen: 100, panic: 15, charge: 5, blood: 100 }, items: {}, flags: {}, initialCounters: {}, encounters: {}, now: () => 0, getAssetUrl: (p: string) => p } as never;

test('MECH-13: rybalka uses configured item id in effects', () => {
  const config: RybalkaFishingConfig = {
    baits: [{ id: 'worm', label: 'Червь', item: 'worm_item' }],
    fish: [{ id: 'fish', label: 'Рыба', item: 'fish_item', money: 1 }],
    beerItem: 'custom_beer',
  };
  const withBeer = { ...(ctx as object), items: { custom_beer: { count: 1 } } } as never;
  const state = rybalkaFishingPlugin.createState!(config, withBeer);
  const result = rybalkaFishingPlugin.reduce(state, { type: 'drink-beer' }, withBeer);
  assert.ok(result.effects.some((effect) => effect.type === 'add_item' && effect.id === 'custom_beer'));
});

test('MECH-14: breath:penalty honors failureWarning', () => {
  const state: TaphophobiaState = {
    config: { mode: 'breath', tutorial: false, failureWarning: 'warn_scene', success: 'ok', failure: 'dead' },
    mode: 'breath',
    phase: 'active',
    log: ['start'],
    oxygen: 5,
    panic: 0,
    charge: 5,
    blood: 100,
    progress: 0,
    misses: 0,
    attempts: 0,
    entered: '',
    selected: [],
    found: [],
    questionIndex: 0,
    correct: 0,
    chamber: 0,
    pulls: 0,
    message: '',
    phoneScreen: 'contacts',
    nailProgress: [],
    nailGreenCenters: [],
    nailSelected: null,
    pickPosition: 50,
    pickTargets: [],
  };
  const result = taphophobiaPlugin.reduce(state, { type: 'breath:penalty' }, ctx);
  assert.equal(result.state.phase, 'done');
  assert.ok(result.effects.some((effect) => effect.type === 'goto' && effect.scene === 'warn_scene'));
});

test('MECH-15: taphophobia reduce does not mutate the input state log', () => {
  const state: TaphophobiaState = {
    config: { mode: 'breath', tutorial: false, success: 'ok', failure: 'dead' },
    mode: 'breath',
    phase: 'active',
    log: ['start'],
    oxygen: 100,
    panic: 15,
    charge: 5,
    blood: 100,
    progress: 0,
    misses: 0,
    attempts: 0,
    entered: '',
    selected: [],
    found: [],
    questionIndex: 0,
    correct: 0,
    chamber: 0,
    pulls: 0,
    message: '',
    phoneScreen: 'contacts',
    nailProgress: [],
    nailGreenCenters: [],
    nailSelected: null,
    pickPosition: 50,
    pickTargets: [],
  };
  const result = taphophobiaPlugin.reduce(state, { type: 'breath:success' }, ctx);
  assert.equal(result.state.phase, 'done');
  assert.deepEqual(state.log, ['start']);
});
