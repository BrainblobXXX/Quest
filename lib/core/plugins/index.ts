import { checkPlugin } from './check';
import { fishingPlugin } from './fishing';
import { duelPlugin } from './duel';
import { duelArenaPlugin } from './duel-arena/plugin';
import { duelTeamPlugin } from './duel-team/plugin';
import { duelCompetitionPlugin } from './duel-competition/plugin';
import { arcadeMiniBattlePlugin } from './arcade-mini-battle/plugin';
import { rybalkaFishingPlugin } from './rybalkaFishing';
import { zombieCombatPlugin } from './zombieCombat';
import { zombieAttritionPlugin } from './zombieAttrition';
import { tacticalPlugin } from './tactical';
import { taphophobiaPlugin } from './taphophobia';
import { brawlPlugin } from './brawl';
import { steelRatArenaPlugin } from './steel-rat-arena/plugin';
import { tirPlugin } from './tir/plugin';

export * from './check';
export * from './fishing';
export * from './duel';
export * from './duel-arena/plugin';
export * from './duel-team/plugin';
export * from './duel-competition';
export * from './arcade-mini-battle';
export * from './rybalkaFishing';
export * from './zombieCombat';
export * from './zombieAttrition';
export * from './tactical';
export * from './taphophobia';
export * from './brawl';
export * from './steel-rat-arena';
export * from './tir';

export const builtinPlugins = [checkPlugin, fishingPlugin, duelPlugin, duelArenaPlugin, duelTeamPlugin, duelCompetitionPlugin, arcadeMiniBattlePlugin, rybalkaFishingPlugin, zombieCombatPlugin, zombieAttritionPlugin, tacticalPlugin, taphophobiaPlugin, brawlPlugin, steelRatArenaPlugin, tirPlugin];

import { createPluginRegistry } from '../plugin-registry';
import type { PluginRegistry } from '../plugin-registry';

/** Единственная точка сборки встроенных механик для UI, Studio и тестов. */
export function createBuiltinRegistry(): PluginRegistry {
  return createPluginRegistry(builtinPlugins);
}
