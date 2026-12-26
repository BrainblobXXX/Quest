import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePackageYaml } from '../lib/core/package';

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
