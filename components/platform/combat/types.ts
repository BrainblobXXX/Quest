import type { ReactNode } from 'react';
import type { CoreCombatNode } from '@/lib/core';

export type CombatStageEnemy = CoreCombatNode['enemy'];
export type CombatStageAlly = NonNullable<CoreCombatNode['allies']>[number];
export type CombatStagePhase = CoreCombatNode['phase'] | 'prebattle' | 'prebattle-choice';

export type LegacyCombatAlly = {
  id: string;
  name: string;
  damage: string;
  weapon?: string | number;
  active: boolean;
};

export type LegacyCombatStage = {
  weaponImages?: Record<string, string>;
  weaponId: string;
  weaponDamage?: string;
  playerShooting?: boolean;
  enemyFrameSrc?: string;
  enemyVisual: 'idle' | 'player' | 'enemy' | 'dying' | 'dead';
  enemyHealth?: number;
  enemyArmor?: number;
  boss?: boolean;
  countPulse?: boolean;
  healthPulse?: boolean;
  allies?: readonly LegacyCombatAlly[];
  prebattlePlayerSlot?: ReactNode;
};

export type CombatStageProps = {
  phase: CombatStagePhase;
  enemy: CombatStageEnemy;
  assetBase?: string;
  enemyAsset?: string;
  effectFrames?: readonly string[];
  effectLabel?: string;
  prebattle?: boolean;
  weaponTitle?: string;
  weaponIcon?: string;
  allies?: readonly CombatStageAlly[];
  legacy?: LegacyCombatStage;
  shotOverride?: boolean;
  enemyHitOverride?: boolean;
  enemyCountOverride?: number;
  enemyHealthOverride?: number;
};
