import type { MechanicPlugin } from './plugin';

/** Стирание конкретного типа конфига на границе реестра. */
export type RegisteredPlugin = MechanicPlugin<any, any>;

export type PluginRegistry = {
  /** Без version возвращает последнюю версию. */
  get: (id: string, version?: string) => RegisteredPlugin | undefined;
  list: () => readonly RegisteredPlugin[];
  versions: (id: string) => readonly string[];
};

function parts(version: string): number[] {
  return version.split('.').map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(a: string, b: string): number {
  const left = parts(a);
  const right = parts(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const delta = (right[index] ?? 0) - (left[index] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

export function createPluginRegistry(plugins: readonly RegisteredPlugin[]): PluginRegistry {
  const map = new Map<string, Map<string, RegisteredPlugin>>();
  for (const plugin of plugins) {
    const { id, version } = plugin.manifest;
    if (!map.has(id)) map.set(id, new Map());
    const versions = map.get(id)!;
    if (versions.has(version)) {
      throw new Error(`E_PLUGIN_DUPLICATE: ${id}@${version}`);
    }
    versions.set(version, plugin);
  }

  return {
    get: (id, version) => {
      const versions = map.get(id);
      if (!versions) return undefined;
      if (version) return versions.get(version);
      const latest = [...versions.keys()].sort(compareVersions)[0];
      return latest ? versions.get(latest) : undefined;
    },
    list: () => [...map.values()].flatMap((versions) => [...versions.values()]),
    versions: (id) => [...(map.get(id)?.keys() ?? [])].sort(compareVersions),
  };
}
