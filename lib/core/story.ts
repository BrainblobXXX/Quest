import { applyEffects } from './effects';
import { evaluateCondition } from './conditions';
import type { Rng } from '../rng';
import type {
  CoreActorState,
  CoreChoice,
  CoreScene,
  CoreSceneProp,
  CoreState,
  CoreStory,
} from './types';

export class CoreStoryError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'CoreStoryError';
  }
}

export function sceneOf(story: CoreStory, state: CoreState): CoreScene {
  const scene = story.scenes[state.scene];
  if (!scene) throw new CoreStoryError('E_SCENE_MISSING', `scene ${state.scene}`);
  return scene;
}

export function availableChoices(story: CoreStory, state: CoreState): CoreChoice[] {
  if (state.activity?.status === 'active') return [];
  const scene = sceneOf(story, state);
  return (scene.choices ?? []).filter((choice) => evaluateCondition(state, choice.if));
}

export function createPlayer(story: CoreStory): CoreActorState {
  return {
    id: 'player',
    name: story.initial?.playerName ?? 'ИГРОК',
    counters: { ...(story.initial?.counters ?? {}) },
    items: Object.fromEntries(
      Object.entries(story.initial?.items ?? {}).map(([id, count]) => [id, { count }]),
    ),
    tags: [],
  };
}

export function sceneProps(scene: CoreScene): CoreSceneProp[] {
  if (scene.props?.length) return [...scene.props];
  if (scene.prop) return [{ id: 'prop', image: scene.prop.image, alt: scene.prop.alt }];
  return [];
}

export function markPropOpen(state: CoreState, scene: string, propId: string): CoreState {
  const opened = state.openedProps?.[scene] ?? [];
  if (opened.includes(propId)) return state;
  return {
    ...state,
    openedProps: {
      ...(state.openedProps ?? {}),
      [scene]: [...opened, propId],
    },
  };
}

function openSingleProp(story: CoreStory, state: CoreState, sceneId: string): CoreState {
  const scene = story.scenes[sceneId];
  if (!scene) return state;
  const props = sceneProps(scene);
  return props.length === 1 ? markPropOpen(state, sceneId, props[0].id) : state;
}

export function createState(story: CoreStory): CoreState {
  const scene = story.scenes[story.start];
  if (!scene) throw new CoreStoryError('E_START_MISSING', `start scene ${story.start}`);
  return {
    version: 2,
    storyId: story.id,
    scene: story.start,
    player: createPlayer(story),
    party: [],
    world: { ...(story.initial?.world ?? {}) },
    flags: { ...(story.initial?.flags ?? {}) },
    clues: [...(story.initial?.clues ?? [])],
    quests: {},
    time: {
      day: 1,
      turn: 1,
      ...(story.initial?.time?.day !== undefined ? { day: story.initial.time.day } : {}),
      ...(story.initial?.time?.turn !== undefined ? { turn: story.initial.time.turn } : {}),
      ...(story.initial?.time?.seconds !== undefined ? { seconds: story.initial.time.seconds } : {}),
    },
    visited: [] as string[],
    openedProps: {},
    status: 'active',
    log: [],
    sceneLogStart: 0,
    initialRollDone: false,
    initialCounters: { ...(story.initial?.counters ?? {}) },
    pluginState: {},
    encounters: Object.fromEntries(
      Object.entries(story.encounters ?? {}).map(([id, encounter]) => [
        id,
        {
          id,
          name: encounter.name ?? id,
          count: encounter.count,
          initialCount: encounter.count,
          history: [],
        },
      ]),
    ),
  };
}

/**
 * Кровотечение: каждый новый переход тратит одну комнату. Найденная аптечка
 * расходуется автоматически и снимает кровотечение.
 */
function applyBleeding(story: CoreStory, state: CoreState): CoreState {
  const bleeding = story.bleeding;
  if (!bleeding) return state;
  const remainingBefore = state.player.counters[bleeding.counter] ?? 0;
  if (remainingBefore <= 0) return state;

  const medkitId = bleeding.medkit ?? 'medkit';
  const medkits = state.player.items[medkitId]?.count ?? 0;
  const counters = { ...state.player.counters };
  const items = { ...state.player.items };
  const log = [...state.log];

  if (medkits > 0) {
    if (medkits > 1) items[medkitId] = { ...items[medkitId], count: medkits - 1 };
    else delete items[medkitId];
    counters[bleeding.counter] = 0;
    log.push('АПТЕЧКА: кровотечение остановлено автоматически.');
    return { ...state, player: { ...state.player, counters, items }, log };
  }

  const remaining = Math.max(0, remainingBefore - 1);
  counters[bleeding.counter] = remaining;
  if (remaining > 0) {
    log.push(remaining === 1
      ? 'КРОВОТЕЧЕНИЕ: осталась 1 комната.'
      : `КРОВОТЕЧЕНИЕ: осталось ${remaining} комнаты.`);
    return { ...state, player: { ...state.player, counters }, log };
  }

  log.push('КРОВОТЕЧЕНИЕ: три комнаты истекли.');
  return {
    ...state,
    scene: bleeding.deathScene,
    status: 'lost',
    sceneLogStart: log.length,
    player: { ...state.player, counters },
    log,
  };
}

