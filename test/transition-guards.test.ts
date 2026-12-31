import assert from 'node:assert/strict';
import test from 'node:test';
import {  createSession,  dispatch } from '../lib/core';
import { createGenericRegistry } from '../lib/mechanics';
import { validateStory } from '../lib/core/story';

function story(scenes: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    format: 'story/1',
    id: 'transition-test',
    title: 'Transition',
    start: 'start',
    scenes,
    ...extra,
  };
}

test('goto: mutual onEnter-goto cycle throws controlled E_GOTO_CYCLE instead of stack overflow', () => {
  const registry = createGenericRegistry();
  const s = story({
    start: { id: 'start', title: 'S', text: '' },
    a: { id: 'a', title: 'A', text: '', onEnter: [{ type: 'goto', scene: 'b' }] },
    b: { id: 'b', title: 'B', text: '', onEnter: [{ type: 'goto', scene: 'a' }] },
  });
  const session = createSession(s as never, 1, registry);
  assert.throws(
    () => dispatch(session, { type: 'goto', scene: 'a' }),
    (error: unknown) => (error as { code?: string }).code === 'E_GOTO_CYCLE',
  );
});

test('goto: validateStory reports E_GOTO_CYCLE for an onEnter-goto cycle', () => {
  const s = story({
    start: { id: 'start', title: 'S', text: '' },
    a: { id: 'a', title: 'A', text: '', onEnter: [{ type: 'goto', scene: 'b' }] },
    b: { id: 'b', title: 'B', text: '', onEnter: [{ type: 'goto', scene: 'a' }] },
  });
  const errors = validateStory(s as never);
  assert.ok(errors.some((error) => error.startsWith('E_GOTO_CYCLE')), errors.join('; '));
});

test('bleeding death enters the death scene through enterScene (visited + onEnter)', () => {
  const registry = createGenericRegistry();
  const s = story(
    {
      start: { id: 'start', title: 'S', text: '', next: 'other' },
      other: { id: 'other', title: 'O', text: '' },
      death: { id: 'death', title: 'D', text: '', onEnter: [{ type: 'set_flag', id: 'died', value: true }] },
    },
    {
      initial: { counters: { blood: 1 } },
      bleeding: { counter: 'blood', deathScene: 'death' },
    },
  );
  const session = createSession(s as never, 1, registry);
  const next = dispatch(session, { type: 'advance' });
  assert.equal(next.state.scene, 'death');
  assert.equal(next.state.status, 'lost');
  assert.equal(next.state.flags.died, true);
  assert.ok(next.state.visited.includes('death'));
});

test('effects command with goto performs a real enterScene transition', () => {
  const registry = createGenericRegistry();
  const s = story({
    start: { id: 'start', title: 'S', text: '' },
    b: { id: 'b', title: 'B', text: '', onEnter: [{ type: 'set_flag', id: 'enteredB', value: true }] },
  });
  const session = createSession(s as never, 1, registry);
  const next = dispatch(session, { type: 'effects', effects: [{ type: 'goto', scene: 'b' }] });
  assert.equal(next.state.scene, 'b');
  assert.equal(next.state.flags.enteredB, true);
  assert.ok(next.state.visited.includes('b'));
});
