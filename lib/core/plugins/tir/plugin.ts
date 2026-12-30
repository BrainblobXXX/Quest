import tirSchema from '../../../../engine_docs/schemas/plugins/tir.schema.json';
import type { MechanicPlugin, PluginContext, PluginResult } from '../../plugin';
import type { CoreViewModel } from '../../view';
import {
  clampTirCharge,
  tirPointHit,
  tirScoreKey,
  tirTargetHit,
  tirTextForScore,
  type TirConfig,
  type TirHuntState,
  type TirLastShot,
  type TirMode,
  type TirState,
  type TirTargetConfig,
} from '../../../tir';
import type { TirEvent, TirViewState } from './types';

function initialConfig(config: TirConfig): TirConfig {
  return config;
}

function huntSide(previous: TirHuntState['side'] | undefined, random: () => number): TirHuntState['side'] {
  if (previous === 'left') return 'right';
  if (previous === 'right') return 'left';
  return random() < 0.5 ? 'left' : 'right';
}

function huntSpawnX(config: TirConfig, random: () => number, previous?: TirHuntState): number {
  const points = config.hunt?.spawnX?.length
    ? config.hunt.spawnX
    : [0.15, 0.32, 0.5, 0.68, 0.85];
  const candidates = previous
    ? points.filter((point) => Math.abs(point - previous.spawnX) > 0.04)
    : points;
  const pool = candidates.length > 0 ? candidates : points;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

function makeHuntState(config: TirConfig, random: () => number, previous?: TirHuntState): TirHuntState {
  const totalLives = Math.max(1, Math.floor(config.target.lives ?? 3));
  const lives = previous ? previous.lives : totalLives;
  return {
    phase: 'approach',
    lives,
    totalLives,
    side: huntSide(previous?.side, random),
    spawnX: huntSpawnX(config, random, previous),
    sequence: previous ? previous.sequence + 1 : 1,
  };
}

function makeInitialState(config: TirConfig, random: () => number = Math.random): TirState {
  const mode: TirMode = config.mode ?? 'solo';
  const targetScore = config.targetScore ?? (mode === 'duel' ? 3 : 1);
  const attempts = mode === 'solo' ? Math.max(1, Math.floor(config.attempts ?? 3)) : undefined;
  return {
    config: initialConfig(config),
    mode,
    phase: 'aim',
    round: 1,
    targetScore,
    ...(attempts !== undefined ? { attemptsLeft: attempts } : {}),
    playerScore: 0,
    opponentScore: 0,
    winner: null,
    ...(mode === 'hunt' ? { hunt: makeHuntState(config, random) } : {}),
    log: config.texts?.intro ? [config.texts.intro] : [],
  };
}

function append(state: TirState, ...lines: (string | undefined)[]): TirState {
  const actual = lines.filter((line): line is string => Boolean(line));
  if (actual.length === 0) return state;
  return { ...state, log: [...state.log, ...actual] };
}

function targetFor(state: TirState, side: 'player' | 'opponent'): TirTargetConfig {
  if (side === 'opponent') return state.config.opponentTarget ?? state.config.target;
  return state.config.target;
}

function shotTexts(state: TirState, lastShot: TirLastShot): string[] {
  const texts = state.config.texts;
  const scoreText = tirTextForScore(texts, tirScoreKey(state.playerScore, state.opponentScore), state.round - 1);
  if (scoreText) return [scoreText];
  if (state.mode === 'solo' || state.mode === 'hunt') {
    return [lastShot.playerHit ? (texts?.playerHit ?? 'Попадание.') : (texts?.playerMiss ?? 'Промах.')];
  }
  return [
    lastShot.playerHit ? (texts?.playerHit ?? 'Ты попал.') : (texts?.playerMiss ?? 'Ты промахнулся.'),
    lastShot.opponentHit ? (texts?.opponentHit ?? 'Соперник попал.') : (texts?.opponentMiss ?? 'Соперник промахнулся.'),
  ];
}

function winnerAfterFinished(state: TirState): TirState['winner'] {
  if (state.mode === 'solo') {
    if (state.playerScore >= state.targetScore) return 'player';
    if (state.attemptsLeft !== undefined && state.attemptsLeft <= 0) return 'opponent';
    return null;
  }
  const reached = state.playerScore >= state.targetScore || state.opponentScore >= state.targetScore;
  if (!reached || state.playerScore === state.opponentScore) return null;
  return state.playerScore > state.opponentScore ? 'player' : 'opponent';
}

function finishIfNeeded(state: TirState): TirState {
  if (state.mode === 'hunt') return state;
  const winner = winnerAfterFinished(state);
  if (!winner) {
    return {
      ...state,
      phase: 'aim',
      round: state.round + 1,
      lastShot: undefined,
    };
  }
  const finished = { ...state, phase: 'finished' as const, winner };
  return append(finished, winner === 'player' ? state.config.texts?.win : state.config.texts?.lose);
}

function finishHuntShot(state: TirState): TirState {
  const hunt = state.hunt;
  const lastShot = state.lastShot;
  if (!hunt || !lastShot) return { ...state, phase: 'aim', lastShot: undefined };
  if (!lastShot.playerHit) {
    return { ...state, phase: 'aim', round: state.round + 1, lastShot: undefined };
  }
  const lives = Math.max(0, hunt.lives - 1);
  if (lives <= 0) {
    const finished: TirState = {
      ...state,
      phase: 'finished',
      winner: 'player',
      hunt: { ...hunt, lives: 0, phase: 'dead' },
      lastShot: undefined,
    };
    return append(finished, state.config.texts?.win);
  }
  return {
    ...state,
    phase: 'aim',
    round: state.round + 1,
    hunt: { ...hunt, lives, phase: 'retreat' },
    lastShot: undefined,
  };
}

function handleRelease(state: TirState, payload: unknown, ctx: PluginContext): TirState {
  if (state.phase !== 'aim') return state;
  if (state.mode === 'hunt' && state.hunt?.phase !== 'approach') return state;
  const data = payload as { charge?: unknown; aimX?: unknown; aimY?: unknown; targetX?: unknown; targetY?: unknown; aspect?: unknown } | undefined;
  const charge = clampTirCharge(data?.charge);
  const playerTarget = targetFor(state, 'player');
  const hasAim = typeof data?.aimX === 'number' && Number.isFinite(data.aimX) && typeof data?.aimY === 'number' && Number.isFinite(data.aimY);
  const playerHit = hasAim
    ? tirPointHit(
        data!.aimX as number,
        data!.aimY as number,
        playerTarget,
        typeof data?.targetX === 'number' && Number.isFinite(data.targetX) ? data.targetX : playerTarget.x,
        typeof data?.targetY === 'number' && Number.isFinite(data.targetY) ? data.targetY : playerTarget.y,
        typeof data?.aspect === 'number' && Number.isFinite(data.aspect) && data.aspect > 0 ? data.aspect : 1,
      )
    : tirTargetHit(charge, playerTarget);
  const opponentHit = state.mode === 'duel' && ctx.rng() < (state.config.opponent?.hitChance ?? 0.5);
  const playerScore = state.playerScore + (playerHit ? 1 : 0);
  const opponentScore = state.opponentScore + (state.mode === 'duel' && opponentHit ? 1 : 0);
  const attemptsLeft = state.mode === 'solo'
    ? Math.max(0, (state.attemptsLeft ?? 0) - 1)
    : undefined;
  const lastShot: TirLastShot = {
    round: state.round,
    playerCharge: charge,
    playerHit,
    opponentHit,
    ...(hasAim ? { aimX: data!.aimX as number, aimY: data!.aimY as number } : {}),
  };
  const next: TirState = {
    ...state,
    phase: 'flight',
    playerScore,
    opponentScore,
    ...(attemptsLeft !== undefined ? { attemptsLeft } : {}),
    lastShot,
  };
  return append(next, ...shotTexts(next, lastShot));
}

function handleShotFinished(state: TirState): TirState {
  if (state.phase !== 'flight') return state;
  return state.mode === 'hunt' ? finishHuntShot(state) : finishIfNeeded(state);
}

export const tirPlugin: MechanicPlugin<TirState, TirConfig> = {
  manifest: {
    id: 'tir',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'tir',
    capabilities: ['assets', 'audio'],
  },

  configSchema: tirSchema,

  validate(config) {
    const errors: string[] = [];
    if (!config || typeof config !== 'object') return ['config must be an object'];
    if (!config.target || typeof config.target !== 'object') errors.push('target is required');
    const target = config.target as Partial<TirTargetConfig> | undefined;
    for (const key of ['x', 'y', 'radius', 'centerRadius'] as const) {
      if (typeof target?.[key] !== 'number' || !Number.isFinite(target[key])) errors.push(`target.${key} must be a finite number`);
    }
    if (typeof target?.radius === 'number' && target.radius <= 0) errors.push('target.radius must be positive');
    if (typeof target?.centerRadius === 'number' && target.centerRadius <= 0) errors.push('target.centerRadius must be positive');
    if (target?.sweetSpot !== undefined && (typeof target.sweetSpot !== 'number' || target.sweetSpot < 0 || target.sweetSpot > 1)) {
      errors.push('target.sweetSpot must be between 0 and 1');
    }
    if (config.targetScore !== undefined && (!Number.isInteger(config.targetScore) || config.targetScore < 1)) {
      errors.push('targetScore must be a positive integer');
    }
    if (config.attempts !== undefined && (!Number.isInteger(config.attempts) || config.attempts < 1)) {
      errors.push('attempts must be a positive integer');
    }
    if (target?.lives !== undefined && (!Number.isInteger(target.lives) || target.lives < 1)) {
      errors.push('target.lives must be a positive integer');
    }
    return errors;
  },

  createState(config, ctx) {
    return makeInitialState(config, ctx.rng);
  },

  view(state): CoreViewModel {
    const viewState: TirViewState = {
      ...state,
      maxAttempts: state.mode === 'solo' ? (state.config.attempts ?? 3) : undefined,
    };
    return {
      title: 'ТИР',
      presentation: 'tir',
      body: [{
        type: 'activity',
        presentation: 'tir',
        layout: { status: [], log: state.log, actions: [] },
        state: viewState,
      }],
    };
  },

  reduce(state, rawEvent, ctx): PluginResult<TirState> {
    const event = rawEvent as TirEvent;
    let next = state;
    let effects: PluginResult<TirState>['effects'] = [];

    if (event.type === 'release') {
      next = handleRelease(state, event.payload, ctx);
    } else if (event.type === 'shot-finished') {
      next = handleShotFinished(state);
    } else if (event.type === 'target-reached' && state.mode === 'hunt' && state.hunt?.phase === 'approach') {
      next = append({
        ...state,
        phase: 'finished',
        winner: 'opponent',
        hunt: { ...state.hunt, phase: 'attack' },
        lastShot: undefined,
      }, state.config.texts?.lose);
    } else if (event.type === 'hunt-respawn' && state.mode === 'hunt' && state.hunt?.phase === 'retreat') {
      next = {
        ...state,
        phase: 'aim',
        hunt: makeHuntState(state.config, ctx.rng, state.hunt),
        lastShot: undefined,
      };
    } else if (event.type === 'restart') {
      next = makeInitialState(state.config, ctx.rng);
    } else if (event.type === 'continue' && state.phase === 'finished' && state.winner) {
      const scene = state.winner === 'player' ? state.config.winScene : state.config.loseScene;
      if (scene) {
        effects = [{ type: 'goto', scene }];
        next = state;
        return { state: next, effects, status: 'completed', outcome: { winner: state.winner } };
      }
    }

    return { state: next, effects, status: 'active' };
  },
};
