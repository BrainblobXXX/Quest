import { validateStoryPackage } from '@/lib/core/package';
import { genericPlugins } from '@/lib/mechanics';
import type { PreparedGame } from './adapter';

/**
 * Проверяет именно подготовленную книгой игру, включая synthetic-story
 * standalone-режимов и эффективные конфиги activity (game.yaml + scene config).
 */
export function validatePreparedGame(prepared: PreparedGame): string[] {
  const plugins = [...genericPlugins, ...(prepared.game.runtimePlugins ?? [])];
  const unique = new Map(plugins.map((plugin) => [plugin.manifest.id, plugin]));
  return validateStoryPackage(prepared.game.story, [...unique.values()]);
}
