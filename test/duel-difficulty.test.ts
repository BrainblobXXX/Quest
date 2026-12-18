import assert from 'node:assert/strict';
import test from 'node:test';
import type { CoreStory } from '../lib/core';
import {
  DUEL_DIFFICULTY_HP,
  applyDuelDifficultyToStory,
  duelStartingHp,
} from '../lib/duel/difficulty';

const story = {
  format: 'story/1',
  id: 'test-duel-difficulty',
  title: 'Test duel difficulty',
  start: 'fight',
  scenes: {
    fight: {
      id: 'fight',
      title: 'Fight',
      text: '',
      activity: {
        type: 'duel-team',
        config: {
          mode: 'bot',
          player: [{ name: 'ИГРОК' }, { name: 'ЗАХАР' }],
          enemies: [{ name: 'БОТ', maxHp: 1, hp: 1 }],
        },
      },
    },
  },
} as unknown as CoreStory;

test('duel difficulty maps to 4/3/2 starting lives', () => {
  assert.equal(duelStartingHp('easy'), 4);
  assert.equal(duelStartingHp('normal'), 3);
  assert.equal(duelStartingHp('hard'), 2);
  assert.deepEqual(DUEL_DIFFICULTY_HP, { easy: 4, normal: 3, hard: 2 });
});

test('duel difficulty applies to player units only and keeps enemies unchanged', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const hp = duelStartingHp(difficulty);
    const transformed = applyDuelDifficultyToStory(story, difficulty);
    const scene = transformed.scenes.fight;
    const activity = scene.activity as unknown as {
      config: {
        player: Array<{ maxHp?: number; hp?: number }>;
        enemies: Array<{ maxHp?: number; hp?: number }>;
      };
    };
    assert.deepEqual(activity.config.player, [
      { name: 'ИГРОК', maxHp: hp, hp },
      { name: 'ЗАХАР', maxHp: hp, hp },
    ]);
    assert.deepEqual(activity.config.enemies, [{ name: 'БОТ', maxHp: 1, hp: 1 }]);
  }
  const original = story.scenes.fight.activity as unknown as { config: { player: Array<{ maxHp?: number }> } };
  assert.equal(original.config.player[0].maxHp, undefined);
});
