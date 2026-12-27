import checkSchema from '../../engine_docs/schemas/plugins/check.schema.json';
import fishingSchema from '../../engine_docs/schemas/plugins/fishing.schema.json';
import duelSchema from '../../engine_docs/schemas/plugins/duel.schema.json';
import duelCompetitionSchema from '../../engine_docs/schemas/plugins/duel-competition.schema.json';
import duelArenaSchema from '../../engine_docs/schemas/plugins/duel-arena.schema.json';
import duelTeamSchema from '../../engine_docs/schemas/plugins/duel-team.schema.json';
import tacticalSchema from '../../engine_docs/schemas/plugins/tactical.schema.json';
import taphophobiaSchema from '../../engine_docs/schemas/plugins/taphophobia.schema.json';
import arcadeMiniBattleSchema from '../../engine_docs/schemas/plugins/arcade-mini-battle.schema.json';
import rybalkaSchema from '../../engine_docs/schemas/plugins/rybalka-fishing.schema.json';
import zombieCombatSchema from '../../engine_docs/schemas/plugins/zombie-combat.schema.json';
import zombieAttritionSchema from '../../engine_docs/schemas/plugins/zombie-attrition.schema.json';
import { builtinPlugins } from './plugins';
import { validateSchema } from './schema';

const schemas: Record<string, Record<string, unknown>> = {
  check: checkSchema,
  fishing: fishingSchema,
  duel: duelSchema,
  'duel-arena': duelArenaSchema,
  'duel-team': duelTeamSchema,
  tactical: tacticalSchema,
  taphophobia: taphophobiaSchema,
  'duel-competition': duelCompetitionSchema,
  'arcade-mini-battle': arcadeMiniBattleSchema,
  'rybalka-fishing': rybalkaSchema,
  'zombie-combat': zombieCombatSchema,
  'zombie-attrition': zombieAttritionSchema,
};

// Плагин может принести свою JSON Schema сам (configSchema) — тогда
// центральный реестр схем править не нужно.
for (const plugin of builtinPlugins) {
  if (plugin.configSchema) schemas[plugin.manifest.id] = plugin.configSchema;
}

export function validatePluginConfig(pluginId: string, config: unknown): string[] {
  const schema = schemas[pluginId];
  if (!schema) return [];
  return validateSchema(config, schema).map((issue) => `${issue.path}: ${issue.message}`);
}
