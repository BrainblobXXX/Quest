import assert from 'node:assert/strict';
import test from 'node:test';
import { runCombatSequence } from '../lib/core/combatSequence';

test('combat sequence runs steps in order and completes', async () => {
  const seen: string[] = [];
  await runCombatSequence(
    [{ id: 'roll', delayMs: 1 }, { id: 'hit', delayMs: 1 }, { id: 'victory', delayMs: 0 }],
    { onStep: (step) => seen.push(step.id), onDone: () => seen.push('done') },
  );
  assert.deepEqual(seen, ['roll', 'hit', 'victory', 'done']);
});

test('combat sequence can be cancelled', async () => {
  const controller = new AbortController();
  const seen: string[] = [];
  const promise = runCombatSequence(
    [{ id: 'roll', delayMs: 20 }, { id: 'hit', delayMs: 20 }],
    { onStep: (step) => seen.push(step.id), onCancelled: () => seen.push('cancelled') },
    controller.signal,
  );
  controller.abort();
  await promise;
  assert.deepEqual(seen, ['cancelled']);
});
