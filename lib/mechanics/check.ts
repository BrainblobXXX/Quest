import { rollDie, rollFormula } from '../rng';
import checkSchema from '../../engine_docs/schemas/plugins/check.schema.json';
import type { MechanicPlugin, PluginEvent, PluginResult } from '../core/plugin';
import type { CoreViewModel } from '../core/view';

export type CheckDifficultyLevel = 'regular' | 'hard' | 'extreme';
export type CheckMode = 'rollOver' | 'rollUnder' | 'opposed';

export type CheckConfig = {
  formula?: string;
  stat?: string;
  /** Для rollOver — числовая сложность; для rollUnder — уровень или абсолютная цель. */
  difficulty?: number | CheckDifficultyLevel;
  mode?: CheckMode;
  bonusDice?: number;
  penaltyDice?: number;
  /** Счётчик противника для mode: opposed. */
  opponentStat?: string;
  /** Ничья в opposed; по умолчанию трактуется как провал. */
  tie?: 'success' | 'failure';
  label?: string;
  success?: string;
  failure?: string;
};

export type CheckState = {
  config: CheckConfig;
  done: boolean;
  total?: number;
  opponentTotal?: number;
  target?: number;
  faces?: number[];
  success?: boolean;
};

const MODES: readonly CheckMode[] = ['rollOver', 'rollUnder', 'opposed'];
const LEVELS: readonly CheckDifficultyLevel[] = ['regular', 'hard', 'extreme'];

function rollPercentile(
  rng: () => number,
  bonusDice = 0,
  penaltyDice = 0,
): { total: number; rolls: number[] } {
  const net = Math.max(0, Math.trunc(bonusDice)) - Math.max(0, Math.trunc(penaltyDice));
  const units = rollDie(10, rng) % 10;
  const tensCount = 1 + Math.abs(net);
  const tens = Array.from({ length: tensCount }, () => (rollDie(10, rng) % 10) * 10);
  const chosenTens = net > 0
    ? Math.min(...tens)
    : net < 0
      ? Math.max(...tens)
      : tens[0];
  const raw = chosenTens + units;
  return { total: raw === 0 ? 100 : raw, rolls: tensCount > 1 ? tens : [raw] };
}

function rollUnderTarget(config: CheckConfig, counters: Readonly<Record<string, number>>): number {
  const numericDifficulty = typeof config.difficulty === 'number' ? config.difficulty : undefined;
  const level = typeof config.difficulty === 'string' ? config.difficulty : 'regular';
  const base = numericDifficulty !== undefined
    ? numericDifficulty
    : config.stat
      ? counters[config.stat] ?? 0
      : 0;
  if (level === 'hard') return Math.floor(base / 2);
  if (level === 'extreme') return Math.floor(base / 5);
  return base;
}

