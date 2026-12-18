import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateZombieArcadeWave,
  zombieArcadeBaseCount,
  zombieArcadeBaseLoot,
  zombieArcadeDifficulty,
  zombieArcadeLootMultiplier,
  zombieArcadeLoot,
  ZOMBIE_ARCADE_ENEMIES,
} from '../lib/zombieArcade';

test('zombie arcade base wave has 3..8 enemies; wave 1 is half, wave 2 base, then x1.5', () => {
  assert.equal(zombieArcadeBaseCount(() => 0), 3);
  assert.equal(zombieArcadeBaseCount(() => 0.999), 8);
  assert.equal(zombieArcadeDifficulty(1), 0.5);
  assert.equal(zombieArcadeDifficulty(2), 1);
  assert.equal(zombieArcadeDifficulty(3), 1.5);
  assert.equal(zombieArcadeDifficulty(10), 1.5 ** 8);
  assert.equal(zombieArcadeLootMultiplier(1), 1);
  assert.equal(zombieArcadeLootMultiplier(2), 1.5);
  assert.equal(generateZombieArcadeWave(1, () => 0.999).count, 4);
  assert.equal(generateZombieArcadeWave(2, () => 0.999).count, 8);
  assert.equal(generateZombieArcadeWave(3, () => 0.999).count, 12);
});

test('zombie arcade base loot is 15..25 and multiplies by 1.5 per wave', () => {
  assert.equal(zombieArcadeBaseLoot(() => 0), 15);
  assert.equal(zombieArcadeBaseLoot(() => 0.999), 25);
  assert.equal(zombieArcadeLoot({ wave: 1, enemy: ZOMBIE_ARCADE_ENEMIES.rats, count: 3 }, () => 0), 15);
  assert.equal(zombieArcadeLoot({ wave: 2, enemy: ZOMBIE_ARCADE_ENEMIES.rats, count: 5 }, () => 0), 23);
  assert.ok(zombieArcadeLoot({ wave: 10, enemy: ZOMBIE_ARCADE_ENEMIES.rats, count: 100 }, () => 0.999) > 900);
});

test('zombie arcade waves 11 and 12 are Kong and Yurr bosses', () => {
  const kong = generateZombieArcadeWave(11, () => 0);
  assert.equal(kong.enemy.kind, 'kong');
  assert.equal(kong.count, 1);
  assert.equal(kong.enemy.name, ZOMBIE_ARCADE_ENEMIES.kong.name);
  const yurr = generateZombieArcadeWave(12, () => 0);
  assert.equal(yurr.enemy.kind, 'yurr');
  assert.equal(yurr.count, 1);
});

test('zombie arcade waves 1-2 exclude armed zombies, wave 3+ include them', () => {
  for (const waveNumber of [1, 2]) {
    for (let index = 0; index < 20; index += 1) {
      const enemyIndex = index % 4;
      const wave = generateZombieArcadeWave(waveNumber, () => enemyIndex % 3 / 3 + 0.1);
      assert.notEqual(wave.enemy.kind, 'armed');
    }
  }
  const armed = generateZombieArcadeWave(3, () => 0.99);
  assert.equal(armed.enemy.kind, 'armed');
});

test('zombie arcade normal waves use basic enemies and scaled counts', () => {
  const wave = generateZombieArcadeWave(10, () => 0.999);
  assert.equal(wave.count, Math.round(8 * 1.5 ** 8));
  assert.ok(['rats', 'dogs', 'zombies', 'armed'].includes(wave.enemy.kind));
  const loot = zombieArcadeLoot({ wave: 1, enemy: ZOMBIE_ARCADE_ENEMIES.rats, count: 5 }, () => 0.5);
  assert.equal(loot, 20);
  assert.equal(zombieArcadeLoot({ wave: 11, enemy: ZOMBIE_ARCADE_ENEMIES.kong, count: 1 }, () => 0.5), Math.round(20 * 1.5 ** 10));
  assert.equal(zombieArcadeLoot({ wave: 12, enemy: ZOMBIE_ARCADE_ENEMIES.yurr, count: 1 }, () => 0.5), Math.round(20 * 1.5 ** 11));
});
