import assert from 'node:assert/strict';
import test from 'node:test';
import { validatePluginConfig } from '../lib/core/plugin-schemas';

test('plugin schema: duel-arena validates config', () => {
  assert.deepEqual(validatePluginConfig('duel-arena', { mode: 'bot' }), []);
  assert.ok(validatePluginConfig('duel-arena', { mode: 'bot' }).length === 0);
  assert.ok(validatePluginConfig('duel-arena', { mode: 'bot', playerCharacter: 'nope' }).length > 0);
  assert.ok(validatePluginConfig('duel-arena', {}).length > 0);
});

test('plugin schema: duel-team validates config', () => {
  const valid = { mode: 'bot', player: [{ name: 'ИГРОК' }], enemies: [{ name: 'ВРАГ' }] };
  assert.deepEqual(validatePluginConfig('duel-team', valid), []);
  assert.ok(validatePluginConfig('duel-team', { mode: 'bot', player: [] }).length > 0);
  assert.ok(validatePluginConfig('duel-team', { ...valid, player: [{ name: 'ИГРОК', character: 'nope' }] }).length > 0);
});

test('plugin schema: tactical validates config', () => {
  assert.deepEqual(validatePluginConfig('tactical', { width: 8, height: 8, start: { q: 0, r: 0 } }), []);
  assert.ok(validatePluginConfig('tactical', { movesPerTurn: 'two' }).length > 0);
  assert.ok(validatePluginConfig('tactical', { unknownField: true }).length > 0);
});

test('plugin schema: taphophobia validates config', () => {
  assert.deepEqual(validatePluginConfig('taphophobia', { mode: 'coffin', success: 'ok' }), []);
  assert.ok(validatePluginConfig('taphophobia', { mode: 'nope', success: 'ok' }).length > 0);
  assert.ok(validatePluginConfig('taphophobia', { mode: 'coffin' }).length > 0);
});
