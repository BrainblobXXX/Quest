import { applyEffects } from './effects';
import { evaluateCondition } from './conditions';
import type { Rng } from '../rng';
import type {
  CoreActorState,
  CoreChoice,
  CoreCondition,
  CoreEffect,
  CoreScene,
  CoreSceneProp,
  CoreState,
  CoreStory,
  CoreEvent,
} from './types';

function walkConditionRefs(condition: CoreCondition | undefined, visit: (condition: CoreCondition) => void): void {
  if (!condition || typeof condition !== 'object') return;
  visit(condition);
  if ('not' in condition && condition.not) walkConditionRefs(condition.not, visit);
  if ('all' in condition && Array.isArray(condition.all)) for (const nested of condition.all) walkConditionRefs(nested, visit);
  if ('any' in condition && Array.isArray(condition.any)) for (const nested of condition.any) walkConditionRefs(nested, visit);
}

/** Собирает имена счётчиков, упомянутые в конфигах activity (ключи *counter*). */
function collectCounterConfigNames(value: unknown, into: Set<string>): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) collectCounterConfigNames(item, into);
    return;
  }
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (/counter/i.test(key) && typeof nested === 'string' && nested) into.add(nested);
    else collectCounterConfigNames(nested, into);
  }
}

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

/**
 * Единое правило стартовых счётчиков: `stats[id].initial` — значение по
 * умолчанию, а явный `initial.counters[id]` его переопределяет. Оба поля —
 * и `player.counters`, и `state.initialCounters` — считаются отсюда.
 */
export function resolveInitialCounters(story: CoreStory): Record<string, number> {
  const counters: Record<string, number> = {};
  for (const [id, stat] of Object.entries(story.stats ?? {})) {
    if (stat.initial !== undefined) counters[id] = stat.initial;
  }
  return { ...counters, ...(story.initial?.counters ?? {}) };
}

