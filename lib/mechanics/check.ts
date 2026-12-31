import { rollFormula } from '../rng';
import checkSchema from '../../engine_docs/schemas/plugins/check.schema.json';
import type { MechanicPlugin, PluginEvent, PluginResult } from '../core/plugin';
import type { CoreViewModel } from '../core/view';

export type CheckConfig = {
  formula?: string;
  stat?: string;
  difficulty: number;
  label?: string;
  success?: string;
  failure?: string;
};

export type CheckState = {
  config: CheckConfig;
  done: boolean;
  total?: number;
  faces?: number[];
  success?: boolean;
};

export const checkPlugin: MechanicPlugin<CheckState, CheckConfig> = {
  configSchema: checkSchema,
  manifest: {
    id: 'check',
    version: '1.0.0',
    apiVersion: '0.1',
    kind: 'mechanic',
    capabilities: [],
  },

  validate(config) {
    return Number.isFinite(config.difficulty) ? [] : ['difficulty must be a number'];
  },

  createState(config) {
    return { config, done: false };
  },

  view(state): CoreViewModel {
    if (state.done) {
      return {
        title: state.config.label ?? 'ПРОВЕРКА',
        body: [{ type: 'text', text: state.success ? 'Успех.' : 'Провал.', tone: state.success ? 'success' : 'danger' }],
      };
    }
    return {
      title: state.config.label ?? 'ПРОВЕРКА',
      body: [{ type: 'button', label: 'БРОСИТЬ КУБИКИ', action: 'roll' }],
    };
  },

  reduce(state, event, ctx): PluginResult<CheckState> {
    if (state.done) return { state, effects: [], status: 'completed' };
    if (event.type !== 'roll') return { state, effects: [], status: 'active' };
    return resolveCheck(state.config, ctx.rng, ctx.counters);
  },
};

/** Чистый расчёт проверки; удобно тестировать без PluginContext. */
export function resolveCheck(
  config: CheckConfig,
  rng: () => number,
  counters: Readonly<Record<string, number>> = {},
): PluginResult<CheckState> {
  const roll = rollFormula(config.formula ?? '2d6', rng);
  const modifier = config.stat ? counters[config.stat] ?? 0 : 0;
  const total = roll.total + modifier;
  const success = total >= config.difficulty;
  const text = `${config.label ?? 'ПРОВЕРКА'}: ${roll.text}${modifier ? ` + ${modifier}` : ''} = ${total} — ${success ? 'УСПЕХ' : 'ПРОВАЛ'}`;
  const effects = [
    { type: 'log' as const, text },
    ...(success && config.success ? [{ type: 'goto' as const, scene: config.success }] : []),
    ...(!success && config.failure ? [{ type: 'goto' as const, scene: config.failure }] : []),
  ];
  return {
    state: { config, done: true, total, faces: roll.rolls, success },
    effects,
    status: 'completed',
    outcome: { success, total },
  };
}

export type { PluginEvent };
