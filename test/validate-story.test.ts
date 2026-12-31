import assert from 'node:assert/strict';
import test from 'node:test';
import { validateStory } from '../lib/core';
import type { CoreStory } from '../lib/core';

const validate = (story: CoreStory) => validateStory(story, new Set(['check']));

function story(overrides: Partial<CoreStory> = {}): CoreStory {
  return {
    format: 'story/1',
    id: 'validate-test',
    title: 'Validate',
    start: 'a',
    scenes: { a: { id: 'a', title: 'A', text: '' } },
    ...overrides,
  };
}

test('validateStory flags missing transitionCost deathScene', () => {
  const errors = validate(story({
    transitionCosts: [{ counter: 'steps', deathScene: 'missing-death' }],
  }));
  assert.ok(errors.some((error) => error.startsWith('E_DEATH_SCENE_MISSING')));
});

test('validateStory flags missing bleeding deathScene and medkit item', () => {
  const errors = validate(story({
    bleeding: { counter: 'rooms', deathScene: 'missing-death', medkit: 'missing-medkit' },
  }));
  assert.ok(errors.some((error) => error.startsWith('E_BLEEDING_DEATH_MISSING')));
  assert.ok(errors.some((error) => error.startsWith('E_BLEEDING_MEDKIT_MISSING')));
});

test('validateStory flags missing nextRoute item', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        nextRoute: { item: 'missing-item', target: 'b', fallback: 'a' },
      },
      b: { id: 'b', title: 'B', text: '', ending: true },
    },
  }));
  assert.ok(errors.some((error) => error.startsWith('E_ROUTE_ITEM_MISSING')));
});

test('validateStory accepts a well-formed story', () => {
  assert.deepEqual(validate(story()), []);
});

test('validateStory flags unknown activity plugin id', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        activity: { type: 'no-such-plugin', autoStart: true, config: {} },
      },
    },
  }));
  assert.ok(errors.some((error) => error.startsWith('E_ACTIVITY_PLUGIN_MISSING:no-such-plugin') || error.includes('no-such-plugin')));
});

test('validateStory accepts a known builtin activity plugin', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        activity: { type: 'check', autoStart: true, config: { formula: '1d6', success: 'a' } },
      },
    },
  }));
  assert.ok(!errors.some((error) => error.startsWith('E_ACTIVITY_PLUGIN_MISSING')));
});

test('validateStory flags undeclared item and counter references', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        onEnter: [
          { type: 'add_item', id: 'missing-item', count: 1 },
          { type: 'set_counter', id: 'missing-counter', value: 1 },
        ],
        choices: [
          { id: 'c', label: 'C', to: 'a', if: { item: { id: 'missing-item-2' } } },
        ],
      },
    },
  }));
  assert.ok(errors.some((error) => error === 'E_ITEM_REF_MISSING:a:missing-item'));
  assert.ok(errors.some((error) => error === 'E_ITEM_REF_MISSING:a:missing-item-2'));
  assert.ok(errors.some((error) => error === 'E_COUNTER_REF_MISSING:a:missing-counter'));
});

test('validateStory flags undeclared actor reference', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        dialogue: {
          cast: { zahar: { name: 'ЗАХАР' } },
          lines: [{ actor: 'ghost', text: 'Бу!' }],
        },
      },
    },
  }));
  assert.ok(errors.some((error) => error.startsWith('E_ACTOR_REF_MISSING:ghost') || error.includes('ghost')));
});

test('validateStory allows optional preAction with a missing plugin', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        activity: {
          type: 'check',
          config: { difficulty: 0 },
          preActions: [{ type: 'no-such-plugin', optional: true }],
        },
      },
    },
  }));
  assert.ok(!errors.some((error) => error.startsWith('E_ACTIVITY_PLUGIN_MISSING')));
});

test('validateStory still flags required preAction with a missing plugin', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        activity: {
          type: 'check',
          config: { difficulty: 0 },
          preActions: [{ type: 'no-such-plugin' }],
        },
      },
    },
  }));
  assert.ok(errors.some((error) => error.startsWith('E_ACTIVITY_PLUGIN_MISSING:a:no-such-plugin')));
});

test('validateStory flags missing goto target in dialogue effects', () => {
  const errors = validate(story({
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        dialogue: {
          lines: [
            { text: 'Реплика', effects: [{ type: 'goto', scene: 'missing-line-scene' }] },
            {
              text: 'Ответ',
              choices: [{ id: 'r', label: 'Да', text: 'Ок', effects: [{ type: 'goto', scene: 'missing-reply-scene' }] }],
            },
          ],
        },
      },
    },
  }));
  assert.ok(errors.some((error) => error.startsWith('E_TARGET_MISSING:a->missing-line-scene')));
  assert.ok(errors.some((error) => error.startsWith('E_TARGET_MISSING:a->missing-reply-scene')));
});
