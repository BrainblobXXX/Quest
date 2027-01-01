import { createRng, type Rng } from '../rng';
import type { PluginRegistry } from './plugin-registry';
import { sendActivityEvent, startActivity } from './plugin-host';
import { sceneOf, choose, advance, createState, enterScene, availableChoices, isDynamicTarget, resolveSceneTarget, applyGlobalTransitions, useCode } from './story';
import { applyEffects } from './effects';
import { rollFormula } from '../rng';
import type { CoreCommand, CoreEvent, CoreStory, CoreState } from './types';

export type CoreSession = {
  story: CoreStory;
  state: CoreState;
  seed?: number;
  rng: Rng;
  events: CoreEvent[];
  registry?: PluginRegistry;
};

function entered(story: CoreStory, state: CoreState, rng: Rng = Math.random): CoreState {
  return enterScene(story, state, state.scene, rng);
}

function applyRollCounter(
  state: CoreState,
  counter: { id: string; mode?: 'add' | 'subtract'; actor?: string },
  total: number,
): CoreState {
  const delta = counter.mode === 'subtract' ? -total : total;
  const actor = counter.actor;
  if (!actor || actor === 'player' || actor === state.player.id) {
    return {
      ...state,
      player: {
        ...state.player,
        counters: { ...state.player.counters, [counter.id]: (state.player.counters[counter.id] ?? 0) + delta },
      },
    };
  }
  const index = state.party.findIndex((member) => member.id === actor);
  if (index < 0) return state;
  const party = state.party.map((member, i) =>
    i === index
      ? { ...member, counters: { ...member.counters, [counter.id]: (member.counters[counter.id] ?? 0) + delta } }
      : member,
  );
  return { ...state, party };
}

export function createSession(story: CoreStory, seed?: number, registry?: PluginRegistry): CoreSession {
  const rng = createRng(seed);
  const initial = entered(story, createState(story), rng);
  const triggered = applyGlobalTransitions(story, initial, rng);
  const state = triggered.state;
  return {
    story,
    state,
    ...(seed === undefined ? {} : { seed }),
    rng,
    events: [{ type: 'entered', scene: initial.scene }, ...triggered.events],
    ...(registry ? { registry } : {}),
  };
}

