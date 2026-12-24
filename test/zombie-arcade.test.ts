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

test('zombie arcade waves 9 and 10 are Kong and Yurr bosses with new stats', () => {
  const kong = generateZombieArcadeWave(9, () => 0);
  assert.equal(kong.enemy.kind, 'kong');
  assert.equal(kong.count, 1);
  assert.equal(kong.enemy.name, ZOMBIE_ARCADE_ENEMIES.kong.name);
  assert.equal(kong.enemy.health, 15);
  assert.equal(kong.enemy.armor, 10);
  assert.equal(kong.enemy.attack, 20);
  const yurr = generateZombieArcadeWave(10, () => 0);
  assert.equal(yurr.enemy.kind, 'yurr');
  assert.equal(yurr.count, 1);
  assert.equal(yurr.enemy.health, 30);
  assert.equal(yurr.enemy.enemyAttackRoll, '1d6');
  assert.equal(yurr.enemy.attackMultiplier, 2);
});

test('zombie arcade early waves use rats/dogs, later waves use dogs/zombies/armed', () => {
  for (const waveNumber of [1, 2]) {
    for (let index = 0; index < 20; index += 1) {
      const wave = generateZombieArcadeWave(waveNumber, () => (index % 2) * 0.9 + 0.05);
      assert.ok(['rats', 'dogs'].includes(wave.enemy.kind));
    }
  }
  const armed = generateZombieArcadeWave(3, () => 0.99);
  assert.equal(armed.enemy.kind, 'armed');
  for (let index = 0; index < 20; index += 1) {
    const wave = generateZombieArcadeWave(3, () => (index % 3) * 0.3 + 0.1);
    assert.notEqual(wave.enemy.kind, 'rats');
  }
});

test('zombie arcade normal waves use basic enemies and scaled counts', () => {
  const wave = generateZombieArcadeWave(8, () => 0.999);
  assert.equal(wave.count, Math.round(8 * 1.5 ** 6));
  assert.ok(['dogs', 'zombies', 'armed'].includes(wave.enemy.kind));
  const loot = zombieArcadeLoot({ wave: 1, enemy: ZOMBIE_ARCADE_ENEMIES.rats, count: 5 }, () => 0.5);
  assert.equal(loot, 20);
  assert.equal(zombieArcadeLoot({ wave: 9, enemy: ZOMBIE_ARCADE_ENEMIES.kong, count: 1 }, () => 0.5), Math.round(20 * 1.5 ** 8));
  assert.equal(zombieArcadeLoot({ wave: 10, enemy: ZOMBIE_ARCADE_ENEMIES.yurr, count: 1 }, () => 0.5), Math.round(20 * 1.5 ** 9));
});
