import { roll2d6 } from '../rng';
import duelSchema from '../../engine_docs/schemas/plugins/duel.schema.json';
import type { MechanicPlugin, PluginResult } from '../core/plugin';
import type { CoreViewModel } from '../core/view';

export type DuelConfig = {
  enemyName?: string;
  enemySkill?: number;
  enemyHealth?: number;
  enemyDamage?: number;
  playerDamage?: number;
  skillCounter?: string;
  hpCounter?: string;
  success?: string;
  failure?: string;
};

export type DuelState = {
  config: DuelConfig;
  playerHp: number;
  playerMaxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  round: number;
  last?: string;
};

export const duelPlugin: MechanicPlugin<DuelState, DuelConfig> = {
  configSchema: duelSchema,
  manifest: {
    id: 'duel',
    version: '1.0.0',
    apiVersion: '0.1',
    kind: 'mechanic',
    capabilities: [],
  },

  validate(config) {
    const errors: string[] = [];
    if (!Number.isFinite(config.enemySkill ?? 0) || (config.enemySkill ?? 0) < 0) errors.push('enemySkill must be >= 0');
    if (!Number.isFinite(config.enemyHealth ?? 1) || (config.enemyHealth ?? 1) < 1) errors.push('enemyHealth must be >= 1');
    return errors;
  },

  createState(config, ctx) {
    const playerHp = ctx.counters[config.hpCounter ?? 'hp'] ?? 10;
    const enemyHp = config.enemyHealth ?? 1;
    return {
      config,
      playerHp,
      playerMaxHp: playerHp,
      enemyHp,
      enemyMaxHp: enemyHp,
      round: 1,
    };
  },

  view(state): CoreViewModel {
    return {
      title: `ДУЭЛЬ: ${state.config.enemyName ?? 'ПРОТИВНИК'}`,
      body: [
        {
          type: 'versus',
          title: `РАУНД ${state.round}`,
          left: { label: 'ВЫ', value: state.playerHp, max: state.playerMaxHp },
          right: {
            label: state.config.enemyName ?? 'ПРОТИВНИК',
            value: state.enemyHp,
            max: state.enemyMaxHp,
            detail: `МАСТЕРСТВО ${state.config.enemySkill ?? 0}`,
          },
        },
        { type: 'text', text: state.last ?? 'ВЫБЕРИТЕ ДЕЙСТВИЕ.', tone: 'normal' },
        { type: 'button', label: 'АТАКОВАТЬ', action: 'attack' },
      ],
    };
  },

  reduce(state, event, ctx): PluginResult<DuelState> {
    if (event.type !== 'attack') return { state, effects: [], status: 'active' };
    const skill = ctx.counters[state.config.skillCounter ?? 'skill'] ?? 0;
    const player = roll2d6(ctx.rng);
    const enemy = roll2d6(ctx.rng);
    const playerTotal = player.total + skill;
    const enemyTotal = enemy.total + (state.config.enemySkill ?? 0);
    const round = state.round;
    const effects = [
      {
        type: 'log' as const,
        text: `РАУНД ${round}: ВЫ ${player.faces.join('+')} + ${skill} = ${playerTotal}; ВРАГ ${enemy.faces.join('+')} + ${state.config.enemySkill ?? 0} = ${enemyTotal}.`,
      },
    ];

    if (playerTotal > enemyTotal) {
      const damage = state.config.playerDamage ?? 1;
      const nextHp = Math.max(0, state.enemyHp - damage);
      const next: DuelState = {
        ...state,
        enemyHp: nextHp,
        round: round + 1,
        last: `ВЫ ПОПАЛИ: −${damage}.`,
      };
      if (nextHp <= 0) {
        return {
          state: next,
          effects: [
            ...effects,
            { type: 'log', text: 'ПРОТИВНИК ПОБЕЖДЁН.' },
            ...(state.config.success ? [{ type: 'goto' as const, scene: state.config.success }] : []),
          ],
          status: 'completed',
          outcome: { winner: 'player' },
        };
      }
      return { state: next, effects, status: 'active' };
    }

    if (playerTotal === enemyTotal) {
      // Ничья: никто не получает урон, внутренний и мировой hp не расходятся.
      return {
        state: { ...state, round: round + 1, last: 'ПАРИРОВАНО.' },
        effects,
        status: 'active',
      };
    }

    const damage = state.config.enemyDamage ?? 1;
    const nextHp = Math.max(0, state.playerHp - damage);
    const next: DuelState = {
      ...state,
      playerHp: nextHp,
      round: round + 1,
      last: `ВАС РАНИЛИ: −${damage}.`,
    };
    const hpEffects = [{ type: 'add_counter' as const, id: state.config.hpCounter ?? 'hp', delta: -damage }];
    if (nextHp <= 0) {
      return {
        state: next,
        effects: [
          ...effects,
          ...hpEffects,
          { type: 'log', text: 'ВЫ ПОГИБЛИ.' },
          ...(state.config.failure ? [{ type: 'goto' as const, scene: state.config.failure }] : []),
        ],
        status: 'completed',
        outcome: { winner: 'enemy' },
      };
    }
    return { state: next, effects: [...effects, ...hpEffects], status: 'active' };
  },
};
