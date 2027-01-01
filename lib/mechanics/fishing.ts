import type { MechanicPlugin, PluginResult } from '../core/plugin';
import fishingSchema from '../../engine_docs/schemas/plugins/fishing.schema.json';
import type { CoreViewModel } from '../core/view';

export type FishingConfig = {
  attempts?: number;
  chance?: number;
  item?: string;
  success?: string;
  failure?: string;
};

export type FishingState = {
  config: FishingConfig;
  casts: number;
  caught: number;
};

export const fishingPlugin: MechanicPlugin<FishingState, FishingConfig> = {
  configSchema: fishingSchema,
  manifest: {
    id: 'fishing',
    version: '1.0.0',
    apiVersion: '0.1',
    kind: 'mechanic',
    ui: { startLabel: 'НАЧАТЬ РЫБАЛКУ', foundLabel: 'ПОЙМАЛ' },
    capabilities: ['assets'],
  },

  validate(config) {
    const errors: string[] = [];
    if (config.attempts !== undefined && config.attempts < 1) errors.push('attempts must be >= 1');
    if (config.chance !== undefined && (config.chance < 0 || config.chance > 1)) {
      errors.push('chance must be between 0 and 1');
    }
    return errors;
  },

  createState(config) {
    return { config, casts: 0, caught: 0 };
  },

  view(state): CoreViewModel {
    const attempts = state.config.attempts ?? 3;
    return {
      title: 'РЫБАЛКА',
      body: [
        { type: 'meter', label: 'Забросы', value: state.casts, max: attempts },
        { type: 'text', text: `Улов: ${state.caught}`, tone: state.caught > 0 ? 'success' : 'normal' },
        {
          type: 'button',
          label: state.casts >= attempts ? 'ЗАВЕРШИТЬ' : 'ЗАБРОСИТЬ',
          action: state.casts >= attempts ? 'finish' : 'cast',
          disabled: state.casts >= attempts,
        },
      ],
    };
  },

  reduce(state, event, ctx): PluginResult<FishingState> {
    if (event.type !== 'cast') return { state, effects: [], status: 'active' };
    const attempts = state.config.attempts ?? 3;
    if (state.casts >= attempts) {
      return { state, effects: [], status: 'completed', outcome: { caught: state.caught } };
    }
    const caught = ctx.rng() < (state.config.chance ?? 0.5);
    const item = state.config.item ?? 'fish';
    const next: FishingState = {
      ...state,
      casts: state.casts + 1,
      caught: state.caught + (caught ? 1 : 0),
    };
    const effects = [
      { type: 'log' as const, text: caught ? `ПОЙМАНО: ${item}.` : 'ПУСТО: рыба ушла.' },
      ...(caught ? [{ type: 'add_item' as const, id: item, count: 1 }] : []),
    ];
    const finished = next.casts >= attempts;
    if (!finished) return { state: next, effects, status: 'active' };

    const target = next.caught > 0 ? state.config.success : state.config.failure;
    return {
      state: next,
      effects: target ? [...effects, { type: 'goto', scene: target }] : effects,
      status: 'completed',
      outcome: { caught: next.caught },
    };
  },
};
