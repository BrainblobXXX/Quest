/**
 * Чистые правила восстановления и применения прогресса диалога.
 * Вынесены из компонента, чтобы покрывать регрессии тестами без DOM.
 */

export type DialogueCursorState = {
  lineIndex: number;
  resolvedReplies: Record<number, string>;
};

/** Начальное состояние диалога из сохранённого курсора. */
export function initialDialogueState(
  initialLine?: number,
  initialResolved?: Record<number, string>,
): DialogueCursorState {
  const lineIndex = typeof initialLine === 'number' && Number.isFinite(initialLine)
    ? Math.max(0, Math.floor(initialLine))
    : 0;
  return {
    lineIndex,
    resolvedReplies: initialResolved ? { ...initialResolved } : {},
  };
}

/**
 * Нужно ли применить эффекты реплики с данным индексом.
 *
 * - эффект строки применяется один раз (applied);
 * - если курсор восстановлен из сейва, строки 0..restoredFromLine уже были
 *   показаны до перезагрузки, поэтому их эффекты повторно не применяем.
 */
export function shouldApplyLineEffects(
  lineIndex: number,
  restoredFromLine: number | undefined,
  applied: ReadonlySet<number>,
): boolean {
  if (applied.has(lineIndex)) return false;
  if (restoredFromLine !== undefined && lineIndex <= restoredFromLine) return false;
  return true;
}

/**
 * Сбрасывать ли прогресс при смене объекта `dialogue`.
 * На первом монтировании (previous === null) прогресс из сейва сохраняется.
 */
export function shouldResetDialogueOnChange(
  previousDialogue: unknown,
  nextDialogue: unknown,
): boolean {
  return previousDialogue !== null && previousDialogue !== nextDialogue;
}
