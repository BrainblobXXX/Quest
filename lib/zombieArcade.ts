/** Чистая логика аркадного выживания «Кровь зомби». */

export type ZombieArcadeEnemyKind = 'rats' | 'dogs' | 'zombies' | 'armed' | 'kong' | 'yurr';

export type ZombieArcadeEnemy = {
  kind: ZombieArcadeEnemyKind;
  name: string;
  attack: number;
  health: number;
  armor?: number;
  boss?: boolean;
  enemyAttackRoll?: string;
  attackMultiplier?: number;
  asset: string;
};

export type ZombieArcadeWave = {
  wave: number;
  enemy: ZombieArcadeEnemy;
  count: number;
};

export const ZOMBIE_ARCADE_NORMAL_WAVES = 8;
export const ZOMBIE_ARCADE_TOTAL_WAVES = 10;

export const ZOMBIE_ARCADE_ENEMIES: Record<ZombieArcadeEnemyKind, ZombieArcadeEnemy> = {
  rats: { kind: 'rats', name: 'Крысы', attack: 1, health: 1, asset: 'assets/rats/rats.json' },
  dogs: { kind: 'dogs', name: 'Собаки', attack: 1, health: 1, asset: 'assets/dogs/dogs.json' },
  zombies: { kind: 'zombies', name: 'Зомби без оружия', attack: 1, health: 1, asset: 'assets/zombies/zombies.json' },
  armed: { kind: 'armed', name: 'Зомби с оружием', attack: 2, health: 1, asset: 'assets/zombie-axe/zombie-axe.json' },
  kong: { kind: 'kong', name: 'Зомби-Конг', attack: 20, health: 15, armor: 10, boss: true, asset: 'assets/zombie-kong/zombie-kong.json' },
  yurr: { kind: 'yurr', name: 'Юрр', attack: 1, health: 30, boss: true, enemyAttackRoll: '1d6', attackMultiplier: 2, asset: 'assets/yurr/yurr.json' },
};

const BASIC_KINDS: ZombieArcadeEnemyKind[] = ['dogs', 'zombies', 'armed'];
const EARLY_BASIC_KINDS: ZombieArcadeEnemyKind[] = ['rats', 'dogs'];

export function zombieArcadeDifficulty(wave: number): number {
  // 1-я волна — половина базового отряда, 2-я — базовое,
  // каждая следующая умножает количество на 1.5.
  if (wave <= 1) return 0.5;
  return 1.5 ** (wave - 2);
}

export function zombieArcadeLootMultiplier(wave: number): number {
  // Деньги умножаются на 1.5 начиная уже с первой волны.
  return 1.5 ** Math.max(0, wave - 1);
}

export function zombieArcadeBaseCount(random: () => number = Math.random): number {
  // Базовый отряд: от 3 до 8 противников.
  return 3 + Math.min(5, Math.floor(random() * 6));
}

export function zombieArcadeBaseLoot(random: () => number = Math.random): number {
  // Базовый лут: от 15 до 25 долларов.
  return 15 + Math.min(10, Math.floor(random() * 11));
}

export function generateZombieArcadeWave(wave: number, random: () => number = Math.random): ZombieArcadeWave {
  if (wave === 9) return { wave, enemy: ZOMBIE_ARCADE_ENEMIES.kong, count: 1 };
  if (wave === 10) return { wave, enemy: ZOMBIE_ARCADE_ENEMIES.yurr, count: 1 };
  const pool = wave < 3 ? EARLY_BASIC_KINDS : BASIC_KINDS;
  const enemyKind = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  const baseCount = zombieArcadeBaseCount(random);
  const count = Math.max(1, Math.round(baseCount * zombieArcadeDifficulty(wave)));
  return { wave, enemy: ZOMBIE_ARCADE_ENEMIES[enemyKind], count };
}

export function zombieArcadeLoot(wave: ZombieArcadeWave, random: () => number = Math.random): number {
  const baseLoot = zombieArcadeBaseLoot(random);
  return Math.max(1, Math.round(baseLoot * zombieArcadeLootMultiplier(wave.wave)));
}

export type ZombieArcadeWeapon = {
  id: string;
  title: string;
  damage: string;
  icon?: string;
  ammo?: string;
};

export const ZOMBIE_ARCADE_MAX_STAMINA = 40;
export const ZOMBIE_ARCADE_START_WEAPONS = ['fists'] as const;
export const ZOMBIE_ARCADE_WEAPON_DEFS: readonly ZombieArcadeWeapon[] = [
  { id: 'fists', title: 'Кулаки', damage: '1d6-3', icon: 'assets/weapons/bare_hands.webp' },
  { id: 'penknife', title: 'Перочинный ножик', damage: '1d6-2', icon: 'assets/weapons/knife.webp' },
  { id: 'baseball_bat', title: 'Бейсбольная бита', damage: '1d6-1', icon: 'assets/weapons/bat.webp' },
  { id: 'crowbar', title: 'Лом', damage: '1d6', icon: 'assets/weapons/crowbar.webp' },
  { id: 'axe', title: 'Топор', damage: '1d6+1', icon: 'assets/weapons/axe.webp' },
  { id: 'sword', title: 'Меч', damage: '1d6+2', icon: 'assets/weapons/sword.webp' },
  { id: 'pistol', title: 'Пистолет', damage: '1d6+3', icon: 'assets/weapons/pistol.webp', ammo: 'ammo' },
  { id: 'sawed_off', title: 'Обрез дробовика', damage: '1d6+4', icon: 'assets/weapons/sawed_off.webp', ammo: 'shotgun_ammo' },
  { id: 'shotgun', title: 'Дробовик', damage: '1d6+5', icon: 'assets/weapons/shotgun.webp', ammo: 'shotgun_ammo' },
  { id: 'submachine', title: 'Пистолет-пулемет', damage: '2d6+5', icon: 'assets/weapons/submachine.webp', ammo: 'ammo' },
  { id: 'chainsaw', title: 'Бензопила', damage: '2d6+3', icon: 'assets/weapons/chainsaw.webp' },
];

export const ZOMBIE_ARCADE_WEAPON_PRICES: Record<string, number> = {
  penknife: 15,
  baseball_bat: 20,
  crowbar: 25,
  axe: 40,
  sword: 50,
  pistol: 50,
  sawed_off: 55,
  shotgun: 65,
  submachine: 80,
  chainsaw: 75,
};

export const ZOMBIE_ARCADE_AMMO_PRICES: Record<string, number> = { ammo: 10, shotgun_ammo: 15 };
export const ZOMBIE_ARCADE_MEDKIT_PRICE = 25;
export const ZOMBIE_ARCADE_GRENADE_PRICE = 20;
export const ZOMBIE_ARCADE_MAX_MEDKITS = 3;
export const ZOMBIE_ARCADE_MAX_GRENADES = 5;
export const ZOMBIE_ARCADE_GRENADE_ITEM = 'grenade';
export const ZOMBIE_ARCADE_GRENADE_DAMAGE = '2d6+1';

