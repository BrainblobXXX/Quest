import assert from 'node:assert/strict';
import test from 'node:test';
import { checkPlugin, resolveCheck, type CheckConfig } from '../lib/mechanics/check';
import { rollFacesTotal } from '../lib/rng';
import { applyEffect, createSession, dispatch, createPluginRegistry } from '../lib/core';
import type { CoreStory } from '../lib/core';

function seq(values: number[]): () => number {
  let index = 0;
  return () => values[index++] ?? 0.9;
}

test('roll-under regular check compares d100 with the skill value', () => {
  const config: CheckConfig = { mode: 'rollUnder', formula: '1d100', stat: 'skill', difficulty: 'regular', success: 'ok', failure: 'bad' };
  const ok = resolveCheck(config, seq([0.59]), { skill: 60 });
  assert.equal(ok.state.total, 60);
  assert.equal(ok.state.target, 60);
  assert.equal(ok.state.success, true);
  assert.ok(ok.effects.some((effect) => effect.type === 'goto' && effect.scene === 'ok'));
  const bad = resolveCheck(config, seq([0.60]), { skill: 60 });
  assert.equal(bad.state.total, 61);
  assert.equal(bad.state.success, false);
  assert.ok(bad.effects.some((effect) => effect.type === 'goto' && effect.scene === 'bad'));
});

test('roll-under supports hard and extreme thresholds', () => {
  const base: CheckConfig = { mode: 'rollUnder', formula: '1d100', stat: 'skill' };
  const hard = resolveCheck({ ...base, difficulty: 'hard' }, seq([0.29]), { skill: 60 });
  assert.equal(hard.state.target, 30);
  assert.equal(hard.state.success, true);
  const vulnerable = resolveCheck({ ...base, difficulty: 'hard' }, seq([0.30]), { skill: 60 });
  assert.equal(vulnerable.state.target, 30);
  assert.equal(vulnerable.state.success, false);
  const extreme = resolveCheck({ ...base, difficulty: 'extreme' }, seq([0.11]), { skill: 60 });
  assert.equal(extreme.state.target, 12);
  assert.equal(extreme.state.success, true);
});

test('roll-under can use an absolute numeric target without stat', () => {
  const result = resolveCheck({ mode: 'rollUnder', formula: '1d100', difficulty: 50 }, seq([0.50]));
  assert.equal(result.state.total, 51);
  assert.equal(result.state.target, 50);
  assert.equal(result.state.success, false);
});

test('roll-under bonus and penalty dice pick the best/worst tens die', () => {
  const bonus = resolveCheck({ mode: 'rollUnder', formula: '1d100', stat: 'skill', difficulty: 'regular', bonusDice: 1 }, seq([0.5, 0.1, 0.9]), { skill: 10 });
  assert.equal(bonus.state.total, 6);
  const penalty = resolveCheck({ mode: 'rollUnder', formula: '1d100', stat: 'skill', difficulty: 'regular', penaltyDice: 1 }, seq([0.5, 0.1, 0.9]), { skill: 10 });
  assert.equal(penalty.state.total, 26);
});

test('opposed check compares both rolls plus their stats', () => {
  const result = resolveCheck(
    { mode: 'opposed', formula: '1d6', stat: 'attack', opponentStat: 'defense', success: 'ok', failure: 'bad' },
    seq([0.5, 0.1]),
    { attack: 5, defense: 2 },
  );
  assert.equal(result.state.total, 9);
  assert.equal(result.state.opponentTotal, 3);
  assert.equal(result.state.success, true);
  assert.ok(result.effects.some((effect) => effect.type === 'goto' && effect.scene === 'ok'));
});

test('opposed check treats ties as failure by default and can opt into success', () => {
  const tieRng = () => seq([0.5, 0.5]);
  const config = { mode: 'opposed' as const, formula: '1d6', stat: 'a', opponentStat: 'b' };
  const lost = resolveCheck(config, tieRng(), { a: 2, b: 2 });
  assert.equal(lost.state.total, 6);
  assert.equal(lost.state.opponentTotal, 6);
  assert.equal(lost.state.success, false);
  const won = resolveCheck({ ...config, tie: 'success' }, tieRng(), { a: 2, b: 2 });
  assert.equal(won.state.success, true);
});

