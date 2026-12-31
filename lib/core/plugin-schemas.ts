import { validateSchema } from './schema';

const schemas: Record<string, Record<string, unknown>> = {};

export function registerPluginSchemas(plugins: readonly { manifest: { id: string }; configSchema?: Record<string, unknown> }[]): void {
  for (const plugin of plugins) {
    if (plugin.configSchema) schemas[plugin.manifest.id] = plugin.configSchema;
  }
}

export function validatePluginConfig(pluginId: string, config: unknown, schemaOverride?: Record<string, unknown>): string[] {
  const schema = schemaOverride ?? schemas[pluginId];
  if (!schema) return [];
  return validateSchema(config, schema).map((issue) => `${issue.path}: ${issue.message}`);
}