/** Войти в сцену и применить её onEnter. */
export function enterScene(
  story: CoreStory,
  state: CoreState,
  id: string,
  rng: Rng = Math.random,
  options?: { skipTransitionCost?: boolean; forceTransitionCost?: boolean },
): CoreState {
  const scene = story.scenes[id];
  if (!scene) throw new CoreStoryError('E_SCENE_MISSING', `scene ${id}`);
  const carried = state.scene !== id ? openSingleProp(story, state, state.scene) : state;
  let sceneCarried = carried;
  const transitionCosts = [
    ...(story.transitionCost ? [story.transitionCost] : []),
    ...(story.transitionCosts ?? []),
  ];
  if ((carried.scene !== id || options?.forceTransitionCost) && !options?.skipTransitionCost && transitionCosts.length > 0 && carried.status === 'active') {
    for (const transitionCost of transitionCosts) {
      if (transitionCost.if && !evaluateCondition(sceneCarried, transitionCost.if)) continue;
      const transitionBlocked = Boolean(transitionCost.unlessFlag && sceneCarried.flags[transitionCost.unlessFlag] === true);
      if (!transitionBlocked) {
        const current = sceneCarried.player.counters[transitionCost.counter] ?? 0;
        const max = story.stats?.[transitionCost.counter]?.max;
        const nextValue = current - (transitionCost.amount ?? 1);
        const remaining = Math.max(0, max !== undefined ? Math.min(max, nextValue) : nextValue);
        sceneCarried = {
          ...sceneCarried,
          player: {
            ...sceneCarried.player,
            counters: { ...sceneCarried.player.counters, [transitionCost.counter]: remaining },
          },
        };
      }
      const remaining = sceneCarried.player.counters[transitionCost.counter] ?? 0;
      if (remaining <= 0 && transitionCost.deathScene) {
        return enterScene(
          story,
          { ...sceneCarried, status: 'lost' },
          transitionCost.deathScene,
          rng,
          { skipTransitionCost: true },
        );
      }
    }
  }
  const entered: CoreState = {
    ...sceneCarried,
    scene: id,
    visited: sceneCarried.visited[sceneCarried.visited.length - 1] === id ? sceneCarried.visited : [...sceneCarried.visited, id],
    sceneLogStart: sceneCarried.log.length,
  };
  let next = applyEffects(entered, scene.onEnter, story.items, rng);
  if (carried.scene !== id) next = applyBleeding(story, next);
  const vitalIds = Object.entries(story.stats ?? {})
    .filter(([, stat]) => stat.vital)
    .map(([statId]) => statId);
  if (vitalIds.length === 0) return next;
  const counters = { ...next.player.counters };
  let depleted = false;
  for (const statId of vitalIds) {
    const value = counters[statId] ?? 0;
    if (value <= 0) depleted = true;
    counters[statId] = Math.max(0, value);
  }
  let clamped: CoreState = { ...next, player: { ...next.player, counters } };
  const medkits = clamped.player.items.medkit?.count ?? 0;
  if (depleted && medkits > 0 && vitalIds.includes('stamina') && clamped.status === 'active' && id !== '__death') {
    const target = clamped.initialCounters?.stamina ?? story.stats?.stamina?.initial ?? story.stats?.stamina?.max ?? 20;
    if (target > 0) {
      counters.stamina = Math.max(1, target);
      const items = { ...clamped.player.items };
      if (medkits > 1) items.medkit = { ...items.medkit, count: medkits - 1 };
      else delete items.medkit;
      clamped = {
        ...clamped,
        player: { ...clamped.player, counters, items },
        log: [...clamped.log, 'АПТЕЧКА: Выносливость восстановлена автоматически.'],
      };
      depleted = false;
    }
  }
  if (!depleted || clamped.status !== 'active' || id === '__death') return clamped;
  const death = story.scenes.__death ? enterScene(story, { ...clamped, status: 'lost' }, '__death', rng) : { ...clamped, status: 'lost' as const };
  return death;
}

