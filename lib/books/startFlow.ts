import type { PreparedGame } from './adapter';

/** Нужно ли применить clearSave для подготовленной игры после успешной валидации. */
export function shouldClearPreparedSave(
  prepared: PreparedGame | null,
  errors: readonly string[],
  saveClearedKey: number | null,
  startKey: number | null,
): boolean {
  if (!prepared?.clearSave || errors.length > 0 || startKey === null) return false;
  return saveClearedKey !== startKey;
}

/** Можно ли монтировать CoreGameScreen: сейв уже очищен, если это требовалось. */
export function isPreparedGameReady(
  prepared: PreparedGame,
  saveClearedKey: number | null,
  startKey: number,
): boolean {
  return !prepared.clearSave || saveClearedKey === startKey;
}
