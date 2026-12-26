/**
 * Единые тайминги activity-presentation.
 * Ядро не зависит от React/DOM; значения использует UI-слой.
 * Скорость согласована со старым battle mode.
 */
const SPEED = 0.62;

export function coreMs(ms: number): number {
  return Math.max(80, Math.round(ms * SPEED));
}

export const CORE_TIMING = {
  roll: coreMs(1400),
  rollTick: 80,
  resultHold: 700,
  shot: coreMs(480),
  impact: 420,
  effect: 3000,
  effectImpact: 500,
  afterShot: 500,
  enemyHit: coreMs(620),
  // кубики + результат + выстрел + пауза перед ударом врага
  resolve: coreMs(1400) + 700 + coreMs(480) + 420 + 500,
  enemy: coreMs(1400) + 700 + coreMs(480) + 500,
  // атака противника в story-бою на 30% короче
  attack: Math.round((coreMs(1400) + 700 + coreMs(480) + 500) * 0.7),
  /** бросок + выстрел + пауза союзника */
  ally: coreMs(1400) + 700 + coreMs(480) + 420,
  victory: coreMs(1450),
  finish: coreMs(450),
} as const;
