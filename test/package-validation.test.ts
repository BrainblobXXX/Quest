import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePackageYaml } from '../lib/registry/package';

function packageWithActivity(activityYaml: string) {
  const gameYaml = ['format: game/1', 'id: pkg-check', 'title: Pkg Check', 'entry: start'].join('\n');
  const storyYaml = [
    'format: story/1',
    'scenes:',
    '  start:',
    '    id: start',
    '    title: Старт',
    '    text: Текст',
    activityYaml,
  ].join('\n');
  return parsePackageYaml(gameYaml, storyYaml);
}

function activity(type: string, configYaml: string) {
  return [
    '    activity:',
    `      type: ${type}`,
    '      config:',
    ...configYaml.split('\n').map((line) => `        ${line}`),
  ].join('\n');
}

test('parsePackageYaml validates plugin configs against schemas', () => {
  const result = packageWithActivity(activity('check', 'difficulty: not-a-number'));
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((error) => error.startsWith('E_PLUGIN_CONFIG') && error.includes('check')),
    result.errors.join('; '),
  );
});

test('parsePackageYaml accepts a valid plugin config', () => {
  const result = packageWithActivity(activity('check', 'difficulty: 0\nsuccess: ok'));
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('parsePackageYaml allows optional preAction with a missing plugin', () => {
  const result = packageWithActivity([
    '    activity:',
    '      type: check',
    '      config:',
    '        difficulty: 0',
    '      preActions:',
    '        - type: no-such-plugin',
    '          optional: true',
  ].join('\n'));
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('package validation merges plugin defaults from game.yaml', () => {
  const validConfig = {
    format: 'game/1',
    id: 'pkg-check',
    title: 'Pkg Check',
    entry: 'start',
    plugins: {
      brawl: {
        abilities: { hit: { title: 'Hit', damage: 1 } },
        characters: {
          player: { name: 'Player', hp: 3, sprite: 'player.json', abilities: ['hit', 'hit'] },
          enemy: { name: 'Enemy', hp: 3, sprite: 'enemy.json', abilities: ['hit', 'hit'] },
        },
      },
    },
  };
  const story = {
    format: 'story/1',
    scenes: {
      start: {
        id: 'start',
        title: 'Старт',
        text: 'Текст',
        activity: { type: 'brawl', config: { enemies: ['enemy'], winScene: 'win', loseScene: 'lose' } },
      },
    },
  };
  const ok = parsePackageYaml(JSON.stringify(validConfig), JSON.stringify(story));
  assert.equal(ok.ok, true, ok.errors.join('; '));

  const withoutPlayer = {
    ...validConfig,
    plugins: {
      brawl: {
        ...validConfig.plugins.brawl,
        characters: { enemy: validConfig.plugins.brawl.characters.enemy },
      },
    },
  };
  const bad = parsePackageYaml(JSON.stringify(withoutPlayer), JSON.stringify(story));
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((error) => error.includes('unknown character: player')), bad.errors.join('; '));
});

test('parsePackageYaml validates against the game-specific plugin catalog', () => {
  const story = [
    'format: story/1',
    'scenes:',
    '  start:',
    '    id: start',
    '    title: Старт',
    '    text: Текст',
    '    activity:',
    '      type: taphophobia',
    '      config:',
    '        mode: coffin',
    '        success: hub',
  ].join('\n');
  const genericGame = ['format: game/1', 'id: pkg-check', 'title: Pkg Check', 'entry: start'].join('\n');
  const rejected = parsePackageYaml(genericGame, story);
  assert.equal(rejected.ok, false);
  assert.ok(rejected.errors.some((error) => error.includes('E_ACTIVITY_PLUGIN_MISSING')), rejected.errors.join('; '));

  const taphophobiaGame = ['format: game/1', 'id: taphophobia', 'title: Taphophobia', 'entry: start'].join('\n');
  const accepted = parsePackageYaml(taphophobiaGame, story);
  assert.equal(accepted.ok, true, accepted.errors.join('; '));
});
