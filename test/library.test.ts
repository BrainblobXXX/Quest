import assert from 'node:assert/strict';
import test from 'node:test';
import { devGroupLabel } from '../components/screens/Library';

test('library dev group label reflects actual statuses', () => {
  assert.equal(devGroupLabel([{ id: 'a', title: 'A', status: 'alpha' }]), 'АЛЬФА');
  assert.equal(devGroupLabel([{ id: 'a', title: 'A', status: 'beta' }]), 'БЕТА');
  assert.equal(devGroupLabel([
    { id: 'a', title: 'A', status: 'alpha' },
    { id: 'b', title: 'B', status: 'beta' },
  ]), 'БЕТА + АЛЬФА');
});
