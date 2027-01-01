import { parse as parseYaml } from 'yaml';
import { CoreStoryError } from './story';
import { validatePackageSchema } from './schema';
import { validatePluginConfig } from './plugin-schemas';
import type { RegisteredPlugin } from './plugin-registry';
import { validateStory as validateCoreStory } from './story';
import type { CoreEffect, CoreItemDef, CoreMap, CoreScene, CoreStory, CoreSoundtrack, CoreTransitionCost } from './types';

export type CoreManifest = {
  format: 'game/1';
  id: string;
  title: string;
  entry: string;
  author?: string;
  /** Краткая аннотация для библиотеки. */
  annotation?: string;
  presentation?: string;
  theme?: string;
  revision?: string;
  /** Открывать внутриигровое меню при старте (если нет сейва). */
  menuOnStart?: boolean;
  /** Книго-специфичные фичи отображения (duelStory/fishing/…) — вместо id-веток в общем коде. */
  features?: Record<string, boolean>;
  plugins?: Record<string, Record<string, unknown>>;
  soundtrack?: CoreSoundtrack;
  initial?: CoreStory['initial'];
  /** Коды-смещения из codes.yaml / game.yaml. */
  codes?: CoreStory['codes'];
};

export type CoreStoryFile = {
  format?: 'story/1';
  hiddenCounters?: string[];
  transitionCost?: CoreTransitionCost;
  transitionCosts?: CoreTransitionCost[];
  assets?: Record<string, string>;
  encounters?: Record<string, import('./types').CoreEncounterDef>;
  stats?: Record<string, import('./types').CoreStatDef>;
  effects?: CoreStory['effects'];
  map?: CoreMap;
  items?: Record<string, CoreItemDef>;
  bleeding?: import('./types').CoreBleeding;
  codes?: CoreStory['codes'];
  globalTransitions?: CoreStory['globalTransitions'];
  scenes: Record<string, CoreScene>;
};

export type CorePackage = {
  manifest: CoreManifest;
  story: CoreStory;
};

export type CorePackageResult =
  | { ok: true; package: CorePackage; errors: [] }
  | { ok: false; package?: CorePackage; errors: string[] };

function asObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new CoreStoryError('E_PACKAGE_OBJECT', `${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function readManifest(raw: unknown): CoreManifest {
  const value = asObject(raw, 'game.yaml');
  if (value.format !== 'game/1') throw new CoreStoryError('E_PACKAGE_FORMAT', 'game.yaml: format must be game/1');
  for (const key of ['id', 'title', 'entry'] as const) {
    if (typeof value[key] !== 'string' || !value[key]) {
      throw new CoreStoryError('E_PACKAGE_FIELD', `game.yaml: ${key} is required`);
    }
  }
  return {
    format: 'game/1',
    id: value.id as string,
    title: value.title as string,
    entry: value.entry as string,
    ...(typeof value.author === 'string' ? { author: value.author } : {}),
    ...(typeof value.presentation === 'string' ? { presentation: value.presentation } : {}),
    ...(typeof value.theme === 'string' && value.theme.trim() ? { theme: value.theme.trim() } : {}),
    ...(typeof value.revision === 'string' ? { revision: value.revision } : {}),
    ...(value.menuOnStart === true ? { menuOnStart: true } : {}),
    ...((() => {
      const features = value.features;
      if (features && typeof features === 'object' && !Array.isArray(features)) {
        const out: Record<string, boolean> = {};
        for (const [k, v] of Object.entries(features as Record<string, unknown>)) {
          if (typeof v === 'boolean') out[k] = v;
        }
        return Object.keys(out).length ? { features: out } : {};
      }
      return {};
    })()),
    ...(value.plugins && typeof value.plugins === 'object' && !Array.isArray(value.plugins)
      ? { plugins: value.plugins as Record<string, Record<string, unknown>> }
      : {}),
    ...((() => {
      // Старые клиенты знают только поле plugins, поэтому саундтрек можно
      // положить туда как plugins.soundtrack — так пакет остаётся совместимым.
      const plugins = value.plugins && typeof value.plugins === 'object' && !Array.isArray(value.plugins)
        ? value.plugins as Record<string, unknown>
        : undefined;
      const source = value.soundtrack ?? plugins?.soundtrack;
      return source && typeof source === 'object' && !Array.isArray(source)
        ? { soundtrack: source as CoreSoundtrack }
        : {};
    })()),
    ...(value.initial && typeof value.initial === 'object' && !Array.isArray(value.initial)
      ? { initial: value.initial as CoreStory['initial'] }
      : {}),
    ...(value.codes && typeof value.codes === 'object' && !Array.isArray(value.codes)
      ? { codes: value.codes as CoreStory['codes'] }
      : {}),
  };
}

function readStory(raw: unknown): CoreStoryFile {
  const value = asObject(raw, 'story.yaml');
  const scenes = asObject(value.scenes, 'story.yaml: scenes');
  return {
    ...(value.format === 'story/1' ? { format: 'story/1' as const } : {}),
    ...(Array.isArray(value.hiddenCounters)
      ? { hiddenCounters: value.hiddenCounters.filter((id): id is string => typeof id === 'string') }
      : {}),
    ...(value.transitionCost && typeof value.transitionCost === 'object' && !Array.isArray(value.transitionCost)
      ? { transitionCost: value.transitionCost as CoreTransitionCost }
      : {}),
    ...(Array.isArray(value.transitionCosts)
      ? { transitionCosts: value.transitionCosts as CoreTransitionCost[] }
      : {}),
    ...(value.encounters && typeof value.encounters === 'object' && !Array.isArray(value.encounters)
      ? { encounters: value.encounters as Record<string, import('./types').CoreEncounterDef> }
      : {}),
    ...(value.assets && typeof value.assets === 'object' && !Array.isArray(value.assets)
      ? { assets: value.assets as Record<string, string> }
      : {}),
    ...(value.stats && typeof value.stats === 'object' && !Array.isArray(value.stats)
      ? { stats: value.stats as Record<string, import('./types').CoreStatDef> }
      : {}),
    ...(value.effects && typeof value.effects === 'object' && !Array.isArray(value.effects)
      ? { effects: value.effects as CoreStory['effects'] }
      : {}),
    ...(value.map && typeof value.map === 'object' && !Array.isArray(value.map)
      ? { map: value.map as CoreMap }
      : {}),
    ...(value.items && typeof value.items === 'object' && !Array.isArray(value.items)
      ? { items: value.items as Record<string, CoreItemDef> }
      : {}),
    ...(value.bleeding && typeof value.bleeding === 'object' && !Array.isArray(value.bleeding)
      ? { bleeding: value.bleeding as import('./types').CoreBleeding }
      : {}),
    ...(value.codes && typeof value.codes === 'object' && !Array.isArray(value.codes)
      ? { codes: value.codes as CoreStory['codes'] }
      : {}),
    ...(Array.isArray(value.globalTransitions)
      ? { globalTransitions: value.globalTransitions as CoreStory['globalTransitions'] }
      : {}),
    scenes: scenes as Record<string, CoreScene>,
  };
}

/** Валидация конфигов activity на уровне пакета (схемы + plugin.validate). */
function validateStoryActivityConfigs(story: CoreStory, pluginCatalog: readonly RegisteredPlugin[]): string[] {
  const errors: string[] = [];
  const plugins = new Map<string, { validate?: (config: unknown) => string[]; configSchema?: Record<string, unknown> }>();
  for (const plugin of pluginCatalog) {
    plugins.set(plugin.manifest.id, plugin as unknown as { validate?: (config: unknown) => string[] });
  }
  for (const scene of Object.values(story.scenes)) {
    const refs = [
      ...(scene.activity ? [scene.activity] : []),
      ...(scene.activity?.preActions ?? []),
    ];
    for (const ref of refs) {
      const config = {
        ...(story.plugins?.[ref.type] ?? {}),
        ...(ref.config ?? {}),
      };
      const plugin = plugins.get(ref.type);
      if (plugin?.validate) {
        try {
          for (const message of plugin.validate(config)) {
            errors.push(`E_PLUGIN_CONFIG:${scene.id}:${ref.type}:${message}`);
          }
        } catch (error) {
          errors.push(`E_PLUGIN_CONFIG:${scene.id}:${ref.type}:${error instanceof Error ? error.message : String(error)}`);
        }
      }
      for (const message of validatePluginConfig(ref.type, config, plugin?.configSchema)) {
        errors.push(`E_PLUGIN_CONFIG:${scene.id}:${ref.type}:${message}`);
      }
    }
  }
  return errors;
}

/** Собрать CoreStory из game.yaml + story.yaml. */
export function validateStoryPackage(story: CoreStory, pluginCatalog: readonly RegisteredPlugin[] = []): string[] {
  const errors = validateCoreStory(story, new Set(pluginCatalog.map((plugin) => plugin.manifest.id)));
  if (errors.length === 0) errors.push(...validateStoryActivityConfigs(story, pluginCatalog));
  return errors;
}

export function assemblePackage(rawManifest: unknown, rawStory: unknown, pluginCatalog: readonly RegisteredPlugin[] = []): CorePackageResult {
  try {
    const manifest = readManifest(rawManifest);
    const storyFile = readStory(rawStory);
    const story: CoreStory = {
      format: 'story/1',
      id: manifest.id,
      title: manifest.title,
      start: manifest.entry,
      ...(manifest.author ? { author: manifest.author } : {}),
      ...(manifest.presentation ? { presentation: manifest.presentation } : {}),
      ...(manifest.theme ? { theme: manifest.theme } : {}),
      ...(manifest.revision ? { revision: manifest.revision } : {}),
      ...(manifest.plugins ? { plugins: manifest.plugins } : {}),
      ...(manifest.soundtrack ? { soundtrack: manifest.soundtrack } : {}),
      ...(manifest.initial ? { initial: manifest.initial } : {}),
      ...(storyFile.hiddenCounters ? { hiddenCounters: storyFile.hiddenCounters } : {}),
      ...(storyFile.transitionCost ? { transitionCost: storyFile.transitionCost } : {}),
      ...(storyFile.transitionCosts ? { transitionCosts: storyFile.transitionCosts } : {}),
      ...(storyFile.assets ? { assets: storyFile.assets } : {}),
      ...(storyFile.encounters ? { encounters: storyFile.encounters } : {}),
      ...(storyFile.stats ? { stats: storyFile.stats } : {}),
      ...(storyFile.effects ? { effects: storyFile.effects } : {}),
      ...(storyFile.map ? { map: storyFile.map } : {}),
      ...(storyFile.items ? { items: storyFile.items } : {}),
      ...(storyFile.bleeding ? { bleeding: storyFile.bleeding } : {}),
      ...(storyFile.codes ?? manifest.codes ? { codes: storyFile.codes ?? manifest.codes } : {}),
      ...(storyFile.globalTransitions ? { globalTransitions: storyFile.globalTransitions } : {}),
      scenes: storyFile.scenes,
    };
    const errors = validateStoryPackage(story, pluginCatalog);
    return errors.length === 0
      ? { ok: true, package: { manifest, story }, errors: [] }
      : { ok: false, package: { manifest, story }, errors };
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)] };
  }
}

export function parsePackageYaml(gameYaml: string, storyYaml: string, pluginCatalog: readonly RegisteredPlugin[] = []): CorePackageResult {
  try {
    const gameRaw = parseYaml(gameYaml, { maxAliasCount: 100000 });
    const storyRaw = parseYaml(storyYaml, { maxAliasCount: 100000 });
    const schemaErrors = validatePackageSchema(gameRaw, storyRaw);
    if (schemaErrors.length > 0) return { ok: false, errors: schemaErrors };
    return assemblePackage(gameRaw, storyRaw, pluginCatalog);
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)] };
  }
}

/** Нормализованный эффект, который помогает писать пакеты без TypeScript. */
export function normalizeEffect(raw: unknown): CoreEffect {
  const value = asObject(raw, 'effect');
  if (typeof value.type !== 'string') throw new CoreStoryError('E_EFFECT_TYPE', 'effect.type is required');
  return value as CoreEffect;
}
