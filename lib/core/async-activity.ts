import { applyEffects } from './effects';
import { validatePluginConfig } from './plugin-schemas';
import { enterScene, CoreStoryError } from './story';
import type { CoreActivityState, CoreEffect, CoreEvent, CoreState, CoreStory } from './types';
import type { Rng } from '../rng';

export type AsyncActivityStep = {
  state: unknown;
  effects: readonly CoreEffect[];
  status: 'active' | 'completed' | 'cancelled';
  outcome?: unknown;
  view?: unknown;
};

export type AsyncActivityInit = {
  source: string;
  manifest: {
    id: string;
    version: string;
    apiVersion: string;
    permissions?: readonly string[];
  };
  config: Record<string, unknown>;
  context: {
    counters: Record<string, number>;
    items: Record<string, { count: number }>;
  };
  initialState?: unknown;
};

export interface AsyncActivityDriver {
  init(params: AsyncActivityInit): Promise<{ state: unknown; view?: unknown }>;
  event(type: string, payload?: unknown): Promise<AsyncActivityStep>;
  dispose(): void;
}

export type AsyncActivityResult = {
  state: CoreState;
  events: CoreEvent[];
  view?: unknown;
};

function contextOf(state: CoreState) {
  return {
    counters: { ...state.world, ...state.player.counters },
    items: Object.fromEntries(
      Object.entries(state.player.items).map(([id, item]) => [id, { count: item.count }]),
    ),
  };
}

export class AsyncActivityRuntime {
  constructor(
    private readonly story: CoreStory,
    private readonly driver: AsyncActivityDriver,
  ) {}

  async start(state: CoreState): Promise<AsyncActivityResult> {
    if (state.activity?.status === 'active') {
      throw new CoreStoryError('E_ACTIVITY_ACTIVE', 'activity is already active');
    }
    const scene = this.story.scenes[state.scene];
    const ref = scene?.activity;
    const sandbox = ref?.sandbox;
    if (!ref || !sandbox) throw new CoreStoryError('E_SANDBOX_ACTIVITY', 'scene has no sandbox activity');

    const manifest = sandbox.manifest ?? {
      id: ref.type,
      version: ref.version ?? '0.1.0',
      apiVersion: '0.1',
      permissions: sandbox.permissions ?? [],
    };
    const config = {
      ...(this.story.plugins?.[ref.type] ?? {}),
      ...(ref.config ?? {}),
    };
    const configErrors = validatePluginConfig(ref.type, config);
    if (configErrors.length > 0) throw new CoreStoryError('E_PLUGIN_CONFIG', configErrors.join('; '));
    const ready = await this.driver.init({
      source: sandbox.source,
      manifest,
      config,
      context: contextOf(state),
      ...(state.activity?.state === undefined ? {} : { initialState: state.activity.state }),
    });
    const activity: CoreActivityState = {
      id: ref.id ?? `${state.scene}:${ref.type}`,
      pluginId: ref.type,
      pluginVersion: manifest.version,
      config,
      state: ready.state,
      status: 'active',
      logStart: state.log.length,
      sandbox,
    };
    return {
      state: { ...state, activity },
      events: [{ type: 'activity.started', pluginId: ref.type, activityId: activity.id }],
      view: ready.view,
    };
  }

  async event(state: CoreState, event: { type: string; payload?: unknown }, rng: Rng = Math.random): Promise<AsyncActivityResult> {
    const activity = state.activity;
    if (!activity || activity.status !== 'active') {
      throw new CoreStoryError('E_ACTIVITY_INACTIVE', 'no active sandbox activity');
    }
    const result = await this.driver.event(event.type, event.payload);
    const nextState = applyEffects(state, result.effects, this.story.items, rng);
    const target = result.effects
      .filter((effect) => effect.type === 'goto')
      .map((effect) => effect.scene)
      .at(-1);
    const finished = Boolean(target) || result.status !== 'active';
    const cleanState = finished && activity.logStart !== undefined
      ? { ...nextState, log: nextState.log.slice(0, activity.logStart) }
      : nextState;
    let next = target ? enterScene(this.story, cleanState, target, rng) : cleanState;
    if (result.status === 'active' && !target) {
      next = { ...next, activity: { ...activity, state: result.state } };
    } else {
      next = { ...next, activity: undefined };
    }
    if (target || result.status !== 'active') this.driver.dispose();
    return {
      state: next,
      events: [
        { type: 'activity.event', pluginId: activity.pluginId, event: event.type },
        ...(target || result.status !== 'active'
          ? [{
              type: 'activity.finished' as const,
              pluginId: activity.pluginId,
              status: result.status === 'active' ? 'completed' as const : result.status,
            }]
          : []),
      ],
      view: result.view,
    };
  }

  dispose(): void {
    this.driver.dispose();
  }
}
