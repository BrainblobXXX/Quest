import { applyEffects } from './effects';
import { enterScene, CoreStoryError } from './story';
import { stripActivityLog } from './activityLog';
import { validatePluginConfig } from './plugin-schemas';
import type { PluginContext, PluginEvent, MechanicPlugin } from './plugin';
import type { PluginRegistry } from './plugin-registry';
import type { CoreActivityRef, CoreActivityState, CoreEvent, CoreState, CoreStory } from './types';

export function createPluginContext(
  state: CoreState,
  rng: () => number,
  getAssetUrl: (path: string) => string = (path) => path,
): PluginContext {
  return {
    rng,
    now: () => state.time.turn,
    counters: { ...state.world, ...state.player.counters },
    initialCounters: { ...(state.initialCounters ?? {}) },
    items: Object.fromEntries(
      Object.entries(state.player.items).map(([id, item]) => [id, { ...item }]),
    ),
    flags: { ...state.flags },
    encounters: Object.fromEntries(
      Object.entries(state.encounters ?? {}).map(([id, encounter]) => [
        id,
        { ...encounter, history: [...encounter.history] },
      ]),
    ),
    getAssetUrl,
  };
}

export function activityConfig(
  story: CoreStory,
  ref: CoreActivityRef,
): Record<string, unknown> {
  return {
    ...(story.plugins?.[ref.type] ?? {}),
    ...(ref.config ?? {}),
  };
}

function startActivityRefInternal(
  story: CoreStory,
  state: CoreState,
  registry: PluginRegistry,
  rng: () => number,
  ref: CoreActivityRef,
  queue: CoreActivityRef[],
): { state: CoreState; events: CoreEvent[] } {
  const plugin = registry.get(ref.type, ref.version);
  if (!plugin) throw new CoreStoryError('E_PLUGIN_MISSING', ref.type);
  const config = activityConfig(story, ref);
  const validation = [...(plugin.validate?.(config) ?? []), ...validatePluginConfig(plugin.manifest.id, config, plugin.configSchema)];
  if (validation.length > 0) {
    throw new CoreStoryError('E_PLUGIN_CONFIG', validation.join('; '));
  }

  const ctx = createPluginContext(state, rng);
  const pluginState = plugin.createState ? plugin.createState(config, ctx) : {};
  const activity: CoreActivityState = {
    id: ref.id ?? `${state.scene}:${ref.type}`,
    pluginId: ref.type,
    config,
    state: pluginState,
    status: 'active',
    pluginVersion: plugin.manifest.version,
    stateVersion: plugin.manifest.stateVersion ?? 1,
    logStart: state.log.length,
  };
  return {
    state: { ...state, activity, ...(queue.length ? { activityQueue: queue } : { activityQueue: undefined }) },
    events: [{ type: 'activity.started', pluginId: ref.type, activityId: activity.id }],
  };
}

/** Запустить конкретную activity с учётом preActions. */
export function startActivityRef(
  story: CoreStory,
  state: CoreState,
  registry: PluginRegistry,
  rng: () => number,
  ref: CoreActivityRef,
): { state: CoreState; events: CoreEvent[] } {
  // `optional` preAction пропускается, если его плагин недоступен.
  const preActions = (ref.preActions ?? []).filter((pre) => {
    if (!pre.optional) return true;
    return Boolean(registry.get(pre.type));
  });
  if (preActions.length === 0) {
    return startActivityRefInternal(story, state, registry, rng, ref, state.activityQueue ?? []);
  }
  const [first, ...rest] = preActions;
  const main: CoreActivityRef = { ...ref, preActions: undefined };
  const queue = [
    ...rest.map((pre) => ({ id: pre.id, type: pre.type, ...(pre.config ? { config: pre.config } : {}) })),
    main,
  ];
  return startActivityRefInternal(
    story,
    { ...state, activityQueue: queue },
    registry,
    rng,
    { id: first.id, type: first.type, ...(first.config ? { config: first.config } : {}) },
    queue,
  );
}

