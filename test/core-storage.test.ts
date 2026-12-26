import assert from 'node:assert/strict';
import test from 'node:test';
import { createSave, type CoreSession } from '../lib/core';

test('UI-8: createSave caps events with a ring buffer', () => {
  const session = {
    story: { id: 'test', revision: undefined },
    state: { scene: 'a', log: [] },
    seed: undefined,
    events: Array.from({ length: 500 }, (_, index) => ({ type: 'test', index })),
  } as unknown as CoreSession;
  const save = createSave(session);
  assert.equal(save.events!.length, 200);
  assert.equal((save.events![0] as unknown as { index: number }).index, 300);
});
