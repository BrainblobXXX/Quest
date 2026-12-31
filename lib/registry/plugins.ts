import { createPluginRegistry, type PluginRegistry, type RegisteredPlugin } from '@/lib/core';
import { genericPlugins, createGenericRegistry } from '@/lib/mechanics';
import { registerPluginSchemas } from '@/lib/core/plugin-schemas';
import { steelRatArenaPlugin } from '@/lib/books/steelRat/arena/plugin';
import { arcadeMiniBattlePlugin, zombieAttritionPlugin, zombieCombatPlugin } from '@/lib/books/zombie/plugins';
import { duelCompetitionPlugin, rybalkaFishingPlugin } from '@/lib/books/rybalka/plugins';
import { taphophobiaPlugin } from '@/lib/books/taphophobia/plugins';

/** Книжные плагины сгруппированы по книге — не глобальный список для всех. */
export const bookPluginsByBook: Readonly<Record<string, readonly RegisteredPlugin[]>> = {
  'steel-rat': [steelRatArenaPlugin],
  'zombie-blood': [arcadeMiniBattlePlugin, zombieCombatPlugin, zombieAttritionPlugin],
  rybalka: [rybalkaFishingPlugin, duelCompetitionPlugin],
  taphophobia: [taphophobiaPlugin],
};

export const bookPlugins: readonly RegisteredPlugin[] = Object.values(bookPluginsByBook).flat();

/** Полный набор для тестов, серверной валидации и composition-root инструментов. */
export const allPlugins: readonly RegisteredPlugin[] = [...genericPlugins, ...bookPlugins];

/** Каталог конкретной книги: общие механики + только её плагины. */
export function pluginsForBook(bookId: string): readonly RegisteredPlugin[] {
  return [...genericPlugins, ...(bookPluginsByBook[bookId] ?? [])];
}

registerPluginSchemas(allPlugins);

export function createAppRegistry(extraPlugins: readonly RegisteredPlugin[] = []): PluginRegistry {
  return createPluginRegistry([...allPlugins, ...extraPlugins]);
}

export { createGenericRegistry, createPluginRegistry };
