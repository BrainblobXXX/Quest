import type { ReactNode } from 'react';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookOptionDef } from './types';
import type { CoreInstruction } from '@/lib/coreInstructions';

/** Подготовленная к запуску игра (режим + флаги сохранения/run-параметров). */
export type PreparedGame = {
  game: LoadedCoreGame;
  saveProgress: boolean;
  /** Очистить старый сейв synthetic-story перед запуском режима. */
  clearSave?: boolean;
  runOptions?: Record<string, string>;
};

/** Контекст кастомного меню книги (заменяет стандартное меню оболочки). */
export type BookMenuContext = {
  core: LoadedCoreGame;
  hasSave: boolean;
  assetVersion: string;
  onContinue: () => void;
  onStartNew: () => void;
  onAuthors: () => void;
};

/**
 * Адаптер книги: вся книго-специфичная логика (опции, подготовка режима, сеть)
 * живёт здесь, а не в BookShell.
 */
export type BookAdapter = {
  /** Подготовить LoadedCoreGame для запуска режима (selection — выбранный персонаж). */
  prepareGame(core: LoadedCoreGame, modeId: string, resume: boolean, selection?: string, selectionFlags?: Record<string, string>): PreparedGame;
  /** По выбранному персонажу вернуть сцену и флаги запуска (на момент подтверждения). */
  resolveSelection?: (modeId: string, value: string) => { scene: string; flags: Record<string, string> } | undefined;
  /** Текущее значение опции (string для select, boolean для toggle). */
  optionValue(option: BookOptionDef): string | boolean;
  /** Текст пункта меню для конкретного значения опции (с маркером выбора). */
  optionChoiceLabel(option: BookOptionDef, value: string | boolean): string;
  /** Установить значение опции (записать в хранилище). */
  setOptionValue(option: BookOptionDef, value: string | boolean): void;
  /** Подписка на внешние изменения опций (события/хранилище). */
  subscribeOptions(onChange: () => void): () => void;
  /** Сетевой экран (если network.present). */
  networkScreen?: (core: LoadedCoreGame, onExit: () => void) => ReactNode;
  /** Трек или плейлист меню (undefined — без музыки). */
  menuMusic?: (core: LoadedCoreGame) => string | readonly string[] | undefined;
  /** Прогрев ассетов книги при монтировании. */
  preload?: (core: LoadedCoreGame) => void;
  /** Кастомное главное меню книги (заменяет стандартное меню BookShell). */
  customMenu?: (context: BookMenuContext) => ReactNode;
  /** Книжные правила; generic-UI не знает конкретных книг. */
  instruction?: (core: LoadedCoreGame) => CoreInstruction;
};
