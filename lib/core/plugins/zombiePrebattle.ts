import { CORE_TIMING } from '../timing';
import { rollFormula } from '../../rng';
import type { MechanicPlugin, PluginResult } from '../plugin';
import type { CoreEffect } from '../types';
import type { CoreActivityAction, CoreViewNode, CoreViewModel } from '../view';

export type ZombiePrebattleConfig = {
  enemyName?: string;
  enemyAsset?: string;
  enemyCount?: number;
  enemyCounter?: string;
  staminaCounter?: string;
  initialStamina?: number;
  preDamage?: string;
  preDamageKind?: 'grenade' | 'browning' | 'damage';
  preDamageItem?: string;
  preDamageOptional?: boolean;
  preDamageFrames?: string[];
  preStamina?: number;
};

export type ZombiePrebattleState = {
  config: ZombiePrebattleConfig;
  phase: 'ready' | 'animation' | 'done';
  hasItem: boolean;
  useItem: boolean;
  log: string[];
};

const FRAME_FALLBACK: Record<string, string[]> = {
  grenade: [1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/throw/grenade-0${n}.png`),
  browning: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `assets/effects/browning/machinegun-${String(n).padStart(2, '0')}.png`),
};

export const zombiePrebattlePlugin: MechanicPlugin<ZombiePrebattleState, ZombiePrebattleConfig> = {
  manifest: {
    id: 'zombie-prebattle',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'generic',
    capabilities: ['assets'],
  },

  createState(config, ctx) {
    return {
      config,
      phase: 'ready',
      hasItem: !config.preDamageItem || (ctx.items[config.preDamageItem]?.count ?? 0) > 0,
      useItem: false,
      log: [],
    };
  },

  migrate(state: unknown): ZombiePrebattleState {
    const old = (state ?? {}) as Partial<ZombiePrebattleState>;
    return {
      config: old.config ?? {},
      phase: old.phase ?? 'ready',
      hasItem: old.hasItem ?? true,
      useItem: old.useItem ?? false,
      log: old.log ?? [],
    };
  },

  view(state): CoreViewModel {
    const config = state.config;
    const active = state.phase === 'animation';
    const frames = config.preDamageFrames ?? (config.preDamageKind ? FRAME_FALLBACK[config.preDamageKind] : []);
    const actions: CoreActivityAction[] = [];
    if (state.phase === 'ready') {
      if (config.preDamageOptional) {
        actions.push(
          { id: 'use', label: 'A. БРОСИТЬ ГРАНАТУ', disabled: !state.hasItem, tone: 'primary' },
          { id: 'skip', label: 'B. БЕЗ ГРАНАТЫ', tone: 'secondary' },
        );
      } else if (config.preDamageItem) {
        actions.push({ id: 'use', label: 'A. БРОСИТЬ ГРАНАТУ', disabled: !state.hasItem, tone: 'primary' });
      } else {
        actions.push({ id: 'use', label: 'A. ПРОДОЛЖИТЬ', tone: 'primary' });
      }
    }
    const body: CoreViewNode[] = [{
      type: 'activity',
      presentation: 'generic',
      layout: {
        status: [
          ...(config.enemyCount !== undefined ? [{ label: 'ПРОТИВНИКОВ', value: config.enemyCount }] : []),
          ...(config.preStamina ? [{ label: 'ПОДГОТОВКА', value: config.preStamina, tone: 'danger' as const }] : []),
        ],
        log: state.log,
        stage: {
          kind: config.preDamageKind ?? (config.preStamina ? 'enemy' : 'idle'),
          title: config.preDamageKind === 'browning'
            ? 'БРАУНИНГ'
            : config.preDamageItem
              ? 'ГРАНАТА'
              : config.preStamina
                ? `${config.enemyName ?? 'ПРОТИВНИК'} АТАКУЕТ`
                : 'ПОДГОТОВКА',
          detail: state.phase === 'ready'
            ? config.preStamina
              ? `Вы теряете ${config.preStamina} Выносливости.`
              : 'Подготовка к бою.'
            : 'Эффект срабатывает…',
          ...(frames.length ? { frames, loop: false, animate: active } : {}),
          ...(!frames.length && config.enemyAsset ? { asset: config.enemyAsset, state: active ? 'attack' as const : 'passive' as const, loop: false, animate: active, ...(active ? { durationMs: CORE_TIMING.attack } : {}) } : {}),
        },
        actions,
      },
    }];
    if (state.phase === 'animation') body.push({ type: 'auto', action: 'resolve', delayMs: 2080 });
    return { title: 'ПЕРЕД БОЕМ', presentation: 'generic', body };
  },

  reduce(state, event, ctx): PluginResult<ZombiePrebattleState> {
    if (state.phase === 'ready' && (event.type === 'use' || event.type === 'skip')) {
      if (event.type === 'use' && state.config.preDamageItem && !state.hasItem) return { state, effects: [], status: 'active' };
      return {
        state: { ...state, phase: 'animation', useItem: event.type === 'use', log: [...state.log, event.type === 'use' ? 'ПОДГОТОВКА: эффект.' : 'БЕЗ ЭФФЕКТА.'] },
        effects: [],
        status: 'active',
      };
    }
    if (state.phase !== 'animation' || event.type !== 'resolve') {
      return { state, effects: [], status: 'active' };
    }
    const config = state.config;
    const effects: CoreEffect[] = [];
    let enemyCount = config.enemyCount ?? 0;
    const before = enemyCount;
    if (state.useItem && config.preDamageItem) effects.push({ type: 'add_item', id: config.preDamageItem, count: -1 });
    if (config.preDamage && (state.useItem || !config.preDamageOptional)) {
      const rolled = rollFormula(config.preDamage, ctx.rng);
      enemyCount = Math.max(0, enemyCount - rolled.total);
      effects.push({ type: 'log', text: `ДО БОЯ: ${rolled.text} → ${enemyCount}.` });
    }
    const killed = Math.max(0, before - enemyCount);
    if (killed) effects.push({ type: 'add_counter', id: 'zombiesKilled', delta: killed });
    if (config.enemyCounter) effects.push({ type: 'set_counter', id: config.enemyCounter, value: enemyCount });
    if (config.preStamina) {
      const stamina = Math.max(0, (ctx.counters[config.staminaCounter ?? 'stamina'] ?? config.initialStamina ?? 20) - config.preStamina);
      effects.push({ type: 'set_counter', id: config.staminaCounter ?? 'stamina', value: stamina });
    }
    return { state: { ...state, phase: 'done' }, effects, status: 'completed' };
  },
};
