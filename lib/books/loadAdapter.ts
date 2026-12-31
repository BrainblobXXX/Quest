import type { BookAdapter } from './adapter';

/** Единственный lazy-реестр адаптеров: id книги → загрузчик. */
export const BOOK_ADAPTER_LOADERS: Readonly<Record<string, () => Promise<BookAdapter>>> = {
  'duel-fight': async () => (await import('./duel')).duelBookAdapter,
  rybalka: async () => (await import('./rybalka')).rybalkaBookAdapter,
  'zombie-blood': async () => (await import('./zombie')).zombieBookAdapter,
  'steel-rat': async () => (await import('./steelRat')).steelRatBookAdapter,
  taphophobia: async () => (await import('./taphophobia')).taphophobiaBookAdapter,
};

/** Ленивая загрузка адаптера книги: клиентский бандл не тянет все книги сразу. */
export async function loadBookAdapter(id: string): Promise<BookAdapter | undefined> {
  const loader = BOOK_ADAPTER_LOADERS[id];
  return loader ? loader() : undefined;
}
