import assert from 'node:assert/strict';
import test from 'node:test';
import { initialRollTotal, rollInitialFaces } from '../lib/initialRolls';

test('initial roll faces use the formula dice size', () => {
  assert.deepEqual(rollInitialFaces('1d100', () => 0.5), [51]);
  assert.deepEqual(rollInitialFaces('2d6', () => 0.5), [4, 4]);
});

test('initial roll total includes formula bonus and clamps to max', () => {
  assert.equal(initialRollTotal(0, [51]), 51);
  assert.equal(initialRollTotal(10, [2, 3], 20), 15);
  assert.equal(initialRollTotal(0, [2], undefined, 3), 5);
});
