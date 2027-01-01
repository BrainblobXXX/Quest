import tirSchema from '../../../engine_docs/schemas/plugins/tir.schema.json';
import type { MechanicPlugin, PluginContext, PluginResult } from '../../core/plugin';
import type { CoreViewModel } from '../../core/view';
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
} from './model';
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
  const data = payload as { charge?: unknown; aimX?: unknown; aimY?: unknown; targetX?: unknown; targetY?: unknown; aspect?: unknown; mobile?: unknown } | undefined;
  const charge = clampTirCharge(data?.charge);
  const playerTarget = targetFor(state, 'player');
  const mobileScale = playerTarget.mobileScale ?? 1;
  const hitTarget = data?.mobile === true && mobileScale !== 1
    ? { ...playerTarget, centerRadius: playerTarget.centerRadius * mobileScale }
    : playerTarget;
  const hasAim = typeof data?.aimX === 'number' && Number.isFinite(data.aimX) && typeof data?.aimY === 'number' && Number.isFinite(data.aimY);
  const playerHit = hasAim
    ? tirPointHit(
        data!.aimX as number,
        data!.aimY as number,
        hitTarget,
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
    ui: { competition: true },
  },

  configSchema: tirSchema,

  validate(config) {
    const errors: string[] = [];
    if (!config || typeof config !== 'object' || Array.isArray(config)) return ['config must be an object'];
    const c = config as Partial<TirConfig>;

    const validateTarget = (prefix: string, value: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`${prefix} must be an object`);
        return;
      }
      const target = value as Partial<TirTargetConfig>;
      for (const key of ['x', 'y', 'radius', 'centerRadius'] as const) {
        if (typeof target[key] !== 'number' || !Number.isFinite(target[key])) {
          errors.push(`${prefix}.${key} must be a finite number`);
        }
      }
      if (typeof target.radius === 'number' && target.radius <= 0) errors.push(`${prefix}.radius must be positive`);
      if (typeof target.centerRadius === 'number' && target.centerRadius <= 0) errors.push(`${prefix}.centerRadius must be positive`);
      if (
        typeof target.radius === 'number' && typeof target.centerRadius === 'number'
        && target.centerRadius > target.radius
      ) errors.push(`${prefix}.centerRadius cannot exceed radius`);
      if (target.sweetSpot !== undefined && (typeof target.sweetSpot !== 'number' || target.sweetSpot < 0 || target.sweetSpot > 1)) {
        errors.push(`${prefix}.sweetSpot must be between 0 and 1`);
      }
      if (target.mobileScale !== undefined && (typeof target.mobileScale !== 'number' || !Number.isFinite(target.mobileScale) || target.mobileScale <= 0 || target.mobileScale > 4)) {
        errors.push(`${prefix}.mobileScale must be between 0 and 4`);
      }
      if (target.lives !== undefined && (!Number.isInteger(target.lives) || target.lives < 1)) {
        errors.push(`${prefix}.lives must be a positive integer`);
      }
      if (target.asset !== undefined && typeof target.asset !== 'string') errors.push(`${prefix}.asset must be a string`);
      if (target.animations !== undefined) {
        if (!target.animations || typeof target.animations !== 'object' || Array.isArray(target.animations)) {
          errors.push(`${prefix}.animations must be an object`);
        } else {
          const allowed = new Set(['idle', 'attack', 'hurt', 'runaway', 'die']);
          for (const [animation, frames] of Object.entries(target.animations)) {
            if (!allowed.has(animation)) errors.push(`${prefix}.animations.${animation} is unknown`);
            if (!Array.isArray(frames) || frames.length === 0 || frames.some((frame) => typeof frame !== 'string' || !frame)) {
              errors.push(`${prefix}.animations.${animation} must be a non-empty string array`);
            }
          }
        }
      }
    };

    if (!c.target) errors.push('target is required');
    else validateTarget('target', c.target);
    if (c.opponentTarget !== undefined) validateTarget('opponentTarget', c.opponentTarget);

    if (c.mode !== undefined && !['duel', 'solo', 'hunt'].includes(c.mode)) errors.push('mode is invalid');
    if (c.targetScore !== undefined && (!Number.isInteger(c.targetScore) || c.targetScore < 1)) {
      errors.push('targetScore must be a positive integer');
    }
    if (c.attempts !== undefined && (!Number.isInteger(c.attempts) || c.attempts < 1)) {
      errors.push('attempts must be a positive integer');
    }
    if (c.holdMs !== undefined && (typeof c.holdMs !== 'number' || !Number.isFinite(c.holdMs) || c.holdMs <= 0)) {
      errors.push('holdMs must be positive');
    }
    if (c.flightMs !== undefined && (typeof c.flightMs !== 'number' || !Number.isFinite(c.flightMs) || c.flightMs < 0)) {
      errors.push('flightMs must be non-negative');
    }
    if (c.background !== undefined && typeof c.background !== 'string') errors.push('background must be a string');
    if (c.opponentBackground !== undefined && typeof c.opponentBackground !== 'string') errors.push('opponentBackground must be a string');
    if (c.opponent !== undefined) {
      if (!c.opponent || typeof c.opponent !== 'object' || Array.isArray(c.opponent)) errors.push('opponent must be an object');
      else {
        if (c.opponent.name !== undefined && typeof c.opponent.name !== 'string') errors.push('opponent.name must be a string');
        if (c.opponent.hitChance !== undefined && (typeof c.opponent.hitChance !== 'number' || c.opponent.hitChance < 0 || c.opponent.hitChance > 1)) {
          errors.push('opponent.hitChance must be between 0 and 1');
        }
      }
    }
    if (c.bow !== undefined) {
      if (!c.bow || typeof c.bow !== 'object' || Array.isArray(c.bow)) errors.push('bow must be an object');
      else {
        for (const key of ['idle', 'arrow'] as const) {
          if (c.bow[key] !== undefined && typeof c.bow[key] !== 'string') errors.push(`bow.${key} must be a string`);
        }
        for (const key of ['draw', 'release'] as const) {
          if (c.bow[key] !== undefined && (!Array.isArray(c.bow[key]) || c.bow[key]!.some((frame) => typeof frame !== 'string'))) {
            errors.push(`bow.${key} must be a string array`);
          }
        }
        if (c.bow.scale !== undefined && (typeof c.bow.scale !== 'number' || !Number.isFinite(c.bow.scale) || c.bow.scale <= 0)) errors.push('bow.scale must be positive');
        for (const key of ['x', 'y'] as const) {
          if (c.bow[key] !== undefined && (typeof c.bow[key] !== 'number' || !Number.isFinite(c.bow[key]))) errors.push(`bow.${key} must be a finite number`);
        }
      }
    }
    if (c.hunt !== undefined) {
      if (!c.hunt || typeof c.hunt !== 'object' || Array.isArray(c.hunt)) errors.push('hunt must be an object');
      else {
        for (const key of ['approachMs', 'retreatMs'] as const) {
          if (c.hunt[key] !== undefined && (typeof c.hunt[key] !== 'number' || !Number.isFinite(c.hunt[key]) || c.hunt[key]! <= 0)) errors.push(`hunt.${key} must be positive`);
        }
        for (const key of ['leftX', 'rightX', 'startY', 'spawnY', 'endX', 'endY', 'startScale', 'endScale'] as const) {
          if (c.hunt[key] !== undefined && (typeof c.hunt[key] !== 'number' || !Number.isFinite(c.hunt[key]))) errors.push(`hunt.${key} must be a finite number`);
        }
        if (c.hunt.jumpRatio !== undefined && (typeof c.hunt.jumpRatio !== 'number' || c.hunt.jumpRatio <= 0 || c.hunt.jumpRatio > 1)) {
          errors.push('hunt.jumpRatio must be between 0 and 1');
        }
        if (c.hunt.spawnX !== undefined && (!Array.isArray(c.hunt.spawnX) || c.hunt.spawnX.some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 1))) {
          errors.push('hunt.spawnX must be an array of numbers between 0 and 1');
        }
      }
    }
    if (typeof c.winScene !== 'string' || !c.winScene) errors.push('winScene is required');
    if (typeof c.loseScene !== 'string' || !c.loseScene) errors.push('loseScene is required');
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
    } else if (
      event.type === 'target-reached'
      && state.mode === 'hunt'
      && state.phase === 'aim'
      && state.hunt?.phase === 'approach'
    ) {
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
