import assert from 'node:assert/strict';
import test from 'node:test';
import { validateSchema } from '../lib/core/schema';

test('schema: object oneOf matches exactly one variant', () => {
  const schema = {
    type: 'object',
    oneOf: [{ required: ['a'] }, { required: ['b'] }],
  };
  assert.deepEqual(validateSchema({ a: 1 }, schema as any), []);
  assert.deepEqual(validateSchema({ b: 2 }, schema as any), []);
  // совпало две ветки
  assert.ok(validateSchema({ a: 1, b: 2 }, schema as any).length > 0);
  // не совпало ни одной
  assert.ok(validateSchema({}, schema as any).length > 0);
});

test('schema: object allOf is enforced', () => {
  const schema = {
    type: 'object',
    allOf: [{ required: ['a'] }, { required: ['b'] }],
  };
  assert.deepEqual(validateSchema({ a: 1, b: 2 }, schema as any), []);
  assert.ok(validateSchema({ a: 1 }, schema as any).length > 0);
});

test('schema: broken $ref throws instead of being silently ignored', () => {
  const schema = { $ref: '#/$defs/missing' };
  assert.throws(() => validateSchema({}, schema as any));
});
