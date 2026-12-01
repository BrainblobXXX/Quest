import type { MechanicPlugin, PluginContext, PluginEvent } from './plugin';

export type ConformanceIssue = { code: string; message: string };

export type ConformanceReport = {
  pluginId: string;
  ok: boolean;
  issues: ConformanceIssue[];
  states: unknown[];
};

function ctx(overrides: Partial<PluginContext> = {}): PluginContext {
  let seed = 123456789;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  return {
    rng,
    now: () => 1,
    counters: { hp: 10, skill: 3, money: 100, fatigue: 0 },
    initialCounters: { hp: 10, skill: 3 },
    items: { worm: { count: 2 }, net: { count: 1 } },
    flags: {},
    encounters: {},
    getAssetUrl: (path) => path,
    ...overrides,
  };
}

function serializable(value: unknown): boolean {
  try {
    JSON.stringify(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Минимальный контрактный прогон плагина.
 * Не заменяет тесты правил, но ловит нарушение Plugin API:
 * отсутствие manifest, несериализуемое состояние, битые effects.
 */
export function runPluginConformance(
  plugin: MechanicPlugin<any, any>,
  config: unknown,
  events: readonly PluginEvent[] = [],
): ConformanceReport {
  const issues: ConformanceIssue[] = [];
  const states: unknown[] = [];
  const manifest = plugin.manifest;
  if (!manifest?.id) issues.push({ code: 'E_MANIFEST_ID', message: 'manifest.id is required' });
  if (!manifest?.version) issues.push({ code: 'E_MANIFEST_VERSION', message: 'manifest.version is required' });
  if (!manifest?.apiVersion) issues.push({ code: 'E_MANIFEST_API', message: 'manifest.apiVersion is required' });

  try {
    const validation = plugin.validate?.(config) ?? [];
    for (const message of validation) issues.push({ code: 'E_CONFIG', message });
  } catch (error) {
    issues.push({ code: 'E_VALIDATE', message: String(error) });
  }

  let state: unknown = {};
  try {
    state = plugin.createState ? plugin.createState(config, ctx()) : {};
    states.push(state);
    if (!serializable(state)) issues.push({ code: 'E_STATE_SERIALIZABLE', message: 'state is not JSON serializable' });
  } catch (error) {
    issues.push({ code: 'E_CREATE_STATE', message: String(error) });
  }

  for (const event of events) {
    try {
      const result = plugin.reduce(state, event, ctx());
      if (!result || !Array.isArray(result.effects)) {
        issues.push({ code: 'E_RESULT', message: `reduce(${event.type}) returned no effects array` });
        continue;
      }
      if (!['active', 'completed', 'cancelled'].includes(result.status)) {
        issues.push({ code: 'E_STATUS', message: `reduce(${event.type}) returned invalid status` });
      }
      if (!serializable(result.state)) {
        issues.push({ code: 'E_STATE_SERIALIZABLE', message: `reduce(${event.type}) state is not serializable` });
      }
      state = result.state;
      states.push(state);
      if (plugin.view) {
        const view = plugin.view(state);
        if (!view || !Array.isArray(view.body)) {
          issues.push({ code: 'E_VIEW', message: `view(${event.type}) returned invalid ViewModel` });
        }
      }
    } catch (error) {
      issues.push({ code: 'E_REDUCE', message: `${event.type}: ${String(error)}` });
    }
  }

  return { pluginId: manifest?.id ?? 'unknown', ok: issues.length === 0, issues, states };
}
