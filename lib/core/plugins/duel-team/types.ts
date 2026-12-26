import type { DuelAction, DuelEffect, DuelZone, FighterCharacter } from '../duel-arena/types';

export type TeamSide = 'player' | 'enemy';
export type TeamUnit = {
  id: string;
  side: TeamSide;
  name: string;
  character: FighterCharacter;
  hp: number;
  maxHp: number;
  effects: DuelEffect;
  /** Постоянный лимит защит юнита (например, «алкаш» — 1). */
  baseDefenseLimit?: number;
  alive: boolean;
};

export type TeamUnitConfig = {
  id?: string;
  name: string;
  character?: FighterCharacter;
  characterFlag?: string;
  maxHp?: number;
  hp?: number;
  baseDefenseLimit?: number;
};

export type DuelTeamConfig = {
  mode: 'bot' | 'pvp';
  autoTargets?: boolean;
  player: TeamUnitConfig[];
  enemies: TeamUnitConfig[];
  background?: string;
  introLog?: string[];
  successScene?: string;
  failureScene?: string;
};

export type TeamPhase = 'targets' | 'zones' | 'battle' | 'finished';

export type TeamTargets = Record<string, string>;
export type TeamActions = Record<string, DuelAction>;

export type TeamBattleEvent =
  | { kind: 'initiative'; coin: boolean; firstId: string; firstSide: TeamSide }
  | { kind: 'attack'; attackerId: string; defenderId: string; originalTargetId: string; zone: DuelZone; blocked: boolean; damage: number; hpAfter: Record<string, number>; mutual?: boolean }
  | { kind: 'counter'; attackerId: string; defenderId: string; zone: DuelZone; blocked: boolean; damage: number; hpAfter: Record<string, number> }
  | { kind: 'death'; unitId: string; side: TeamSide };

export type TeamBattleResult = {
  round: number;
  startUnits: Record<string, TeamUnit>;
  events: TeamBattleEvent[];
  winnerSide: TeamSide | null;
  draw: boolean;
};

export type DuelTeamState = {
  round: number;
  phase: TeamPhase;
  mode: 'bot' | 'pvp';
  autoTargets: boolean;
  units: Record<string, TeamUnit>;
  order: string[];
  targets: TeamTargets;
  actions: TeamActions;
  protection: Record<string, string>;
  battle: TeamBattleResult | null;
  winnerSide: TeamSide | null;
  background: string;
  introLog: string[];
  successScene?: string;
  failureScene?: string;
};

export type DuelTeamViewState = {
  round: number;
  phase: TeamPhase;
  mode: 'bot' | 'pvp';
  units: Record<string, TeamUnit>;
  order: string[];
  targets: TeamTargets;
  actions: TeamActions;
  protection: Record<string, string>;
  battle: TeamBattleResult | null;
  winnerSide: TeamSide | null;
  background: string;
  introLog: string[];
};

export type DuelTeamEvent =
  | { type: 'targets'; payload: TeamTargets }
  | { type: 'zones'; payload: TeamActions }
  | { type: 'battle-done' };
