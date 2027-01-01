import assert from 'node:assert/strict';
import test from 'node:test';
import { createPluginRegistry, createSession, dispatch, validateStory } from '../lib/core';
import type { CoreStory } from '../lib/core';
import { parsePackageYaml } from '../lib/registry/package';

test('paragraph offsets resolve relative to the current scene code', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'offset-test',
    title: 'Offset',
    start: 'a',
    scenes: {
      a: { id: 'a', code: 10, title: 'A', text: '', choices: [{ id: 'next', label: 'Next', to: '+10' }] },
      b: { id: 'b', code: 20, title: 'B', text: '', choices: [{ id: 'back', label: 'Back', to: '-10' }] },
    },
  };
  assert.deepEqual(validateStory(story), []);
  const session = createSession(story, 1, createPluginRegistry([]));
  const next = dispatch(session, { type: 'choose', choiceId: 'next' });
  assert.equal(next.state.scene, 'b');
  const back = dispatch(next, { type: 'choose', choiceId: 'back' });
  assert.equal(back.state.scene, 'a');
});

test('remember_scene stores the current scene and @slot returns to it', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'memory-test',
    title: 'Memory',
    start: 'a',
    scenes: {
      a: {
        id: 'a',
        title: 'A',
        text: '',
        choices: [{ id: 'next', label: 'Next', to: 'b' }],
      },
      b: {
        id: 'b',
        title: 'B',
        text: '',
        choices: [{ id: 'remember', label: 'Remember', to: 'c', effects: [{ type: 'remember_scene', id: 'start' }] }],
      },
      c: { id: 'c', title: 'C', text: '', choices: [{ id: 'back', label: 'Back', to: '@start' }] },
    },
  };
  const session = createSession(story, 1, createPluginRegistry([]));
  let next = dispatch(session, { type: 'choose', choiceId: 'next' });
  next = dispatch(next, { type: 'choose', choiceId: 'remember' });
  assert.equal(next.state.scene, 'c');
  assert.equal(next.state.memory?.start, 'b');
  next = dispatch(next, { type: 'choose', choiceId: 'back' });
  assert.equal(next.state.scene, 'b');
});

test('global transition fires when a counter reaches its threshold', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'trigger-test',
    title: 'Trigger',
    start: 'start',
    initial: { counters: { hp: 5 } },
    globalTransitions: [{
      id: 'death',
      once: true,
      if: { counter: { id: 'hp', op: '<=', value: 0 } },
      to: 'dead',
    }],
    scenes: {
      start: {
        id: 'start',
        title: 'Start',
        text: '',
        choices: [{ id: 'hit', label: 'Hit', to: 'start', effects: [{ type: 'add_counter', id: 'hp', delta: -5 }] }],
      },
      dead: { id: 'dead', title: 'Dead', text: '', ending: true },
    },
  };
  assert.deepEqual(validateStory(story), []);
  const session = createSession(story, 1, createPluginRegistry([]));
  const next = dispatch(session, { type: 'choose', choiceId: 'hit' });
  assert.equal(next.state.scene, 'dead');
  assert.ok(next.events.some((event) => event.type === 'triggered' && event.transition === 'death'));
});


test('package parser preserves globalTransitions', () => {
  const result = parsePackageYaml(
    `format: game/1
id: trigger-package
title: Trigger package
entry: start
initial:
  counters:
    hp: 5
`,
    `format: story/1
globalTransitions:
  - id: end
    if:
      counter: { id: hp, op: "<=", value: 0 }
    to: dead
scenes:
  start:
    id: start
    title: Start
    text: ""
  dead:
    id: dead
    title: Dead
    text: ""
    ending: true
`,
  );
  assert.equal(result.ok, true, result.ok ? '' : result.errors.join('; '));
  if (!result.ok) return;
  assert.equal(result.package.story.globalTransitions?.[0].to, 'dead');
});


test('validateStory rejects unresolved global dynamic targets', () => {
  const offsetStory: CoreStory = {
    format: 'story/1',
    id: 'bad-global-offset',
    title: 'Bad offset',
    start: 'a',
    globalTransitions: [{ id: 't', if: { always: true }, to: '+1' }],
    scenes: { a: { id: 'a', title: 'A', text: '' } },
  };
  assert.ok(validateStory(offsetStory).some((error) => error.startsWith('E_TARGET_OFFSET:global->+1')));
  const memoryStory: CoreStory = {
    format: 'story/1',
    id: 'bad-global-memory',
    title: 'Bad memory',
    start: 'a',
    globalTransitions: [{ id: 't', if: { always: true }, to: '@missing' }],
    scenes: { a: { id: 'a', title: 'A', text: '' } },
  };
  assert.ok(validateStory(memoryStory).some((error) => error.startsWith('E_TARGET_MEMORY_MISSING:global->@missing')));
});

test('global transitions stop after a transition marks the game as lost', () => {
  const story: CoreStory = {
    format: 'story/1',
    id: 'trigger-death-chain',
    title: 'Trigger death chain',
    start: 'start',
    globalTransitions: [
      { id: 'to-b', once: true, if: { always: true }, to: 'b' },
      { id: 'to-c', if: { always: true }, to: 'c' },
    ],
    scenes: {
      start: { id: 'start', title: 'Start', text: '' },
      b: { id: 'b', title: 'B', text: '', onEnter: [{ type: 'status', status: 'lost' }] },
      c: { id: 'c', title: 'C', text: '' },
    },
  };
  assert.deepEqual(validateStory(story), []);
  const session = createSession(story, 1, createPluginRegistry([]));
  assert.equal(session.state.scene, 'b');
  assert.equal(session.state.status, 'lost');
});
