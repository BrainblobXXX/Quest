import type { ZombieCombatState, ZombieCombatConfig } from '../zombieCombat';
import type { CoreViewModel } from '../../view';
import type { ZombieArcadeWeapon, ZombieArcadeWave } from '../../../zombieArcade';

export type ArcadeMiniBattlePhase = 'intro' | 'battle' | 'shop' | 'victory' | 'defeat';
export type ArcadeMiniBattleConfig = { contest?: 'zombie-blood' };
export type ArcadeMiniBattleAmmo = Record<'ammo' | 'shotgun_ammo', number>;

export type ArcadeMiniBattleState = {
  contest: 'zombie-blood';
  phase: ArcadeMiniBattlePhase;
  waveNumber: number;
  wave?: ZombieArcadeWave;
  money: number;
  weapons: string[];
  ammo: ArcadeMiniBattleAmmo;
  medkits: number;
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
  | { type: 'battle'; payload?: { type?: string; payload?: unknown } };
