import type { BookAdapter } from './adapter';

/** Ленивая загрузка адаптера книги: клиентский бандл не тянет все книги сразу. */
export async function loadBookAdapter(id: string): Promise<BookAdapter | undefined> {
  switch (id) {
    case 'duel-fight':
      return (await import('./duel')).duelBookAdapter;
    case 'rybalka':
      return (await import('./rybalka')).rybalkaBookAdapter;
    case 'zombie-blood':
      return (await import('./zombie')).zombieBookAdapter;
    case 'steel-rat':
      return (await import('./steelRat')).steelRatBookAdapter;
    case 'taphophobia':
      return (await import('./taphophobia')).taphophobiaBookAdapter;
    default:
      return undefined;
  }
}