export const checkPlugin: MechanicPlugin<CheckState, CheckConfig> = {
  configSchema: checkSchema,
  manifest: {
    id: 'check',
    version: '1.1.0',
    apiVersion: '0.1',
    kind: 'mechanic',
    capabilities: [],
  },

  validate(config) {
    const errors: string[] = [];
    const mode = config.mode ?? 'rollOver';
    if (!MODES.includes(mode)) {
      errors.push('mode must be rollOver, rollUnder or opposed');
      return errors;
    }
    if (mode === 'rollOver') {
      if (typeof config.difficulty !== 'number' || !Number.isFinite(config.difficulty)) {
        errors.push('difficulty must be a number for rollOver');
      }
    } else if (mode === 'opposed') {
      if (!config.stat || !config.opponentStat) errors.push('opposed check requires stat and opponentStat');
      if (config.difficulty !== undefined) errors.push('difficulty is not used in opposed mode');
      if (config.tie !== undefined && config.tie !== 'success' && config.tie !== 'failure') {
        errors.push('tie must be success or failure');
      }
    } else {
      if (typeof config.difficulty === 'string' && !LEVELS.includes(config.difficulty)) {
        errors.push('difficulty must be regular, hard or extreme');
      }
      if (typeof config.difficulty === 'string' && !config.stat) {
        errors.push('difficulty level requires stat');
      }
      if (typeof config.difficulty === 'number' && config.stat) {
        errors.push('numeric difficulty cannot be combined with stat in rollUnder mode');
      }
      if (typeof config.difficulty !== 'number' && typeof config.difficulty !== 'string' && !config.stat) {
        errors.push('rollUnder requires stat or difficulty');
      }
    }
    if (mode !== 'rollUnder' && ((config.bonusDice ?? 0) !== 0 || (config.penaltyDice ?? 0) !== 0)) {
      errors.push('bonusDice/penaltyDice are supported only in rollUnder mode');
    }
    for (const key of ['bonusDice', 'penaltyDice'] as const) {
      const value = config[key];
      if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
        errors.push(`${key} must be a non-negative integer`);
      }
    }
    return errors;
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
  const mode = config.mode ?? 'rollOver';
  if (mode === 'rollUnder') {
    const parsedFormula = config.formula ?? '1d100';
    const bonusDice = config.bonusDice ?? 0;
    const penaltyDice = config.penaltyDice ?? 0;
    const rolled = bonusDice || penaltyDice
      ? rollPercentile(rng, bonusDice, penaltyDice)
      : (() => {
          const value = rollFormula(parsedFormula, rng);
          return { total: value.total, rolls: value.rolls };
        })();
    const numericDifficulty = typeof config.difficulty === 'number' ? config.difficulty : undefined;
    const target = rollUnderTarget(config, counters);
    const success = rolled.total <= target;
    const text = `${config.label ?? 'ПРОВЕРКА'}: ${rolled.total} ≤ ${target} — ${success ? 'УСПЕХ' : 'ПРОВАЛ'}`;
    const effects = [
      { type: 'log' as const, text },
      ...(success && config.success ? [{ type: 'goto' as const, scene: config.success }] : []),
      ...(!success && config.failure ? [{ type: 'goto' as const, scene: config.failure }] : []),
    ];
    return {
      state: { config, done: true, total: rolled.total, target, faces: rolled.rolls, success },
      effects,
      status: 'completed',
      outcome: { success, total: rolled.total, target, ...(numericDifficulty !== undefined ? { difficulty: numericDifficulty } : {}) },
    };
  }

  if (mode === 'opposed') {
    const formula = config.formula ?? '2d6';
    const playerRoll = rollFormula(formula, rng);
    const opponentRoll = rollFormula(formula, rng);
    const playerModifier = config.stat ? counters[config.stat] ?? 0 : 0;
    const opponentModifier = config.opponentStat ? counters[config.opponentStat] ?? 0 : 0;
    const total = playerRoll.total + playerModifier;
    const opponentTotal = opponentRoll.total + opponentModifier;
    const success = config.tie === 'success' ? total >= opponentTotal : total > opponentTotal;
    const text = `${config.label ?? 'ПРОВЕРКА'}: ${playerRoll.text}${playerModifier ? ` + ${playerModifier}` : ''} = ${total} против ${opponentRoll.text}${opponentModifier ? ` + ${opponentModifier}` : ''} = ${opponentTotal} — ${success ? 'УСПЕХ' : 'ПРОВАЛ'}`;
    const effects = [
      { type: 'log' as const, text },
      ...(success && config.success ? [{ type: 'goto' as const, scene: config.success }] : []),
      ...(!success && config.failure ? [{ type: 'goto' as const, scene: config.failure }] : []),
    ];
    return {
      state: { config, done: true, total, opponentTotal, faces: [...playerRoll.rolls, ...opponentRoll.rolls], success },
      effects,
      status: 'completed',
      outcome: { success, total, opponentTotal },
    };
  }

  const roll = rollFormula(config.formula ?? '2d6', rng);
  const modifier = config.stat ? counters[config.stat] ?? 0 : 0;
  const total = roll.total + modifier;
  const difficulty = typeof config.difficulty === 'number' ? config.difficulty : 0;
  const success = total >= difficulty;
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
