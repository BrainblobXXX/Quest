import assert from 'node:assert/strict';
import test from 'node:test';
import { SignedPluginRegistry, signPluginPackage, verifyPluginPackage } from '../lib/core';

const base = {
  manifest: { id: 'third-party', version: '1.0.0', apiVersion: '0.1', permissions: [] },
  source: 'module.exports = { reduce: (s) => ({ state: s, effects: [], status: "active" }) };',
};

test('plugin package signature verifies and detects tampering', async () => {
  const signed = await signPluginPackage(base, 'dev-secret');
  assert.equal(await verifyPluginPackage(signed, 'dev-secret'), true);
  assert.equal(await verifyPluginPackage(signed, 'wrong-secret'), false);
  const tampered = { ...signed, source: `${signed.source}\n// changed` };
  assert.equal(await verifyPluginPackage(tampered, 'dev-secret'), false);
});

test('signed registry rejects unsigned and accepts valid packages', async () => {
  const registry = new SignedPluginRegistry('dev-secret');
  await assert.rejects(() => registry.add({ ...base } as never), /E_PLUGIN_SIGNATURE/);
  const signed = await signPluginPackage(base, 'dev-secret');
  await registry.add(signed);
  assert.equal(registry.get('third-party')?.manifest.version, '1.0.0');
});
