export type CombatSequenceStep = {
  /** Идентификатор шага: roll, hit, enemy, death, victory. */
  id: string;
  /** Пауза перед шагом, мс. */
  delayMs?: number;
};

export type CombatSequenceHooks = {
  onStep?: (step: CombatSequenceStep, index: number) => void;
  onDone?: () => void;
  onCancelled?: () => void;
};

/**
 * Чистая последовательность боевых визуальных шагов.
 * Не считает урон и не знает GameState — только вызывает колбэки.
 */
export function runCombatSequence(
  steps: readonly CombatSequenceStep[],
  hooks: CombatSequenceHooks,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve) => {
    let index = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cancel = () => {
      if (timer !== null) clearTimeout(timer);
      hooks.onCancelled?.();
      resolve();
    };
    const next = () => {
      if (signal?.aborted) return cancel();
      if (index >= steps.length) {
        hooks.onDone?.();
        resolve();
        return;
      }
      const step = steps[index];
      timer = setTimeout(() => {
        timer = null;
        if (signal?.aborted) return cancel();
        hooks.onStep?.(step, index);
        index += 1;
        next();
      }, Math.max(0, step.delayMs ?? 0));
    };
    next();
  });
}
