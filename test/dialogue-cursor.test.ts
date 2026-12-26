import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession, dispatch } from '../lib/core';
import {
  initialDialogueState,
  shouldApplyLineEffects,
  shouldResetDialogueOnChange,
} from '../lib/dialogueCursor';

const story = {
  format: 'story/1',
  id: 'dialogue-cursor-test',
  title: 'Cursor',
  start: 'a',
  scenes: { a: { id: 'a', title: 'A', text: '' }, b: { id: 'b', title: 'B', text: '' } },
};

test('UI-1: dialogue.cursor command persists cursor in state', () => {
  const registry = { get: () => undefined } as never;
  const session = createSession(story as never, undefined, registry as never);
  const next = dispatch(session, { type: 'dialogue.cursor', scene: 'a', line: 3, resolved: { 1: 'Реплика' } });
  assert.deepEqual(next.state.dialogueCursor, { scene: 'a', line: 3, resolved: { 1: 'Реплика' } });
});

test('UI-1: cursor restored from save is kept on mount and not reset to 0', () => {
  const state = initialDialogueState(3, { 1: 'Реплика' });
  assert.equal(state.lineIndex, 3);
  assert.deepEqual(state.resolvedReplies, { 1: 'Реплика' });
  // Восстановленный курсор не сбрасывается первым монтированием.
  assert.equal(shouldResetDialogueOnChange(null, { lines: [] }), false);
  // А реальная смена диалога — сбрасывается.
  assert.equal(shouldResetDialogueOnChange({ lines: [] }, { lines: [] }), true);
});

test('UI-1: restored dialogue does not re-apply effects of lines <= restored', () => {
  const applied = new Set<number>();
  // Строки 0..3 уже показаны до перезагрузки.
  for (let i = 0; i <= 3; i += 1) {
    assert.equal(shouldApplyLineEffects(i, 3, applied), false);
  }
  // Следующая строка применяется ровно один раз.
  assert.equal(shouldApplyLineEffects(4, 3, applied), true);
  applied.add(4);
  assert.equal(shouldApplyLineEffects(4, 3, applied), false);
});

test('UI-1: fresh dialogue applies the first line effect', () => {
  assert.equal(shouldApplyLineEffects(0, undefined, new Set()), true);
});

test('UI-1: switching scene clears the previous scene dialogue cursor', () => {
  const registry = { get: () => undefined } as never;
  const session = createSession(story as never, undefined, registry as never);
  const withCursor = dispatch(session, { type: 'dialogue.cursor', scene: 'a', line: 2, resolved: {} });
  const moved = dispatch(withCursor, { type: 'goto', scene: 'b' });
  assert.equal(moved.state.dialogueCursor, undefined);
});

test('UI-9: runOptions.set merges run parameters into state', () => {
  const registry = { get: () => undefined } as never;
  const session = createSession(story as never, undefined, registry as never);
  const first = dispatch(session, { type: 'runOptions.set', options: { duelDifficulty: 'hard' } });
  const second = dispatch(first, { type: 'runOptions.set', options: { consumeAmmo: 'yes' } });
  assert.deepEqual(second.state.runOptions, { duelDifficulty: 'hard', consumeAmmo: 'yes' });
});