export function choose(story: CoreStory, state: CoreState, choiceId: string, rng: Rng = Math.random): { state: CoreState; target?: string } {
  if (state.activity?.status === 'active') throw new CoreStoryError('E_ACTIVITY_ACTIVE', 'activity must be resolved first');
  if (state.status !== 'active') throw new CoreStoryError('E_NOT_ACTIVE', 'game is not active');
  const choice = availableChoices(story, state).find((item) => item.id === choiceId);
  if (!choice) throw new CoreStoryError('E_CHOICE_UNAVAILABLE', `choice ${choiceId}`);

  let next = applyEffects(state, choice.effects, story.items);
  if (choice.openProp) next = markPropOpen(next, state.scene, choice.openProp);
  const target = choice.to ?? (next.scene !== state.scene ? next.scene : undefined);
  if (!target) throw new CoreStoryError('E_CHOICE_TARGET', `choice ${choiceId} has no target`);
  next = enterScene(story, next, target, rng);
  return { state: next, target };
}

export function advance(story: CoreStory, state: CoreState, rng: Rng = Math.random): { state: CoreState; target?: string } {
  if (state.activity?.status === 'active') throw new CoreStoryError('E_ACTIVITY_ACTIVE', 'activity must be resolved first');
  if (state.status !== 'active') throw new CoreStoryError('E_NOT_ACTIVE', 'game is not active');
  const scene = sceneOf(story, state);
  if (scene.activity) throw new CoreStoryError('E_ACTIVITY_REQUIRED', 'scene activity must be resolved');
  if (scene.roll) throw new CoreStoryError('E_ROLL_REQUIRED', 'scene roll must be resolved');
  if (scene.nextRoutes?.length) {
    const route = scene.nextRoutes.find((item) => evaluateCondition(state, item.if));
    if (route) {
      const next = enterScene(story, state, route.target, rng);
      return { state: next, target: route.target };
    }
  }
  if (scene.nextRoute) {
    const route = scene.nextRoute;
    const enough = route.counter !== undefined
      && (state.player.counters[route.counter] ?? 0) >= (route.min ?? 0);
    const hasItem = !route.item || (state.player.items[route.item]?.count ?? 0) > 0;
    const target = enough || hasItem ? route.target : route.fallback;
    const next = enterScene(story, state, target, rng);
    return { state: next, target };
  }
  if (scene.next) {
    const next = enterScene(story, state, scene.next, rng);
    return { state: next, target: scene.next };
  }
  if (scene.ending) return { state: { ...state, status: scene.ending === 'lost' ? 'lost' : 'won' } };
  throw new CoreStoryError('E_NO_ADVANCE', `scene ${scene.id} has no advance`);
}

export function validateStory(story: CoreStory): string[] {
  const errors: string[] = [];
  if (story.format !== 'story/1') errors.push('E_FORMAT');
  if (!story.scenes[story.start]) errors.push(`E_START_MISSING:${story.start}`);

  for (const [id, scene] of Object.entries(story.scenes)) {
    if (scene.id !== id) errors.push(`E_SCENE_ID:${id}`);
    const targets = [
      ...(story.transitionCost?.deathScene ? [story.transitionCost.deathScene] : []),
      scene.next,
      ...(scene.nextRoute ? [scene.nextRoute.target, scene.nextRoute.fallback] : []),
      ...(scene.nextRoutes ?? []).map((route) => route.target),
      ...(scene.choices ?? []).map((choice) => choice.to),
      ...(scene.roll?.outcomes ?? []).map((outcome) => outcome.to),
      ...(scene.onEnter ?? []).filter((effect) => effect.type === 'goto').map((effect) => effect.scene),
      ...(scene.choices ?? []).flatMap((choice) =>
        (choice.effects ?? []).filter((effect) => effect.type === 'goto').map((effect) => effect.scene),
      ),
    ].filter((target): target is string => Boolean(target));
    for (const target of targets) {
      if (!story.scenes[target]) errors.push(`E_TARGET_MISSING:${id}->${target}`);
    }
  }
  for (const location of story.map?.locations ?? []) {
    if (location.scene && !story.scenes[location.scene]) {
      errors.push(`E_MAP_TARGET_MISSING:${location.id}->${location.scene}`);
    }
  }
  return errors;
}