export function createPlayer(story: CoreStory): CoreActorState {
  const counters = resolveInitialCounters(story);
  return {
    id: 'player',
    name: story.initial?.playerName ?? 'ИГРОК',
    counters,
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
    initialCounters: resolveInitialCounters(story),
    pluginState: {},
    knownCodes: [],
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

function sceneCode(scene: CoreScene): number | undefined {
  if (typeof scene.code === 'number' && Number.isFinite(scene.code)) return scene.code;
  if (/^\d+$/.test(scene.id)) return Number(scene.id);
  return undefined;
}

function sceneByCode(story: CoreStory, code: number): string | undefined {
  const direct = story.scenes[String(code)];
  if (direct) return direct.id;
  return Object.values(story.scenes).find((scene) => scene.code === code)?.id;
}

export function isDynamicTarget(target: string): boolean {
  return target.startsWith('@') || /^[+-]\d+$/.test(target);
}

/** Resolve plain scene id, @memory slot or +N/-N paragraph offset. */
export function resolveSceneTarget(story: CoreStory, state: CoreState, target: string): string {
  if (target.startsWith('@')) {
    const slot = target.slice(1);
    const stored = state.memory?.[slot];
    if (!stored) throw new CoreStoryError('E_SCENE_MEMORY_MISSING', `memory slot ${slot}`);
    if (!story.scenes[stored]) throw new CoreStoryError('E_SCENE_MISSING', `stored scene ${stored}`);
    return stored;
  }
  if (/^[+-]\d+$/.test(target)) {
    const current = story.scenes[state.scene];
    const code = current ? sceneCode(current) : undefined;
    if (code === undefined) throw new CoreStoryError('E_TARGET_OFFSET', `scene ${state.scene} has no numeric code`);
    const nextCode = code + Number(target);
    const id = sceneByCode(story, nextCode);
    if (!id) throw new CoreStoryError('E_SCENE_MISSING', `offset ${target} from ${state.scene} -> ${nextCode}`);
    return id;
  }
  return target;
}

export function useCode(
  story: CoreStory,
  state: CoreState,
  codeId: string,
  rng: Rng = Math.random,
): { state: CoreState; target?: string; error?: string } {
  const code = story.codes?.[codeId];
  if (!code || !(state.knownCodes ?? []).includes(codeId)) {
    return { state, error: 'E_CODE_UNKNOWN' };
  }
  const baseScene = code.base ? story.scenes[code.base] : story.scenes[state.scene];
  const baseCode = baseScene ? sceneCode(baseScene) : undefined;
  if (baseCode === undefined) return { state, error: 'E_CODE_UNAVAILABLE' };
  const target = sceneByCode(story, baseCode + code.offset);
  if (!target) return { state, error: 'E_CODE_TARGET_MISSING' };
  return { state: enterScene(story, state, target, rng), target };
}

/** Проверяет story.globalTransitions после изменения состояния. */
export function applyGlobalTransitions(
  story: CoreStory,
  state: CoreState,
  rng: Rng = Math.random,
): { state: CoreState; events: CoreEvent[] } {
  const transitions = story.globalTransitions ?? [];
  if (!transitions.length || state.status !== 'active' || state.activity?.status === 'active') {
    return { state, events: [] };
  }
  let current = state;
  const events: CoreEvent[] = [];
  const fired = new Set(current.firedTransitions ?? []);
  for (let depth = 0; depth < 16; depth += 1) {
    const trigger = transitions.find((item) => {
      const id = item.id ?? item.to;
      if (item.once && fired.has(id)) return false;
      return evaluateCondition(current, item.if);
    });
    if (!trigger) break;
    const id = trigger.id ?? trigger.to;
    const from = current.scene;
    let target: string;
    try {
      target = resolveSceneTarget(story, current, trigger.to);
    } catch {
      // Валидация уже проверила статические цели; @slot может быть ещё не
      // установлен во время игры — не роняем сессию, просто откладываем переход.
      break;
    }
    if (target === from) {
      if (trigger.once) fired.add(id);
      break;
    }
    current = enterScene(story, current, target, rng);
    events.push({ type: 'triggered', transition: id, from, to: current.scene });
    if (trigger.once) fired.add(id);
    if (current.status !== 'active') break;
  }
  if (fired.size !== (current.firedTransitions?.length ?? 0)) {
    current = { ...current, firedTransitions: [...fired] };
  }
  return { state: current, events };
}

/**
 * Кровотечение: каждый новый переход тратит одну комнату. Найденная аптечка
 * расходуется автоматически и снимает кровотечение.
 */
function applyBleeding(story: CoreStory, state: CoreState, rng: Rng = Math.random): CoreState {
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
  const dead: CoreState = {
    ...state,
    status: 'lost',
    player: { ...state.player, counters },
    log,
  };
  if (story.scenes[bleeding.deathScene]) {
    // Смерть от кровотечения — такой же переход: visited/onEnter сцены смерти
    // должны сработать (через enterScene), а не просто меняем state.scene.
    return enterScene(story, dead, bleeding.deathScene, rng, { skipTransitionCost: true });
  }
  return { ...dead, scene: bleeding.deathScene, sceneLogStart: log.length };
}

/** Войти в сцену и применить её onEnter. */
export function enterScene(
  story: CoreStory,
  state: CoreState,
  id: string,
  rng: Rng = Math.random,
  options?: {
    skipTransitionCost?: boolean;
    forceTransitionCost?: boolean;
    /** Внутреннее: глубина рекурсии переходов (защита от циклов). */
    enterDepth?: number;
    /** Не применять onEnter (нужно dev-переходам, чтобы не дублировать награды). */
    skipOnEnter?: boolean;
    /** Внутреннее: цепочка сцен, пройденных через onEnter-goto. */
    gotoChain?: readonly string[];
  },
): CoreState {
  id = resolveSceneTarget(story, state, id);
  const enterDepth = options?.enterDepth ?? 0;
  if (enterDepth > 64) throw new CoreStoryError('E_GOTO_CYCLE', `transition recursion too deep at scene ${id}`);
  const gotoChain = options?.gotoChain ?? [];
  if (gotoChain.includes(id)) throw new CoreStoryError('E_GOTO_CYCLE', `goto cycle: ${[...gotoChain, id].join(' -> ')}`);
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
          { skipTransitionCost: true, enterDepth: enterDepth + 1 },
        );
      }
    }
  }
  const entered: CoreState = {
    ...sceneCarried,
    scene: id,
    visited: sceneCarried.visited[sceneCarried.visited.length - 1] === id ? sceneCarried.visited : [...sceneCarried.visited, id],
    sceneLogStart: sceneCarried.log.length,
    // Курсор диалога привязан к сцене: при переходе в другую сцену сбрасываем.
    ...(sceneCarried.scene === id ? {} : { dialogueCursor: undefined }),
  };
  let next = options?.skipOnEnter
    ? entered
    : applyEffects(entered, scene.onEnter, story.items, rng);
  if (next.scene !== id) {
    // onEnter содержит goto: это полноценный переход в целевую сцену, а не
    // просто подмена state.scene.
    return enterScene(story, { ...next, scene: id }, next.scene, rng, {
      enterDepth: enterDepth + 1,
      gotoChain: [...gotoChain, id],
    });
  }
  if (carried.scene !== id) next = applyBleeding(story, next, rng);
  const vitalIds = Object.entries(story.stats ?? {})
    .filter(([, stat]) => stat.vital)
    .map(([statId]) => statId);
  if (vitalIds.length === 0) return next;
  const counters = { ...next.player.counters };
  const depleted = vitalIds.filter((statId) => (counters[statId] ?? 0) <= 0);
  for (const statId of vitalIds) counters[statId] = Math.max(0, counters[statId] ?? 0);
  let clamped: CoreState = { ...next, player: { ...next.player, counters } };
  const medkits = clamped.player.items.medkit?.count ?? 0;
  // Текущий контракт ядра: аптечка лечит только «stamina», и только если именно
  // она истощена. Истощённый другой vital не «воскрешается» чужой аптечкой.
  if (depleted.includes('stamina') && medkits > 0 && vitalIds.includes('stamina') && clamped.status === 'active' && id !== '__death') {
    const target = clamped.initialCounters?.stamina ?? story.stats?.stamina?.initial ?? story.stats?.stamina?.max ?? 20;
    if (target > 0) {
      const healedCounters = { ...clamped.player.counters, stamina: Math.max(1, target) };
      const items = { ...clamped.player.items };
      if (medkits > 1) items.medkit = { ...items.medkit, count: medkits - 1 };
      else delete items.medkit;
      clamped = {
        ...clamped,
        player: { ...clamped.player, counters: healedCounters, items },
        log: [...clamped.log, 'АПТЕЧКА: Выносливость восстановлена автоматически.'],
      };
    }
  }
  const stillDepleted = depleted.some((statId) => (clamped.player.counters[statId] ?? 0) <= 0);
  if (!stillDepleted || clamped.status !== 'active' || id === '__death') return clamped;
  const death = story.scenes.__death ? enterScene(story, { ...clamped, status: 'lost' }, '__death', rng, { enterDepth: enterDepth + 1 }) : { ...clamped, status: 'lost' as const };
  return death;
}

