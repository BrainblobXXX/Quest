import type { BrawlConfig, BrawlState } from '../../../mechanics/brawl';
import type { CoreViewModel } from '../../../core/view';
import type { SteelRatArenaShopOffer } from './data';

export type SteelRatArenaPhase = 'intro' | 'battle' | 'shop' | 'victory' | 'defeat';
export type SteelRatArenaInventory = {
  smoke: number;
  sleep: number;
  medkit: number;
  belt: number;
};

export type SteelRatArenaWeaponId = 'knife' | 'sword' | 'morning_star' | 'staff';

export type SteelRatArenaConfig = {
  brawl: BrawlConfig;
};

export type SteelRatArenaState = {
  phase: SteelRatArenaPhase;
  waveNumber: number;
  money: number;
  hp: number;
  hpBonus: number;
  armor: boolean;
  weapons: SteelRatArenaWeaponId[];
  inventory: SteelRatArenaInventory;
  lastLoot: number;
  brawlConfig: BrawlConfig;
  battle?: BrawlState;
  battleConfig?: BrawlConfig;
  log: string[];
};

export type SteelRatArenaViewState = Omit<SteelRatArenaState, 'brawlConfig' | 'battle' | 'battleConfig'> & {
  battleView?: CoreViewModel;
  maxHp: number;
  offers: readonly SteelRatArenaShopOffer[];
  totalWaves: number;
  waveTitle: string;
};
