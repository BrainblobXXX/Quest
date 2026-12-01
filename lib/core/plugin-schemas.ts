import checkSchema from '../../engine_docs/schemas/plugins/check.schema.json';
import fishingSchema from '../../engine_docs/schemas/plugins/fishing.schema.json';
import duelSchema from '../../engine_docs/schemas/plugins/duel.schema.json';
import rybalkaSchema from '../../engine_docs/schemas/plugins/rybalka-fishing.schema.json';
import zombiePrebattleSchema from '../../engine_docs/schemas/plugins/zombie-prebattle.schema.json';
import zombieCombatSchema from '../../engine_docs/schemas/plugins/zombie-combat.schema.json';
import zombieAttritionSchema from '../../engine_docs/schemas/plugins/zombie-attrition.schema.json';
import { validateSchema } from './schema';

const schemas: Record<string, Record<string, unknown>> = {
  check: checkSchema,
  fishing: fishingSchema,
  duel: duelSchema,
  'rybalka-fishing': rybalkaSchema,
  'zombie-prebattle': zombiePrebattleSchema,
  'zombie-combat': zombieCombatSchema,
  'zombie-attrition': zombieAttritionSchema,
};

export function validatePluginConfig(pluginId: string, config: unknown): string[] {
  const schema = schemas[pluginId];
  if (!schema) return [];
  return validateSchema(config, schema).map((issue) => `${issue.path}: ${issue.message}`);
}
