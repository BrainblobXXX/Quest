import { checkPlugin } from './check';
import { fishingPlugin } from './fishing';
import { duelPlugin } from './duel';
import { duelArenaPlugin } from './duel-arena/plugin';
import { duelTeamPlugin } from './duel-team/plugin';
import { rybalkaFishingPlugin } from './rybalkaFishing';
import { zombieCombatPlugin } from './zombieCombat';
import { zombieAttritionPlugin } from './zombieAttrition';
import { tacticalPlugin } from './tactical';

export * from './check';
export * from './fishing';
export * from './duel';
export * from './duel-arena/plugin';
export * from './duel-team/plugin';
export * from './rybalkaFishing';
export * from './zombieCombat';
export * from './zombieAttrition';
export * from './tactical';

export const builtinPlugins = [checkPlugin, fishingPlugin, duelPlugin, duelArenaPlugin, duelTeamPlugin, rybalkaFishingPlugin, zombieCombatPlugin, zombieAttritionPlugin, tacticalPlugin];

import { createPluginRegistry } from '../plugin-registry';
import type { PluginRegistry } from '../plugin-registry';

/** Единственная точка сборки встроенных механик для UI, Studio и тестов. */
export function createBuiltinRegistry(): PluginRegistry {
  return createPluginRegistry(builtinPlugins);
}
