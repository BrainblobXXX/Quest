import assert from 'node:assert/strict';
import test from 'node:test';
import type { LoadedCoreGame } from '../lib/games-core';
import { isPreparedGameReady, shouldClearPreparedSave } from '../lib/books/startFlow';

const game = {} as LoadedCoreGame;

test('prepared game validation error never requests clearSave', () => {
  const prepared = { game, saveProgress: false, clearSave: true };
  assert.equal(shouldClearPreparedSave(prepared, ['bad config'], null, 10), false);
  assert.equal(isPreparedGameReady(prepared, null, 10), false);
});

test('clearSave runs once after validation and gates mounting until done', () => {
  const prepared = { game, saveProgress: false, clearSave: true };
  assert.equal(shouldClearPreparedSave(prepared, [], null, 10), true);
  assert.equal(shouldClearPreparedSave(prepared, [], 10, 10), false);
  assert.equal(isPreparedGameReady(prepared, null, 10), false);
  assert.equal(isPreparedGameReady(prepared, 10, 10), true);
  const persistent = { game, saveProgress: true };
  assert.equal(shouldClearPreparedSave(persistent, [], null, 10), false);
  assert.equal(isPreparedGameReady(persistent, null, 10), true);
});
