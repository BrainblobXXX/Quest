import { parseDice, rollDie, type Rng } from './rng';
import { resolveInitialCounters } from './core/story';
import type { CoreStory } from './core/types';

export type StartingRoll = {
  id: string;
  title: string;
  base: number;
  formula: string;
  max?: number;
};

/**
 * Стартовые броски по `stats[id].roll`.
 * База берётся из того же `resolveInitialCounters`, что и реальные счётчики,
 * поэтому сложность/`initial.counters` и бросок не расходятся.
 */
export function startingRolls(story: CoreStory): StartingRoll[] {
  const initial = resolveInitialCounters(story);
  return Object.entries(story.stats ?? {})
    .filter(([, stat]) => Boolean(stat.roll))
    .map(([id, stat]) => ({
      id,
      title: stat.title ?? id,
      base: initial[id] ?? stat.initial ?? 0,
      formula: stat.roll ?? '2d6',
      ...(stat.max !== undefined ? { max: stat.max } : {}),
    }));
}

/** Итог стартового броска: base + кубики, с клампом к max (если он задан). */
export function initialRollTotal(base: number, faces: readonly number[], max?: number, bonus = 0): number {
  const total = base + faces.reduce((sum, face) => sum + face, 0) + bonus;
  return max !== undefined ? Math.min(total, max) : total;
}

/** Бросок стартовых кубиков по формуле (d6, d100 и т. д.); тот же RNG, что у сессии. */
export function rollInitialFaces(formula: string, rng: Rng = Math.random): number[] {
  const parsed = parseDice(formula);
  if (!parsed) return [];
  return Array.from({ length: parsed.count }, () => rollDie(parsed.faces, rng));
}

/** Максимально возможный результат броска формулы (для расчёта потолка). */
export function maxDiceTotal(formula: string | undefined): number {
  const parsed = parseDice(formula);
  if (!parsed) return 0;
  return parsed.count * parsed.faces + parsed.bonus;
}
