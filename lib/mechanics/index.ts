import { checkPlugin } from './check';
import { fishingPlugin } from './fishing';
import { duelPlugin } from './duel';
import { duelArenaPlugin } from './duel-arena/plugin';
import { duelTeamPlugin } from './duel-team/plugin';
import { tacticalPlugin } from './tactical';
import { brawlPlugin } from './brawl';
import { tirPlugin } from './tir/plugin';

export * from './check';
export * from './fishing';
export * from './duel';
export * from './duel-arena/plugin';
export * from './duel-team/plugin';
export * from './tactical';
export * from './brawl';
export * from './tir';

export const genericPlugins = [checkPlugin, fishingPlugin, duelPlugin, duelArenaPlugin, duelTeamPlugin, tacticalPlugin, brawlPlugin, tirPlugin];

import { createPluginRegistry } from '../core/plugin-registry';
import type { PluginRegistry, RegisteredPlugin } from '../core/plugin-registry';
import { registerPluginSchemas } from '../core/plugin-schemas';

/** Точка сборки общих (generic) механик. Книжные подключает composition root / adapter. */
export function createGenericRegistry(extraPlugins: readonly RegisteredPlugin[] = []): PluginRegistry {
  return createPluginRegistry([...genericPlugins, ...extraPlugins]);
}

registerPluginSchemas(genericPlugins);
