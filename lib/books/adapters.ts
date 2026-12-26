import { duelBookAdapter } from './duel';
import { rybalkaBookAdapter } from './rybalka';
import { zombieBookAdapter } from './zombie';
import { taphophobiaBookAdapter } from './taphophobia';
import { simpleBookAdapter } from './simple';
import type { BookAdapter } from './adapter';

/** Адаптеры по id книги (дополнение к BOOKS). */
export const BOOK_ADAPTERS: Record<string, BookAdapter> = {
  'duel-fight': duelBookAdapter,
  rybalka: rybalkaBookAdapter,
  'zombie-blood': zombieBookAdapter,
  'steel-rat': simpleBookAdapter,
  taphophobia: taphophobiaBookAdapter,
};
