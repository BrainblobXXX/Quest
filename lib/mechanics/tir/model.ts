/** Чистая модель движкового тира: натяжение, попадание, счёт. */

export type TirMode = 'duel' | 'solo' | 'hunt';
export type TirWinner = 'player' | 'opponent' | null;

export type TirTargetAnimation = 'idle' | 'attack' | 'hurt' | 'runaway' | 'die';

export type TirTargetConfig = {
  /** Нормализованный центр мишени: 0..1 по ширине/высоте сцены. */
  x: number;
  y: number;
  /** Визуальный радиус мишени в нормализованных единицах. */
  radius: number;
  /** Радиус центральной зоны попадания. */
  centerRadius: number;
  /** Множитель размера мишени и зоны попадания на мобильном (по умолчанию 1). */
  mobileScale?: number;
  /** Натяжение, при котором стрела попадает в центр. */
  sweetSpot?: number;
  asset?: string;
  /** Жизни цели в hunt-режиме. */
  lives?: number;
  /** Кадры анимаций цели по состояниям. */
  animations?: Partial<Record<TirTargetAnimation, readonly string[]>>;
};

export type TirHuntPhase = 'approach' | 'retreat' | 'attack' | 'dead';

export type TirHuntConfig = {
  /** Время, за которое цель добегает до игрока. */
  approachMs?: number;
  /** Время отступления после попадания. */
  retreatMs?: number;
  leftX?: number;
  rightX?: number;
  startY?: number;
  /** Горизонтальные точки, откуда цель выпрыгивает снизу. */
  spawnX?: readonly number[];
  /** Y-координата, из-за нижнего края перед прыжком. */
  spawnY?: number;
  /** Доля времени подхода, которую занимает выпрыгивание. */
  jumpRatio?: number;
  endX?: number;
  endY?: number;
  startScale?: number;
  endScale?: number;
};

export type TirHuntState = {
  phase: TirHuntPhase;
  lives: number;
  totalLives: number;
  side: 'left' | 'right';
  /** Точка выпрыгивания по X (0..1). */
  spawnX: number;
  /** Номер подхода/появления; растёт после отступления. */
  sequence: number;
};

export type TirBowConfig = {
  idle?: string;
  draw?: readonly string[];
  release?: readonly string[];
  arrow?: string;
  x?: number;
  y?: number;
  scale?: number;
};

export type TirTexts = {
  intro?: string;
  playerHit?: string;
  playerMiss?: string;
  opponentHit?: string;
  opponentMiss?: string;
  /** Ответы на текущий счёт в формате `player:opponent`. */
  score?: Record<string, string | readonly string[]>;
  win?: string;
  lose?: string;
};

export type TirConfig = {
  mode?: TirMode;
  targetScore?: number;
  /** Общее число стрел в solo-режиме. */
  attempts?: number;
  background?: string;
  /** Фон поля второго стрелка в duel-режиме. */
  opponentBackground?: string;
  /** Настройки hunt-режима. */
  hunt?: TirHuntConfig;
  target: TirTargetConfig;
  opponentTarget?: TirTargetConfig;
  opponent?: {
    name?: string;
    hitChance?: number;
  };
  bow?: TirBowConfig;
  holdMs?: number;
  flightMs?: number;
  labels?: Record<string, string>;
  texts?: TirTexts;
  winScene?: string;
  loseScene?: string;
};

export type TirLastShot = {
  round: number;
  /** Фактическая точка прицеливания в момент выстрела (нормализованные координаты). */
  aimX?: number;
  aimY?: number;
  playerCharge: number;
  playerHit: boolean;
  opponentHit: boolean;
};

export type TirPhase = 'aim' | 'flight' | 'finished';

export type TirState = {
  config: TirConfig;
  mode: TirMode;
  phase: TirPhase;
  round: number;
  targetScore: number;
  attemptsLeft?: number;
  playerScore: number;
  opponentScore: number;
  winner: TirWinner;
  hunt?: TirHuntState;
  lastShot?: TirLastShot;
  log: string[];
};

export function clampTirCharge(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function tirSweetSpot(target: TirTargetConfig): number {
  return target.sweetSpot ?? 0.6;
}

export function tirCenterRadius(target: TirTargetConfig): number {
  return Math.max(0, target.centerRadius);
}

/** Попадание: стрела должна лечь в центральную зону, а не в точку. */
export function tirTargetHit(charge: number, target: TirTargetConfig): boolean {
  return Math.abs(clampTirCharge(charge) - tirSweetSpot(target)) <= tirCenterRadius(target) + 1e-9;
}

export function tirPointHit(
  aimX: number,
  aimY: number,
  target: TirTargetConfig,
  targetX = target.x,
  targetY = target.y,
  aspect = 1,
): boolean {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return Math.hypot(aimX - targetX, (aimY - targetY) / safeAspect) <= Math.max(0, target.centerRadius) + 1e-9;
}

/** Точка приземления стрелы по вертикали для визуализации дуги. */
export function tirLandingY(charge: number, target: TirTargetConfig): number {
  return target.y + (clampTirCharge(charge) - tirSweetSpot(target));
}

export function tirScoreKey(playerScore: number, opponentScore: number): string {
  return `${playerScore}:${opponentScore}`;
}

export function tirTextForScore(
  texts: TirTexts | undefined,
  key: string,
  variantIndex = 0,
): string | undefined {
  const value = texts?.score?.[key];
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  return value[Math.abs(variantIndex) % value.length];
}
