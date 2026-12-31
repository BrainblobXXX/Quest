import type { ZombieCombatState, ZombieCombatConfig } from '../zombieCombat';
import type { CoreViewModel } from '../../../../core/view';
import type { ZombieArcadeWeapon, ZombieArcadeWave } from '../../../../zombieArcade';
import type { ZombieDifficulty } from '../../../../zombieDifficulty';

export type ArcadeMiniBattlePhase = 'intro' | 'battle' | 'shop' | 'victory' | 'defeat';
export type ArcadeMiniBattleConfig = { contest?: 'zombie-blood'; difficulty?: ZombieDifficulty };
export type ArcadeMiniBattleAmmo = Record<'ammo' | 'shotgun_ammo', number>;

export type ArcadeMiniBattleState = {
  contest: 'zombie-blood';
  difficulty: ZombieDifficulty;
  phase: ArcadeMiniBattlePhase;
  waveNumber: number;
  wave?: ZombieArcadeWave;
  money: number;
  weapons: string[];
  ammo: ArcadeMiniBattleAmmo;
  medkits: number;
  grenades: number;
  stamina: number;
  lastLoot: number;
  battle?: ZombieCombatState;
  battleConfig?: ZombieCombatConfig;
  log: string[];
};

export type ArcadeMiniBattleViewState = ArcadeMiniBattleState & {
  battleView?: CoreViewModel;
  weaponDefs: readonly ZombieArcadeWeapon[];
};

export type ArcadeMiniBattleEvent =
  | { type: 'start' }
  | { type: 'next-wave' }
  | { type: 'restart' }
  | { type: 'buy-weapon'; payload?: { id?: string } }
  | { type: 'buy-ammo'; payload?: { id?: string } }
  | { type: 'buy-medkit' }
  | { type: 'buy-grenade' }
  | { type: 'battle'; payload?: { type?: string; payload?: unknown } };
