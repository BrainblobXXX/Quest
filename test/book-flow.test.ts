import assert from 'node:assert/strict';
import test from 'node:test';
import { planStoryFreshStart, planStoryRestart, selectionClearsStorySave } from '../lib/books/flow';

test('fresh story start with selection offers selection before clearing save', () => {
  assert.equal(planStoryFreshStart(true), 'select');
  assert.equal(planStoryFreshStart(false), 'fresh');
});

test('restart of a continued save returns to selection when the choice is unknown', () => {
  assert.deepEqual(planStoryRestart(true, null), { kind: 'go-to-selection' });
  assert.deepEqual(planStoryRestart(true, { selection: undefined, selectionFlags: undefined }), { kind: 'go-to-selection' });
  assert.deepEqual(planStoryRestart(true, { selectionFlags: {} }), { kind: 'go-to-selection' });
});

test('restart keeps selection and flags when they are known', () => {
  assert.deepEqual(
    planStoryRestart(true, { selection: 'alt_girl', selectionFlags: { heroine: 'alt_girl' } }),
    { kind: 'restart-same' },
  );
  assert.deepEqual(planStoryRestart(false, null), { kind: 'restart-same' });
});

test('selection confirm clears save only for the story mode', () => {
  assert.equal(selectionClearsStorySave('story', 'story', 'story'), true);
  assert.equal(selectionClearsStorySave('bot', 'story', 'story'), false);
  assert.equal(selectionClearsStorySave('story', 'bot', 'standalone'), false);
});
