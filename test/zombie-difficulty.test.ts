import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parsePackageYaml } from '../lib/registry/package';
import {  createSession } from '../lib/core';
import { createGenericRegistry } from '../lib/mechanics';
import { buildZombieStory } from '../lib/books/zombie';
import { initialRollTotal, startingRolls } from '../lib/initialRolls';
import { ZOMBIE_DIFFICULTY_STAMINA, ZOMBIE_DIFFICULTY_ITEMS } from '../lib/zombieDifficulty';

function zombieStory() {
  const parsed = parsePackageYaml(
    fs.readFileSync('games/zombie-blood/game.yaml', 'utf8'),
    fs.readFileSync('games/zombie-blood/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  return parsed.package.story;
}

test('zombie story difficulty changes real starting stamina and matches initialCounters', () => {
  const story = zombieStory();
  const registry = createGenericRegistry();
  for (const difficulty of ZOMBIE_DIFFICULTY_ITEMS) {
    const transformed = buildZombieStory(story, difficulty, false, false);
    const session = createSession(transformed, 1, registry);
    const expected = ZOMBIE_DIFFICULTY_STAMINA[difficulty];
    assert.equal(session.state.player.counters.stamina, expected, `player stamina for ${difficulty}`);
    assert.equal(session.state.initialCounters?.stamina, expected, `initialCounters for ${difficulty}`);
  }
});

test('zombie story difficulty keeps stats.initial and initial.counters in sync', () => {
  const story = zombieStory();
  for (const difficulty of ZOMBIE_DIFFICULTY_ITEMS) {
    const transformed = buildZombieStory(story, difficulty, false, false);
    const expected = ZOMBIE_DIFFICULTY_STAMINA[difficulty];
    assert.equal(transformed.stats?.stamina?.initial, expected);
    assert.equal(transformed.initial?.counters?.stamina, expected);
  }
});

test('zombie story real start: initial roll base uses resolveInitialCounters and fits raised max', () => {
  const story = zombieStory();
  const registry = createGenericRegistry();
  for (const difficulty of ZOMBIE_DIFFICULTY_ITEMS) {
    const transformed = buildZombieStory(story, difficulty, false, false);
    const expected = ZOMBIE_DIFFICULTY_STAMINA[difficulty];
    const max = transformed.stats?.stamina?.max;
    assert.ok(max !== undefined && max >= expected + 12, `${difficulty}: max должен вмещать base + 2d6`);

    const roll = startingRolls(transformed).find((item) => item.id === 'stamina');
    assert.ok(roll, `${difficulty}: стартовый бросок stamina должен существовать`);
    assert.equal(roll.base, expected);
    assert.equal(roll.max, max);
    assert.equal(initialRollTotal(roll.base, [6, 6], roll.max), max);
    assert.ok(initialRollTotal(roll.base, [1, 1], roll.max) <= (max ?? Infinity));

    // maxStamina/initialStamina в конфигах activity (вкл. preActions) обновлены.
    const maxConfigs: number[] = [];
    const initialConfigs: number[] = [];
    const collect = (value: unknown) => {
      if (Array.isArray(value)) { value.forEach(collect); return; }
      if (!value || typeof value !== 'object') return;
      for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
        if (key === 'maxStamina' && typeof nested === 'number') maxConfigs.push(nested);
        if (key === 'initialStamina' && typeof nested === 'number') initialConfigs.push(nested);
        collect(nested);
      }
    };
    collect(transformed.scenes);
    assert.ok(maxConfigs.length > 0, `${difficulty}: в сценах должны быть maxStamina`);
    assert.ok(maxConfigs.every((value) => value === max), `${difficulty}: maxStamina должен совпадать с stats.max`);
    assert.ok(initialConfigs.every((value) => value === expected), `${difficulty}: initialStamina должен совпадать с базой`);

    const session = createSession(transformed, 1, registry);
    assert.equal(session.state.player.counters.stamina, expected);
  }
});