export function startActivity(
  story: CoreStory,
  state: CoreState,
  registry: PluginRegistry,
  rng: () => number,
): { state: CoreState; events: CoreEvent[] } {
  if (state.activity?.status === 'active') {
    throw new CoreStoryError('E_ACTIVITY_ACTIVE', `activity ${state.activity.id} is already active`);
  }
  const scene = story.scenes[state.scene];
  if (!scene) throw new CoreStoryError('E_SCENE_MISSING', state.scene);
  const ref = scene.activity;
  if (!ref) throw new CoreStoryError('E_ACTIVITY_MISSING', `scene ${state.scene} has no activity`);
  return startActivityRef(story, state, registry, rng, ref);
}

export function sendActivityEvent(
  story: CoreStory,
  state: CoreState,
  registry: PluginRegistry,
  event: PluginEvent,
  rng: () => number,
): { state: CoreState; events: CoreEvent[] } {
  const activity = state.activity;
  if (!activity || activity.status !== 'active') {
    throw new CoreStoryError('E_ACTIVITY_INACTIVE', 'no active activity');
  }
  const plugin: MechanicPlugin | undefined =
    registry.get(activity.pluginId, activity.pluginVersion)
    ?? registry.get(activity.pluginId);
  if (!plugin) throw new CoreStoryError('E_PLUGIN_MISSING', activity.pluginId);

  const ctx = createPluginContext(state, rng);
  const result = plugin.reduce(activity.state, event, ctx);
  if (!result || typeof result !== 'object') {
    throw new CoreStoryError('E_PLUGIN_RESULT', 'plugin reduce returned a non-object result');
  }
  if (result.status !== 'active' && result.status !== 'completed' && result.status !== 'cancelled') {
    throw new CoreStoryError('E_PLUGIN_RESULT', `invalid activity status: ${String(result.status)}`);
  }
  const effects = result.effects ?? [];
  if (!Array.isArray(effects)) {
    throw new CoreStoryError('E_PLUGIN_RESULT', 'plugin effects must be an array');
  }
  const nextState = applyEffects(state, effects, story.items, rng);
  const target = effects
    .filter((effect) => effect.type === 'goto')
    .map((effect) => effect.scene)
    .at(-1);

  // Лог боя/мини-игры живёт в activity и не должен оставаться в story mode.
  const finished = result.status !== 'active' || Boolean(target);
  const cleanState = finished
    ? {
        ...nextState,
        log: activity.logStart !== undefined
          ? nextState.log.slice(0, activity.logStart)
          : stripActivityLog(nextState.log),
      }
    : nextState;
  let next = target
    ? enterScene(story, cleanState, target, rng, { forceTransitionCost: true })
    : cleanState;
  if (result.status === 'active' && !target) {
    next = {
      ...next,
      activity: { ...activity, state: result.state, config: activity.config, stateVersion: activity.stateVersion },
    };
  } else {
    next = { ...next, activity: undefined };
  }

  // Любое завершение/goto очищает очередь, чтобы она не «протекала» в новую сцену.
  const queued = finished && !target ? next.activityQueue : undefined;
  if (finished) next = { ...next, activityQueue: undefined };

  if (queued?.length) {
    const [nextRef, ...rest] = queued;
    const started = startActivityRefInternal(
      story,
      { ...next, activity: undefined, activityQueue: rest },
      registry,
      rng,
      nextRef,
      rest,
    );
    return {
      state: started.state,
      events: [
        { type: 'activity.event', pluginId: activity.pluginId, event: event.type },
        { type: 'activity.finished', pluginId: activity.pluginId, status: result.status === 'active' ? 'completed' : result.status },
        ...started.events,
      ],
    };
  }

  return {
    state: next,
    events: [
      { type: 'activity.event', pluginId: activity.pluginId, event: event.type },
      ...(result.status !== 'active' || target
        ? [{
            type: 'activity.finished' as const,
            pluginId: activity.pluginId,
            status: result.status === 'active' ? 'completed' as const : result.status,
          }]
        : []),
    ],
  };
}