export function choose(story: CoreStory, state: CoreState, choiceId: string, rng: Rng = Math.random): { state: CoreState; target?: string } {
  if (state.activity?.status === 'active') throw new CoreStoryError('E_ACTIVITY_ACTIVE', 'activity must be resolved first');
  if (state.status !== 'active') throw new CoreStoryError('E_NOT_ACTIVE', 'game is not active');
  const choice = availableChoices(story, state).find((item) => item.id === choiceId);
  if (!choice) throw new CoreStoryError('E_CHOICE_UNAVAILABLE', `choice ${choiceId}`);

  let next = applyEffects(state, choice.effects, story.items, rng);
  if (choice.openProp) next = markPropOpen(next, state.scene, choice.openProp);
  const rawTarget = choice.to ?? (next.scene !== state.scene ? next.scene : undefined);
  if (!rawTarget) throw new CoreStoryError('E_CHOICE_TARGET', `choice ${choiceId} has no target`);
  const target = resolveSceneTarget(story, next, rawTarget);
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
      const target = resolveSceneTarget(story, state, route.target);
      const next = enterScene(story, state, target, rng);
      return { state: next, target };
    }
  }
  if (scene.nextRoute) {
    const route = scene.nextRoute;
    const enough = route.counter !== undefined
      && (state.player.counters[route.counter] ?? 0) >= (route.min ?? 0);
    const hasItem = !route.item || (state.player.items[route.item]?.count ?? 0) > 0;
    const rawTarget = enough || hasItem ? route.target : route.fallback;
    const target = resolveSceneTarget(story, state, rawTarget);
    const next = enterScene(story, state, target, rng);
    return { state: next, target };
  }
  if (scene.next) {
    const target = resolveSceneTarget(story, state, scene.next);
    const next = enterScene(story, state, target, rng);
    return { state: next, target };
  }
  if (scene.ending) return { state: { ...state, status: scene.ending === 'lost' ? 'lost' : 'won' } };
  throw new CoreStoryError('E_NO_ADVANCE', `scene ${scene.id} has no advance`);
}