function dispatchInternal(session: CoreSession, command: CoreCommand): CoreSession {
  if (command.type === 'restart') {
    // Сначала создаём свежий rng, затем входим в стартовую сцену: иначе
    // случайные onEnter-эффекты стартовой сцены считаются старым rng, а
    // последующие броски — новым (расхождение с createSession(seed)).
    const rng = createRng(session.seed);
    const state = entered(session.story, createState(session.story), rng);
    return {
      ...session,
      state,
      rng,
      events: [{ type: 'restarted', scene: state.scene }],
    };
  }

  if (command.type === 'goto') {
    if (!isDynamicTarget(command.scene) && !session.story.scenes[command.scene]) throw new Error(`E_SCENE_MISSING:${command.scene}`);
    const target = resolveSceneTarget(session.story, session.state, command.scene);
    const state = enterScene(session.story, session.state, target, session.rng);
    return {
      ...session,
      state,
      events: [...session.events, { type: 'advanced', from: session.state.scene, to: target }],
    };
  }

  if (command.type === 'back') {
    if (session.state.activity?.status === 'active') return session;
    if (session.state.visited.length < 2) return session;
    const visited = [...session.state.visited];
    visited.pop();
    const previous = visited.pop();
    if (!previous) return session;
    const state = enterScene(session.story, { ...session.state, visited }, previous, session.rng);
    return {
      ...session,
      state,
      events: [...session.events, { type: 'advanced', from: session.state.scene, to: previous }],
    };
  }

  if (command.type === 'effects') {
    const applied = applyEffects(session.state, command.effects, session.story.items, session.rng);
    // goto в списке эффектов — полноценный переход в сцену (onEnter, visited,
    // transitionCost), а не только подмена state.scene.
    const target = applied.scene !== session.state.scene
      ? resolveSceneTarget(session.story, session.state, applied.scene)
      : undefined;
    const state = target
      ? enterScene(session.story, { ...applied, scene: session.state.scene }, target, session.rng)
      : applied;
    return {
      ...session,
      state,
      events: [...session.events, ...command.effects.map((effect) => ({ type: 'effect' as const, effect }))],
    };
  }

  if (command.type === 'dialogue.cursor') {
    return {
      ...session,
      state: {
        ...session.state,
        dialogueCursor: { scene: command.scene, line: command.line, resolved: command.resolved },
      },
    };
  }

  if (command.type === 'runOptions.set') {
    return {
      ...session,
      state: { ...session.state, runOptions: { ...session.state.runOptions, ...command.options } },
    };
  }

  if (command.type === 'roll') {
    const scene = session.state.scene;
    const definition = session.story.scenes[scene]?.roll;
    if (!definition) throw new Error(`E_ROLL_MISSING:${scene}`);
    const result = command.faces?.length
      ? { total: command.total ?? command.faces.reduce((sum, face) => sum + face, 0), text: command.faces.join(' + '), rolls: [...command.faces] }
      : rollFormula(definition.formula, session.rng);
    const modifier = definition.stat ? session.state.player.counters[definition.stat] ?? 0 : 0;
    const total = result.total + modifier;
    const outcome = definition.outcomes.find((item) =>
      (item.min === undefined || total >= item.min) &&
      (item.max === undefined || total <= item.max),
    );
    if (!outcome) throw new Error(`E_ROLL_OUTCOME:${scene}:${total}`);
    const counter = definition.counter;
    const rolledState = counter
      ? applyRollCounter(session.state, counter, result.total)
      : session.state;
    const resultText = modifier ? `${result.text} + ${modifier} = ${total}` : result.text;
    const target = resolveSceneTarget(session.story, rolledState, outcome.to);
    const state = enterScene(session.story, {
      ...rolledState,
      log: [...rolledState.log, `БРОСОК ${definition.formula}: ${resultText}`],
    }, target, session.rng);
    return {
      ...session,
      state,
      events: [
        ...session.events,
        { type: 'rolled', formula: definition.formula, value: total, from: scene, to: target },
      ],
    };
  }

  if (command.type === 'code.use') {
    const result = useCode(session.story, session.state, command.code, session.rng);
    if (result.error) {
      return {
        ...session,
        events: [...session.events, { type: 'code.unavailable', code: command.code, reason: result.error }],
      };
    }
    return {
      ...session,
      state: result.state,
      events: [...session.events, { type: 'code.used', code: command.code, from: session.state.scene, to: result.target ?? result.state.scene }],
    };
  }

  if (command.type === 'activity.start') {
    if (!session.registry) throw new Error('E_PLUGIN_REGISTRY_MISSING');
    const result = startActivity(session.story, session.state, session.registry, session.rng);
    return { ...session, state: result.state, events: [...session.events, ...result.events] };
  }

  if (command.type === 'activity.event') {
    if (!session.registry) throw new Error('E_PLUGIN_REGISTRY_MISSING');
    const result = sendActivityEvent(session.story, session.state, session.registry, command.event, session.rng);
    return { ...session, state: result.state, events: [...session.events, ...result.events] };
  }

  if (command.type === 'choose') {
    const from = session.state.scene;
    const result = choose(session.story, session.state, command.choiceId, session.rng);
    return {
      ...session,
      state: result.state,
      events: [
        ...session.events,
        {
          type: 'chose',
          choice: command.choiceId,
          from,
          to: result.target ?? result.state.scene,
        },
      ],
    };
  }

  const from = session.state.scene;
  const result = advance(session.story, session.state, session.rng);
  const ended = result.state.status !== 'active' && session.state.status === 'active';
  return {
    ...session,
    state: result.state,
    events: [
      ...session.events,
      ...(result.target ? [{ type: 'advanced' as const, from, to: result.target }] : []),
      ...(ended ? [{ type: 'ended' as const, status: result.state.status === 'won' ? 'won' as const : 'lost' as const }] : []),
    ],
  };
}

export function currentScene(session: CoreSession) {
  return sceneOf(session.story, session.state);
}

export function choices(session: CoreSession) {
  return availableChoices(session.story, session.state);
}

/** Максимум записей story-лога: старые вытесняются, чтобы сейв не рос бесконечно. */
export const MAX_STATE_LOG = 400;

function trimStateLog(state: CoreState): CoreState {
  if (state.log.length <= MAX_STATE_LOG) return state;
  const overflow = state.log.length - MAX_STATE_LOG;
  const adjust = (value: number | undefined) => (value === undefined ? undefined : Math.max(0, value - overflow));
  const sceneLogStart = adjust(state.sceneLogStart);
  const activity = state.activity && state.activity.logStart !== undefined
    ? { ...state.activity, logStart: Math.max(0, state.activity.logStart - overflow) }
    : state.activity;
  return {
    ...state,
    log: state.log.slice(overflow),
    ...(sceneLogStart !== undefined ? { sceneLogStart } : {}),
    ...(activity ? { activity } : {}),
  };
}

export function dispatch(session: CoreSession, command: CoreCommand): CoreSession {
  const next = dispatchInternal(session, command);
  const trimmed = trimStateLog(next.state);
  const triggered = applyGlobalTransitions(next.story, trimmed, next.rng);
  const state = trimStateLog(triggered.state);
  if (state === next.state && triggered.events.length === 0) return next;
  return {
    ...next,
    state,
    events: triggered.events.length ? [...next.events, ...triggered.events] : next.events,
  };
}
