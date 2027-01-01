import assert from 'node:assert/strict';
import test from 'node:test';
import { createPluginRegistry, createSession, dispatch, validateStory } from '../lib/core';
import type { CoreStory } from '../lib/core';
import { parsePackageYaml } from '../lib/registry/package';

const story: CoreStory = {
  format: 'story/1',
  id: 'codes-test',
  title: 'Codes',
  start: '218',
  codes: {
    grenade: { title: 'Граната', offset: -84 },
    shop_games: { title: 'Подпольные игры', base: '197', offset: 360 },
  },
  scenes: {
    '218': {
      id: '218',
      title: '218',
      text: '',
      onEnter: [{ type: 'learn_code', id: 'grenade' }],
      choices: [{ id: 'go', label: 'Дальше', to: '218' }],
    },
    '134': { id: '134', title: '134', text: '', ending: true },
    '197': { id: '197', title: '197', text: '' },
    '557': { id: '557', title: '557', text: '', ending: true },
  },
};

test('learn_code stores a known code and use_code applies its offset', () => {
  assert.deepEqual(validateStory(story), []);
  const session = createSession(story, 1, createPluginRegistry([]));
  assert.deepEqual(session.state.knownCodes, ['grenade']);
  const next = dispatch(session, { type: 'code.use', code: 'grenade' });
  assert.equal(next.state.scene, '134');
  assert.ok(next.events.some((event) => event.type === 'code.used' && event.code === 'grenade'));
});

test('code base is resolved before applying its offset', () => {
  const session = createSession(story, 1, createPluginRegistry([]));
  // База 197 + 360 = 557; переход возможен из любой сцены, но код должен быть известен.
  const state = { ...session.state, knownCodes: ['shop_games'] };
  const next = dispatch({ ...session, state }, { type: 'code.use', code: 'shop_games' });
  assert.equal(next.state.scene, '557');
});

test('using a code without target keeps the player in place', () => {
  const broken: CoreStory = {
    ...story,
    codes: { missing: { title: 'Нет цели', offset: 1 } },
    scenes: { '218': { ...story.scenes['218'], onEnter: [{ type: 'learn_code', id: 'missing' }] } },
  };
  assert.deepEqual(validateStory(broken), []);
  const session = createSession(broken, 1, createPluginRegistry([]));
  const next = dispatch(session, { type: 'code.use', code: 'missing' });
  assert.equal(next.state.scene, '218');
  assert.ok(next.events.some((event) => event.type === 'code.unavailable'));
});

test('validateStory rejects unknown learned codes and invalid offsets', () => {
  const bad: CoreStory = {
    ...story,
    codes: { zero: { title: 'Ноль', offset: 0 } },
    scenes: { '218': { ...story.scenes['218'], onEnter: [{ type: 'learn_code', id: 'unknown' }] } },
  };
  const errors = validateStory(bad);
  assert.ok(errors.some((error) => error.startsWith('E_CODE_OFFSET:zero')));
  assert.ok(errors.some((error) => error.startsWith('E_CODE_UNKNOWN:218:unknown')));
});


test('package parser preserves codes from game.yaml', () => {
  const result = parsePackageYaml(
    `format: game/1
id: codes-package
title: Codes package
entry: "218"
codes:
  grenade:
    title: Граната
    offset: -84
`,
    `format: story/1
scenes:
  "218":
    id: "218"
    title: "218"
    text: ""
    onEnter:
      - type: learn_code
        id: grenade
  "134":
    id: "134"
    title: "134"
    text: ""
    ending: true
`,
  );
  assert.equal(result.ok, true, result.ok ? '' : result.errors.join('; '));
  if (!result.ok) return;
  assert.equal(result.package.story.codes?.grenade.offset, -84);
  const session = createSession(result.package.story, 1, createPluginRegistry([]));
  const next = dispatch(session, { type: 'code.use', code: 'grenade' });
  assert.equal(next.state.scene, '134');
});
