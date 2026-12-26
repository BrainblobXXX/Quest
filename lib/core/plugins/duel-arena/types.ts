export type DuelZone = 'head' | 'torso' | 'arms' | 'groin' | 'legs';
export type DuelSlot = 'host' | 'guest';
export type DuelStatus = 'selecting' | 'active' | 'finished';
export type DuelFinishReason = 'ko' | 'forfeit' | 'disconnect' | null;

export type DuelAction = {
  attackZone: DuelZone | null;
  defenseZones: DuelZone[];
};

export type DuelEffect = {
  zone: DuelZone | null;
  defenseLimit: number;
  /** Принудительный порядок удара: head — второй, groin — первый. */
  initiative: 'first' | 'second' | null;
};

export type FighterCharacter =
  | 'gopnic'
  | 'zahar'
  | 'alco'
  | 'bomz'
  | 'bimbo'
  | 'alt_girl'
  | 'normie';

export type DuelFighter = {
  slot: DuelSlot;
  name: string;
  character: FighterCharacter | null;
  hp: number;
  /** Максимум HP для отображения и реванша. По умолчанию GAME_MAX_HP. */
  maxHp?: number;
  /** Базовый лимит защит (например, у пьяного алкаша — 1). */
  baseDefenseLimit?: number;
  effects: DuelEffect;
  ready: boolean;
};

export type DuelStrike = {
  attacker: DuelSlot;
  defender: DuelSlot;
  attackZone: DuelZone;
  defenseZones: DuelZone[];
  blocked: boolean;
  damage: number;
  hpAfter: Record<DuelSlot, number>;
};

export type DuelRoundResult = {
  round: number;
  firstPlayer: DuelSlot | null;
  /** Был ли бросок монетки. При дебафе head/groin порядок задан заранее. */
  coin: boolean;
  startHp: Record<DuelSlot, number>;
  endHp: Record<DuelSlot, number>;
  attacks: Record<DuelSlot, DuelZone | null>;
  defenses: Record<DuelSlot, DuelZone[]>;
  damage: Record<DuelSlot, number>;
  strikes: DuelStrike[];
  winner: DuelSlot | null;
  draw: boolean;
};

export type DuelState = {
  id: string;
  round: number;
  status: DuelStatus;
  host: DuelFighter;
  guest: DuelFighter;
  winner: DuelSlot | null;
  finishReason: DuelFinishReason;
  lastRound: DuelRoundResult | null;
};

export type DuelConfig = {
  id: string;
  title: string;
  assetBase: string;
  assetVersion: string;
};


export type BattleScript = {
  roundStart: string | null;
  attackComments: Array<string | null>;
  reactionComments: Array<string | null>;
  finish: string | null;
};

export type DuelArenaConfig = {
  mode: 'bot' | 'pvp';
  playerCharacter?: FighterCharacter;
  playerCharacterFlag?: string;
  opponent?: FighterCharacter | 'random';
  opponentFlag?: string;
  opponentName?: string;
  roster?: readonly FighterCharacter[];
  opponentMaxHp?: number;
  opponentStartHp?: number;
  opponentBaseDefenseLimit?: number;
  background?: string;
  introLog?: string[];
  successScene?: string;
  failureScene?: string;
};

export type DuelArenaPhase = 'select' | 'battle' | 'finished';

export type DuelArenaState = {
  duel: DuelState;
  introLog: string[];
  phase: DuelArenaPhase;
  lastRound: DuelRoundResult | null;
  lastScript: BattleScript | null;
  pendingOutcome: 'win' | 'lose' | null;
  pendingHostAction?: DuelAction | null;
  pendingGuestAction?: DuelAction | null;
  mode: 'bot' | 'pvp';
  background: string;
  opponentName: string;
  successScene?: string;
  failureScene?: string;
  /** Исходный конфиг боя — нужен для rematch/restart без потери настроек. */
  config?: DuelArenaConfig;
};

export type DuelArenaEvent = { type: 'action'; payload?: DuelAction } | { type: 'battle-done' } | { type: 'rematch' };

export type DuelArenaViewState = {
  duel: DuelState;
  phase: DuelArenaPhase;
  introLog: string[];
  lastRound: DuelRoundResult | null;
  lastScript: BattleScript | null;
  background: string;
  opponentName: string;
};
