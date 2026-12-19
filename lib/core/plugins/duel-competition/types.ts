/** Общая модель соревнования двух сторон. Конкретный конкурс живёт в contestState. */

export type DuelCompetitionContest = 'rybalka';
export type DuelCompetitionMode = 'bot' | 'pvp';
export type DuelCompetitionSide = 'host' | 'guest';
export type DuelCompetitionPhase = 'ready' | 'round' | 'round-end' | 'finished';
export type DuelCompetitionOutcome = { bite: boolean; caught: boolean };
export type DuelCompetitionLogEntry = { who: 'host' | 'guest' | 'system'; text: string };

export type DuelCompetitionConfig = {
  contest?: DuelCompetitionContest;
  mode?: DuelCompetitionMode;
  targetScore?: number;
};

export type DuelCompetitionSideState = {
  score: number;
  outcome?: DuelCompetitionOutcome;
};

export type DuelCompetitionTiming = { bite: number; catch: number };

export type RybalkaCompetitionHostStage = 'ready' | 'bite' | 'catch' | 'waiting';
export type RybalkaCompetitionGuestStage = 'idle' | 'casting' | 'bite' | 'catch' | 'waiting' | 'done';

export type RybalkaCompetitionState = {
  fatigue: number;
  intoxication: number;
  guestFatigue: number;
  guestIntoxication: number;
  hostStage: RybalkaCompetitionHostStage;
  guestStage: RybalkaCompetitionGuestStage;
  guestPlan?: DuelCompetitionOutcome;
  guestTiming?: DuelCompetitionTiming;
};

export type DuelCompetitionRoundResult = {
  round: number;
  hostOutcome: DuelCompetitionOutcome;
  guestOutcome: DuelCompetitionOutcome;
  hostPoint: boolean;
  guestPoint: boolean;
};

export type DuelCompetitionState = {
  contest: DuelCompetitionContest;
  mode: DuelCompetitionMode;
  round: number;
  targetScore: number;
  phase: DuelCompetitionPhase;
  host: DuelCompetitionSideState;
  guest: DuelCompetitionSideState;
  winner: DuelCompetitionSide | null;
  roundResult?: DuelCompetitionRoundResult;
  log: DuelCompetitionLogEntry[];
  contestState: RybalkaCompetitionState;
};

export type DuelCompetitionViewState = DuelCompetitionState & {
  hostBiteChance: number;
  hostCatchChance: number;
  guestBiteChance: number;
  guestCatchChance: number;
  ringSpeed: number;
  hostRingSpeed: number;
  guestRingSpeed: number;
};

export type DuelCompetitionEvent =
  | { type: 'start-round' }
  | { type: 'drink-beer'; payload?: { side?: DuelCompetitionSide } }
  | { type: 'stop-chance'; payload?: { position?: number; side?: DuelCompetitionSide } }
  | { type: 'guest-advance' }
  | { type: 'next-round' }
  | { type: 'restart' };
