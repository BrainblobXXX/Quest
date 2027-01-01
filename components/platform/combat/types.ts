import type { CoreCombatNode } from '@/lib/core';

export type CombatStageEnemy = CoreCombatNode['enemy'];
export type CombatStageAlly = NonNullable<CoreCombatNode['allies']>[number];
export type CombatStagePhase = CoreCombatNode['phase'] | 'prebattle' | 'prebattle-choice';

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
  shotOverride?: boolean;
  enemyHitOverride?: boolean;
  enemyCountOverride?: number;
  enemyHealthOverride?: number;
};