/** Все id эффектов remember_scene в сценах и диалогах. */
function collectRememberedSlots(story: CoreStory): Set<string> {
  const slots = new Set<string>();
  const visit = (effects: readonly CoreEffect[] | undefined) => {
    for (const effect of effects ?? []) {
      if (effect.type === 'remember_scene') slots.add(effect.id);
    }
  };
  for (const scene of Object.values(story.scenes)) {
    visit(scene.onEnter);
    for (const choice of scene.choices ?? []) visit(choice.effects);
    for (const line of scene.dialogue?.lines ?? []) {
      visit(line.effects);
      for (const reply of line.choices ?? []) {
        visit(reply.effects);
        for (const variant of reply.random ?? []) visit(variant.effects);
      }
    }
  }
  return slots;
}

export function validateStory(story: CoreStory, pluginIds?: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  if (story.format !== 'story/1') errors.push('E_FORMAT');
  if (!story.scenes[story.start]) errors.push(`E_START_MISSING:${story.start}`);

  for (const [id, code] of Object.entries(story.codes ?? {})) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) errors.push(`E_CODE_ID:${id}`);
    if (!code || typeof code.title !== 'string' || !code.title.trim()) errors.push(`E_CODE_NO_TITLE:${id}`);
    if (!Number.isInteger(code?.offset) || code.offset === 0) errors.push(`E_CODE_OFFSET:${id}`);
    if (code?.base) {
      const baseScene = story.scenes[code.base];
      if (!baseScene) errors.push(`E_CODE_BASE_MISSING:${id}->${code.base}`);
      else if (sceneCode(baseScene) === undefined) errors.push(`E_CODE_BASE_NUMERIC:${id}->${code.base}`);
    }
  }
  const rememberedSlots = collectRememberedSlots(story);
  const validateSceneTarget = (target: string, sourceId: string, sourceScene: CoreScene) => {
    if (!isDynamicTarget(target)) {
      if (!story.scenes[target]) errors.push(`E_TARGET_MISSING:${sourceId}->${target}`);
      return;
    }
    if (target.startsWith('@')) {
      const slot = target.slice(1);
      if (!slot) errors.push(`E_TARGET_INVALID:${sourceId}->${target}`);
      else if (!rememberedSlots.has(slot)) errors.push(`E_TARGET_MEMORY_MISSING:${sourceId}->${target}`);
      return;
    }
    if (!/^[+-]\d+$/.test(target)) {
      errors.push(`E_TARGET_INVALID:${sourceId}->${target}`);
      return;
    }
    const code = sceneCode(sourceScene);
    if (code === undefined) {
      errors.push(`E_TARGET_OFFSET:${sourceId}->${target}`);
      return;
    }
    if (!sceneByCode(story, code + Number(target))) {
      errors.push(`E_TARGET_MISSING:${sourceId}->${target}`);
    }
  };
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
      ...((scene.dialogue?.lines ?? []).flatMap((line) => [
        ...(line.effects ?? []),
        ...(line.choices ?? []).flatMap((reply) => [
          ...(reply.effects ?? []),
          ...(reply.random ?? []).flatMap((variant) => variant.effects ?? []),
        ]),
      ])
        .filter((effect): effect is Extract<CoreEffect, { type: 'goto' }> => effect.type === 'goto')
        .map((effect) => effect.scene)),
    ].filter((target): target is string => Boolean(target));
    for (const target of targets) validateSceneTarget(target, id, scene);
  }
  for (const transition of story.globalTransitions ?? []) {
    if (transition.once && !transition.id) errors.push('E_TRIGGER_ID_MISSING');
    if (!isDynamicTarget(transition.to)) {
      if (!story.scenes[transition.to]) errors.push(`E_TARGET_MISSING:global->${transition.to}`);
    } else if (transition.to.startsWith('@')) {
      const slot = transition.to.slice(1);
      if (!slot) errors.push(`E_TARGET_INVALID:global->${transition.to}`);
      else if (!rememberedSlots.has(slot)) errors.push(`E_TARGET_MEMORY_MISSING:global->${transition.to}`);
    } else if (!/^[+-]\d+$/.test(transition.to)) {
      errors.push(`E_TARGET_INVALID:global->${transition.to}`);
    } else {
      const scenes = Object.values(story.scenes);
      if (scenes.some((scene) => sceneCode(scene) === undefined)) {
        errors.push(`E_TARGET_OFFSET:global->${transition.to}`);
      } else {
        for (const scene of scenes) {
          const code = sceneCode(scene);
          if (code !== undefined && !sceneByCode(story, code + Number(transition.to))) {
            errors.push(`E_TARGET_MISSING:global:${scene.id}->${transition.to}`);
          }
        }
      }
    }
  }
  for (const location of story.map?.locations ?? []) {
    if (location.scene && !story.scenes[location.scene]) {
      errors.push(`E_MAP_TARGET_MISSING:${location.id}->${location.scene}`);
    }
  }
  for (const transitionCost of [story.transitionCost, ...(story.transitionCosts ?? [])]) {
    if (transitionCost?.deathScene && !story.scenes[transitionCost.deathScene]) {
      errors.push(`E_DEATH_SCENE_MISSING:${transitionCost.deathScene}`);
    }
  }
  if (story.bleeding) {
    if (!story.scenes[story.bleeding.deathScene]) {
      errors.push(`E_BLEEDING_DEATH_MISSING:${story.bleeding.deathScene}`);
    }
    if (story.bleeding.medkit && !story.items?.[story.bleeding.medkit]) {
      errors.push(`E_BLEEDING_MEDKIT_MISSING:${story.bleeding.medkit}`);
    }
  }
  for (const scene of Object.values(story.scenes)) {
    if (scene.nextRoute?.item && !story.items?.[scene.nextRoute.item]) {
      errors.push(`E_ROUTE_ITEM_MISSING:${scene.id}:${scene.nextRoute.item}`);
    }
  }
  // Циклы onEnter-goto (A -> B -> A) приводят к бесконечной рекурсии enterScene.
  {
    const gotoEdges = new Map<string, string[]>();
    for (const scene of Object.values(story.scenes)) {
      const targets = (scene.onEnter ?? [])
        .filter((effect): effect is Extract<CoreEffect, { type: 'goto' }> => effect.type === 'goto')
        .map((effect) => effect.scene)
        .filter((target) => Boolean(story.scenes[target]));
      if (targets.length) gotoEdges.set(scene.id, targets);
    }
    const visiting = new Set<string>();
    const done = new Set<string>();
    let cycleAt: string | null = null;
    const visit = (sceneId: string): boolean => {
      if (visiting.has(sceneId)) return true;
      if (done.has(sceneId)) return false;
      visiting.add(sceneId);
      for (const target of gotoEdges.get(sceneId) ?? []) {
        if (visit(target)) return true;
      }
      visiting.delete(sceneId);
      done.add(sceneId);
      return false;
    };
    for (const sceneId of gotoEdges.keys()) {
      if (visit(sceneId)) { cycleAt = sceneId; break; }
    }
    if (cycleAt) errors.push(`E_GOTO_CYCLE:${cycleAt}`);
  }

  // Ссылки на плагины, предметы, счётчики и актёров.
  const builtinPluginIds = pluginIds ?? new Set<string>();
  const knownItems = new Set<string>([
    ...Object.keys(story.items ?? {}),
    ...Object.keys(story.initial?.items ?? {}),
  ]);
  const knownCounters = new Set<string>([
    ...Object.keys(story.stats ?? {}),
    ...Object.keys(story.initial?.counters ?? {}),
    ...Object.keys(story.initial?.world ?? {}),
    ...(story.hiddenCounters ?? []),
  ]);
  if (story.bleeding?.counter) knownCounters.add(story.bleeding.counter);
  const transitionCosts = [story.transitionCost, ...(story.transitionCosts ?? [])];
  for (const cost of transitionCosts) {
    if (cost?.counter) knownCounters.add(cost.counter);
  }
  const scenes = Object.values(story.scenes);
  for (const scene of scenes) {
    const refs = [
      ...(scene.activity ? [scene.activity] : []),
      ...(scene.activity?.preActions ?? []),
    ];
    for (const ref of refs) {
      // optional preAction с отсутствующим плагином runtime пропускает — это не ошибка.
      const optional = 'optional' in ref && ref.optional === true;
      if (!optional && ref.type && !builtinPluginIds.has(ref.type)) {
        errors.push(`E_ACTIVITY_PLUGIN_MISSING:${scene.id}:${ref.type}`);
      }
      collectCounterConfigNames(ref.config, knownCounters);
    }
  }
  const checkItem = (id: string, sceneId: string) => {
    if (!knownItems.has(id)) errors.push(`E_ITEM_REF_MISSING:${sceneId}:${id}`);
  };
  const checkCounter = (id: string, sceneId: string) => {
    if (!knownCounters.has(id)) errors.push(`E_COUNTER_REF_MISSING:${sceneId}:${id}`);
  };
  const checkCondition = (condition: CoreCondition | undefined, sceneId: string) => {
    walkConditionRefs(condition, (current) => {
      if ('item' in current && current.item?.id) checkItem(current.item.id, sceneId);
      if ('counter' in current && current.counter?.id) checkCounter(current.counter.id, sceneId);
    });
  };
  for (const transition of story.globalTransitions ?? []) checkCondition(transition.if, 'global');
  const checkEffects = (effects: readonly CoreEffect[] | undefined, sceneId: string) => {
    for (const effect of effects ?? []) {
      if (effect.if) checkCondition(effect.if, sceneId);
      switch (effect.type) {
        case 'set_item':
        case 'add_item':
          checkItem(effect.id, sceneId);
          break;
        case 'keep_items':
          for (const id of effect.ids) checkItem(id, sceneId);
          for (const id of Object.keys(effect.max ?? {})) checkItem(id, sceneId);
          break;
        case 'set_counter':
        case 'add_counter':
        case 'roll_counter':
        case 'random_counter':
          checkCounter(effect.id, sceneId);
          break;
        case 'subtract_counter':
          checkCounter(effect.id, sceneId);
          checkCounter(effect.source, sceneId);
          break;
        case 'learn_code':
          if (!story.codes?.[effect.id]) errors.push(`E_CODE_UNKNOWN:${sceneId}:${effect.id}`);
          break;
        default:
          break;
      }
    }
  };
  for (const scene of scenes) {
    checkEffects(scene.onEnter, scene.id);
    for (const choice of scene.choices ?? []) {
      checkCondition(choice.if, scene.id);
      checkEffects(choice.effects, scene.id);
    }
    for (const route of scene.nextRoutes ?? []) checkCondition(route.if, scene.id);
    if (scene.roll?.counter?.id) checkCounter(scene.roll.counter.id, scene.id);
    if (scene.roll?.stat) checkCounter(scene.roll.stat, scene.id);
    const cast = scene.dialogue?.cast ?? {};
    for (const line of scene.dialogue?.lines ?? []) {
      checkCondition(line.if, scene.id);
      checkEffects(line.effects, scene.id);
      if (line.actor && !cast[line.actor]) errors.push(`E_ACTOR_REF_MISSING:${scene.id}:${line.actor}`);
      for (const reply of line.choices ?? []) {
        checkCondition(reply.if, scene.id);
        checkEffects(reply.effects, scene.id);
        if (reply.responseActor && !cast[reply.responseActor]) {
          errors.push(`E_ACTOR_REF_MISSING:${scene.id}:${reply.responseActor}`);
        }
        for (const variant of reply.random ?? []) {
          checkEffects(variant.effects, scene.id);
          if (variant.responseActor && !cast[variant.responseActor]) {
            errors.push(`E_ACTOR_REF_MISSING:${scene.id}:${variant.responseActor}`);
          }
        }
      }
    }
  }
  return errors;
}
