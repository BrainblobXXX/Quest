import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter, PreparedGame } from './adapter';

/** Адаптер для «голых» книг без режимов/опций/сети (только сюжетная история). */
export const simpleBookAdapter: BookAdapter = {
  prepareGame(core: LoadedCoreGame): PreparedGame {
    return { game: core, saveProgress: true };
  },
  optionValue(): string | boolean {
    return false;
  },
  optionChoiceLabel(): string {
    return '';
  },
  setOptionValue(): void {},
  subscribeOptions(): () => void {
    return () => {};
  },
};
