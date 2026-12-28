export type BrawlSide = 'party' | 'enemies';

export type BrawlVisual = 'passive' | 'attack' | 'block' | 'hurt' | 'death';

export type BrawlDebuffId = 'bleed' | 'stun' | 'weak' | 'vulnerable';

export type BrawlStatuses = Partial<Record<BrawlDebuffId | 'invisible', boolean>>;

export type BrawlAbilityDef = {
  title: string;
  damage: number;
  debuff: BrawlDebuffId;
  /** Сколько монет бросается на проверку попадания. По умолчанию 3. */
  coins?: number;
  /** Сколько орлов нужно для попадания. По умолчанию 2 (для 3 монет). */
  need?: number;
  description?: string;
};

export type BrawlCharacterDef = {
  name: string;
  hp: number;
  sprite?: string;
  abilities: readonly string[];
};

export type BrawlDebuffDef = {
  title: string;
  description?: string;
};

export type BrawlItemKind = 'smoke' | 'sleep' | 'belt' | 'heal';

export type BrawlItemDef = {
  id: string;
  itemId?: string;
  title: string;
  shortTitle?: string;
  kind: BrawlItemKind;
  icon?: string;
  counterId?: string;
  useText?: string;
  heal?: number;
  /** Полностью восстанавливает HP вместо фиксированного лечения. */
  fullHeal?: boolean;
  /** Не расходовать предмет из инвентаря. */
  keepInventory?: boolean;
  /** Количество использований за бой (независимо от количества в инвентаре). */
  chargesPerBattle?: number;
};

export type BrawlOutcomeResult = 'win' | 'lose' | 'fail' | 'stun' | 'scene';

export type BrawlOutcome = {
  result: BrawlOutcomeResult;
  scene?: string;
  message?: string;
};

export type BrawlConfig = {
  party?: readonly string[];
  enemies: readonly string[];
  characters?: Record<string, BrawlCharacterDef>;
  abilities?: Record<string, BrawlAbilityDef>;
  debuffs?: Record<string, BrawlDebuffDef>;
  allowItems?: boolean;
  availableItems?: readonly string[];
  items?: readonly BrawlItemDef[];
  outcomes?: Record<string, BrawlOutcome>;
  text?: Record<string, string>;
  /** Частота idle-анимации (passive), кадров в секунду. По умолчанию 1.5. */
  idleFps?: number;
  /** Частота анимации удара, кадров в секунду. По умолчанию 1.5. */
  actionFps?: number;
  /** Частота block/hurt-анимаций, кадров в секунду. По умолчанию равна actionFps. */
  reactionFps?: number;
  /** Пауза после атаки/блока перед следующим ходом, мс. */
  actionDelayMs?: number;
  /** Пауза на анимацию броска монет до атаки, мс. */
  rollDelayMs?: number;
  /** Доля анимации удара, на которой стартует реакция цели (0.7 = 70%). */
  impactRatio?: number;
  /** Частота death-анимации, кадров в секунду. По умолчанию 8. */
  animationFps?: number;
  finishDelayMs?: number;
  background?: string;
  winScene: string;
  loseScene: string;
};

export type BrawlInventory = Record<string, number>;

export type BrawlParticipant = {
  id: string;
  characterId: string;
  name: string;
  side: BrawlSide;
  hp: number;
  maxHp: number;
  sprite?: string;
  abilities: readonly string[];
  statuses: BrawlStatuses;
  visual: BrawlVisual;
};

export type BrawlCheck = {
  label: string;
  coins: number;
  heads: number;
  need: number;
  faces: readonly string[];
  success: boolean;
  chance: number;
};

export type BrawlFinish = {
  result: 'win' | 'lose';
  scene?: string;
};

/** Результат атаки, который применяется после проигрывания анимации. */
export type BrawlPendingAction = {
  actorId: string;
  targetId: string;
  abilityId: string;
  damage: number;
  hit: boolean;
  targetHp: number;
  targetStatuses: BrawlStatuses;
  targetVisual: BrawlVisual;
  actorStatuses: BrawlStatuses;
  afterLog: string[];
};

export type BrawlState = {
  config: BrawlConfig;
  round: number;
  participants: readonly BrawlParticipant[];
  order: readonly string[];
  turnIndex: number;
  turnStarted: boolean;
  itemUsed: boolean;
  items: BrawlInventory;
  /** Оставшиеся заряды предметов на этот бой. */
  itemCharges?: BrawlInventory;
  log: string[];
  actionSeq: number;
  lastCheck?: BrawlCheck;
  lastActorId?: string;
  lastTargetId?: string;
  /** roll — монеты, attack — удар, action — реакция цели. */
  pause?: 'roll' | 'attack' | 'action';
  /** Атака, чей результат ещё не применён (применяется после анимации). */
  pending?: BrawlPendingAction;
  finish?: BrawlFinish;
  done?: 'win' | 'lose' | 'scene';
  exitScene?: string;
};