test('check validation preserves roll-over and requires a numeric difficulty for it', () => {
  assert.deepEqual(checkPlugin.validate?.({ formula: '1d6', difficulty: 5 }), []);
  assert.ok((checkPlugin.validate?.({ formula: '1d6' }) ?? []).some((message) => message.includes('difficulty')));
  assert.deepEqual(checkPlugin.validate?.({ mode: 'rollUnder', formula: '1d100', stat: 'skill', difficulty: 'hard' }), []);
  assert.ok((checkPlugin.validate?.({ mode: 'rollUnder', formula: '1d100' }) ?? []).some((message) => message.includes('stat')));
  assert.ok((checkPlugin.validate?.({ mode: 'rollUnder', formula: '1d100', difficulty: 'hard' }) ?? []).some((message) => message.includes('stat')));
  assert.ok((checkPlugin.validate?.({ mode: 'rollUnder', formula: '1d100', stat: 'skill', difficulty: 50 }) ?? []).some((message) => message.includes('difficulty')));
  assert.ok((checkPlugin.validate?.({ mode: 'opposed', formula: '1d6', stat: 'a' }) ?? []).some((message) => message.includes('opponentStat')));
  assert.ok((checkPlugin.validate?.({ mode: 'opposed', formula: '1d6', stat: 'a', opponentStat: 'b', difficulty: 5 }) ?? []).some((message) => message.includes('difficulty')));
  assert.deepEqual(checkPlugin.validate?.({ mode: 'opposed', formula: '1d6', stat: 'a', opponentStat: 'b' }), []);
});

test('story roll adds its stat before selecting a range outcome', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'roll-stat-test',
    title: 'Roll stat',
    start: 'start',
    initial: { counters: { intuition: 5 } },
    scenes: {
      start: {
        id: 'start',
        title: 'Start',
        text: '',
        roll: {
          formula: '1d6',
          stat: 'intuition',
          outcomes: [
            { min: 0, max: 5, to: 'low' },
            { min: 6, to: 'high' },
          ],
        },
      },
      low: { id: 'low', title: 'Low', text: '', ending: true },
      high: { id: 'high', title: 'High', text: '', ending: true },
    },
  };
  const session = createSession(story, 1, createPluginRegistry([]));
  const next = dispatch(session, { type: 'roll', faces: [2], total: 2 });
  assert.equal(next.state.scene, 'high');
});


test('story roll applies the formula bonus to supplied faces', () => {
  assert.equal(rollFacesTotal('2d6+2', [1, 1]), 4);
  assert.equal(rollFacesTotal('1d6-10', [1]), 0);
  const story: CoreStory = {
    format: 'story/1',
    id: 'roll-formula-bonus',
    title: 'Roll formula bonus',
    start: 'start',
    initial: { counters: { intuition: 3 } },
    scenes: {
      start: {
        id: 'start',
        title: 'Start',
        text: '',
        roll: {
          formula: '2d6+2',
          stat: 'intuition',
          outcomes: [
            { min: 0, max: 6, to: 'low' },
            { min: 7, to: 'high' },
          ],
        },
      },
      low: { id: 'low', title: 'Low', text: '', ending: true },
      high: { id: 'high', title: 'High', text: '', ending: true },
    },
  };
  const session = createSession(story, 1, createPluginRegistry([]));
  const next = dispatch(session, { type: 'roll', faces: [1, 1] });
  assert.equal(next.state.scene, 'high');
});

test('scene roll counter subtract clamps a non-vital counter at zero', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'roll-counter-subtract',
    title: 'Roll counter subtract',
    start: 'start',
    initial: { counters: { karma: 5 } },
    scenes: {
      start: {
        id: 'start',
        title: 'Start',
        text: '',
        roll: {
          formula: '1d6',
          counter: { id: 'karma', mode: 'subtract' },
          outcomes: [{ to: 'end' }],
        },
      },
      end: { id: 'end', title: 'End', text: '', ending: true },
    },
  };
  const session = createSession(story, 1, createPluginRegistry([]));
  const next = dispatch(session, { type: 'roll', faces: [6] });
  assert.equal(next.state.player.counters.karma, 0);
});

test('roll_counter subtract mode removes the die result from a counter', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'roll-subtract',
    title: 'Roll subtract',
    start: 'start',
    initial: { counters: { hp: 10 } },
    scenes: { start: { id: 'start', title: 'Start', text: '' } },
  };
  const session = createSession(story, 1, createPluginRegistry([]));
  const next = applyEffect(session.state, { type: 'roll_counter', id: 'hp', formula: '1d6', mode: 'subtract' }, undefined, () => 0);
  assert.equal(next.player.counters.hp, 9);
});
