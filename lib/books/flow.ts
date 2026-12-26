/** Чистые решения сюжетного потока BookShell (вынесены для тестов без DOM). */

export type BookStartSelection = {
  selection?: string;
  selectionFlags?: Record<string, string>;
} | null;

export type StoryRestartPlan =
  | { kind: 'go-to-selection' }
  | { kind: 'restart-same' };

/**
 * Рестарт сюжетной книги с выбором персонажа:
 * если игра была продолжена с сейва (выбор неизвестен), возвращаем на экран выбора;
 * иначе перезапускаем с тем же выбором/флагами.
 */
export function planStoryRestart(hasStorySelect: boolean, start: BookStartSelection): StoryRestartPlan {
  const hasSelection = Boolean(start?.selection) || Object.keys(start?.selectionFlags ?? {}).length > 0;
  return hasStorySelect && !hasSelection ? { kind: 'go-to-selection' } : { kind: 'restart-same' };
}

/** «НАЧАТЬ ЗАНОВО»: выбор персонажа показываем до удаления сейва. */
export function planStoryFreshStart(hasStorySelect: boolean): 'select' | 'fresh' {
  return hasStorySelect ? 'select' : 'fresh';
}

/** Подтверждение выбора героини очищает сейв только для сюжетного режима. */
export function selectionClearsStorySave(modeId: string, storyModeId: string, storyModeKind: string | undefined): boolean {
  return storyModeKind === 'story' && modeId === storyModeId;
}
