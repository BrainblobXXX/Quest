import assert from 'node:assert/strict';
import test from 'node:test';
import { runPluginConformance } from '../lib/core';
import { checkPlugin, duelPlugin, fishingPlugin } from '../lib/mechanics';
import { rybalkaFishingPlugin } from '../lib/books/rybalka/plugins';

test('built-in check plugin passes conformance', () => {
  const report = runPluginConformance(checkPlugin, { formula: '1d6', difficulty: 2 }, [{ type: 'roll' }]);
  assert.equal(report.ok, true);
});

test('built-in simple fishing plugin passes conformance', () => {
  const report = runPluginConformance(fishingPlugin, { attempts: 2, chance: 1 }, [{ type: 'cast' }, { type: 'cast' }]);
  assert.equal(report.ok, true);
});

test('duel plugin passes conformance', () => {
  const report = runPluginConformance(
    duelPlugin,
    { enemySkill: 1, enemyHealth: 2, enemyDamage: 1 },
    [{ type: 'attack' }, { type: 'attack' }],
  );
  assert.equal(report.ok, true);
});

test('rybalka plugin passes conformance across its phases', () => {
  const report = runPluginConformance(
    rybalkaFishingPlugin,
    {
      baits: [{ id: 'worm', label: 'Червь', item: 'worm' }],
      fish: [{ id: 'crucian', label: 'Карась', item: 'crucian', money: 100, baits: ['worm'] }],
      biteChance: 1,
      catchChance: 1,
      netItem: 'net',
      success: 'catch',
    },
    [
      { type: 'bait:worm' },
      { type: 'cast' },
      { type: 'hook' },
      { type: 'net' },
      { type: 'finish' },
    ],
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});
