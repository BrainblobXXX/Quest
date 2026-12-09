import type { MechanicPlugin, PluginResult } from '../plugin';
import type { CoreActivityAction, CoreTacticalNode, CoreViewModel } from '../view';
import { hexDistance, hexPath, reachableHexes } from '../hex';

export type TacticalFrames = {
  idle?: readonly string[];
  walk?: readonly string[];
  cast?: readonly string[];
};

export type TacticalSpell = {
  id: string;
  title: string;
  range: number;
  icon?: string;
  projectile?: string;
  /** Как показывать результат: снаряд, объект на клетке или щит на маге. */
  visual?: 'projectile' | 'wall' | 'shield';
  /** Щиты кастуются на себя, остальные — на клетку. */
  target?: 'self' | 'cell';
  /** Сколько ходов держится щит. */
  turns?: number;
};

export type TacticalConfig = {
  width?: number;
  height?: number;
  start?: { q: number; r: number };
  movesPerTurn?: number;
  frames?: TacticalFrames;
  spells?: readonly TacticalSpell[];
  exitScene?: string;
  unitName?: string;
};

export type TacticalPhase = 'move' | 'select-spell' | 'select-target' | 'casting' | 'spell-flying';

export type TacticalState = {
  config: TacticalConfig;
  width: number;
  height: number;
  q: number;
  r: number;
  movesLeft: number;
  movesPerTurn: number;
  turn: number;
  phase: TacticalPhase;
  selectedSpellId?: string;
  activeSpellId?: string;
  castTarget?: { q: number; r: number };
  castKey?: number;
  walls: { q: number; r: number; asset?: string }[];
  shield?: { spellId: string; title: string; asset?: string; turnsLeft: number };
  log: string[];
  finished?: boolean;
};

const DEFAULT_WIDTH = 10;
const DEFAULT_HEIGHT = 10;
const DEFAULT_MOVES = 4;
const PHASE_LABELS: Record<TacticalPhase, string> = {
  move: 'ВЫБЕРИТЕ ГЕКС ДЛЯ ПЕРЕМЕЩЕНИЯ',
  'select-spell': 'ВЫБЕРИТЕ ЗАКЛИНАНИЕ',
  'select-target': 'ВЫБЕРИТЕ ЦЕЛЬ',
  casting: 'МАГ ЧИТАЕТ ЗАКЛИНАНИЕ',
  'spell-flying': 'ЗАКЛИНАНИЕ ЛЕТИТ К ЦЕЛИ',
};

function normalise(config: TacticalConfig): TacticalState {
  const width = Math.max(1, Math.floor(config.width ?? DEFAULT_WIDTH));
  const height = Math.max(1, Math.floor(config.height ?? DEFAULT_HEIGHT));
  const start = config.start ?? { q: 4, r: 4 };
  const q = Math.min(width - 1, Math.max(0, Math.floor(start.q)));
  const r = Math.min(height - 1, Math.max(0, Math.floor(start.r)));
  const movesPerTurn = Math.max(1, Math.floor(config.movesPerTurn ?? DEFAULT_MOVES));
  return {
    config,
    width,
    height,
    q,
    r,
    movesLeft: movesPerTurn,
    movesPerTurn,
    turn: 1,
    phase: 'move',
    walls: [],
    log: [`Ход 1. Осталось шагов: ${movesPerTurn}.`],
  };
}

function spellById(state: TacticalState, id: string | undefined): TacticalSpell | undefined {
  return id ? (state.config.spells ?? []).find((spell) => spell.id === id) : undefined;
}

function targetableHexes(state: TacticalState): { q: number; r: number }[] {
  if (state.phase !== 'select-target') return [];
  const spell = spellById(state, state.selectedSpellId);
  if (!spell) return [];
  const result: { q: number; r: number }[] = [];
  for (let q = 0; q < state.width; q += 1) {
    for (let r = 0; r < state.height; r += 1) {
      if (hexDistance({ q: state.q, r: state.r }, { q, r }) <= spell.range) result.push({ q, r });
    }
  }
  return result;
}

function tacticalView(state: TacticalState): CoreViewModel {
  const { width, height, q, r, phase } = state;
  const spells = state.config.spells ?? [];
  const selected = spellById(state, state.selectedSpellId);
  const actions: CoreActivityAction[] = [];

  if (phase === 'move') {
    if (spells.length > 0) actions.push({ id: 'cast-menu', label: 'КАСТ ЗАКЛИНАНИЙ', action: 'cast-menu', shortcut: 'C', tone: 'primary' });
    actions.push({ id: 'end-turn', label: 'ЗАВЕРШИТЬ ХОД', action: 'end-turn', shortcut: 'E', tone: 'secondary' });
  } else if (phase === 'select-spell') {
    for (const [index, spell] of spells.entries()) {
      actions.push({
        id: `spell-${spell.id}`,
        label: spell.title,
        action: `select-spell:${spell.id}`,
        shortcut: String(index + 1),
        tone: 'primary',
        ...(spell.icon ? { icon: spell.icon } : {}),
      });
    }
    actions.push({ id: 'cancel-cast', label: 'ОТМЕНА', action: 'cancel-cast', shortcut: 'ESC', tone: 'secondary' });
  } else if (phase === 'select-target') {
    actions.push({ id: 'cancel-target', label: 'ДРУГОЕ ЗАКЛИНАНИЕ', action: 'cancel-cast', shortcut: 'ESC', tone: 'secondary' });
  }

  if (state.config.exitScene && phase !== 'casting' && phase !== 'spell-flying') {
    actions.push({ id: 'exit', label: 'ПОКИНУТЬ АРЕНУ', action: 'exit', shortcut: 'X', tone: 'secondary' });
  }

  const node: CoreTacticalNode = {
    type: 'tactical',
    id: 'tactical',
    title: 'ТАКТИЧЕСКАЯ АРЕНА',
    width,
    height,
    phase,
    unit: {
      id: 'mage',
      name: state.config.unitName ?? 'МАГ',
      q,
      r,
      frames: state.config.frames ?? {},
    },
    reachable: phase === 'move' ? reachableHexes({ q, r }, width, height, state.movesLeft) : [],
    targetable: targetableHexes(state),
    spells,
    selectedSpellId: state.selectedSpellId,
    activeSpellId: state.activeSpellId,
    castTarget: state.castTarget,
    castKey: state.castKey,
    walls: state.walls,
    shield: state.shield ? { title: state.shield.title, asset: state.shield.asset, turnsLeft: state.shield.turnsLeft } : undefined,
    movesLeft: state.movesLeft,
    movesPerTurn: state.movesPerTurn,
    turn: state.turn,
    log: [...state.log, PHASE_LABELS[phase]],
    actions,
  };
  return { presentation: 'tactical', title: node.title, body: [node] };
}

export const tacticalPlugin: MechanicPlugin<TacticalState, TacticalConfig> = {
  manifest: {
    id: 'tactical',
    version: '0.2.0',
    stateVersion: 2,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'tactical',
    capabilities: ['assets'],
  },

  validate(config) {
    const errors: string[] = [];
    if (config.width !== undefined && config.width < 1) errors.push('width must be >= 1');
    if (config.height !== undefined && config.height < 1) errors.push('height must be >= 1');
    if (config.movesPerTurn !== undefined && config.movesPerTurn < 1) errors.push('movesPerTurn must be >= 1');
    for (const spell of config.spells ?? []) {
      if (!spell.id || !spell.title) errors.push('spell id/title is required');
      if (!(spell.range >= 0)) errors.push(`spell ${spell.id}: range must be >= 0`);
      if (spell.turns !== undefined && spell.turns < 1) errors.push(`spell ${spell.id}: turns must be >= 1`);
    }
    return errors;
  },

  createState(config) {
    return normalise(config);
  },

  view(state) {
    return tacticalView(state);
  },

  reduce(state, event): PluginResult<TacticalState> {
    if (state.finished) return { state, effects: [], status: 'completed' };

    if (event.type === 'exit' && state.phase !== 'casting' && state.phase !== 'spell-flying') {
      return {
        state: { ...state, finished: true, log: [...state.log, 'Тренировка завершена.'] },
        effects: state.config.exitScene ? [{ type: 'goto', scene: state.config.exitScene }] : [],
        status: 'completed',
      };
    }

    if (event.type === 'cast-menu' && state.phase === 'move') {
      return {
        state: { ...state, phase: 'select-spell', selectedSpellId: undefined, log: [...state.log, 'Выбор заклинания.'] },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'cancel-cast' && (state.phase === 'select-spell' || state.phase === 'select-target')) {
      return {
        state: { ...state, phase: state.phase === 'select-target' ? 'select-spell' : 'move', selectedSpellId: undefined, log: [...state.log, 'Каст отменён.'] },
        effects: [],
        status: 'active',
      };
    }

    const selectSpell = /^select-spell:(.+)$/.exec(event.type);
    if (selectSpell && state.phase === 'select-spell') {
      const spell = spellById(state, selectSpell[1]);
      if (!spell) return { state, effects: [], status: 'active' };
      if (spell.target === 'self' || spell.visual === 'shield') {
        return {
          state: {
            ...state,
            phase: 'casting',
            selectedSpellId: spell.id,
            activeSpellId: spell.id,
            castTarget: { q: state.q, r: state.r },
            castKey: (state.castKey ?? 0) + 1,
            log: [...state.log, `Выбрано заклинание: ${spell.title}. Маг готовит щит.`],
          },
          effects: [],
          status: 'active',
        };
      }
      return {
        state: {
          ...state,
          phase: 'select-target',
          selectedSpellId: spell.id,
          log: [...state.log, `Выбрано заклинание: ${spell.title}.`],
        },
        effects: [],
        status: 'active',
      };
    }

    const cast = /^cast:(-?\d+):(-?\d+)$/.exec(event.type);
    if (cast && state.phase === 'select-target') {
      const target = { q: Number(cast[1]), r: Number(cast[2]) };
      const spell = spellById(state, state.selectedSpellId);
      if (!spell || target.q < 0 || target.r < 0 || target.q >= state.width || target.r >= state.height
        || hexDistance({ q: state.q, r: state.r }, target) > spell.range) {
        return { state, effects: [], status: 'active' };
      }
      return {
        state: {
          ...state,
          phase: 'casting',
          activeSpellId: spell.id,
          castTarget: target,
          castKey: (state.castKey ?? 0) + 1,
          log: [...state.log, `Маг готовит ${spell.title}.`],
        },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'cast-done' && state.phase === 'casting') {
      const spell = spellById(state, state.activeSpellId);
      if (spell?.visual === 'shield') {
        const turnsLeft = Math.max(1, Math.floor(spell.turns ?? 3));
        return {
          state: {
            ...state,
            phase: 'move',
            selectedSpellId: undefined,
            activeSpellId: undefined,
            castTarget: undefined,
            shield: {
              spellId: spell.id,
              title: spell.title,
              asset: spell.projectile ?? spell.icon,
              turnsLeft,
            },
            log: [...state.log, `${spell.title} активирован на ${turnsLeft} хода.`],
          },
          effects: [],
          status: 'active',
        };
      }
      return {
        state: { ...state, phase: 'spell-flying', log: [...state.log, `${spell?.title ?? 'Заклинание'} отправлено к цели.`] },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'spell-done' && state.phase === 'spell-flying') {
      const spell = spellById(state, state.activeSpellId);
      const target = state.castTarget;
      const targetWall = target
        ? state.walls.some((wall) => wall.q === target.q && wall.r === target.r)
        : false;
      let walls = state.walls;
      let wallLog: string | undefined;

      if (targetWall && target) {
        // Любое другое заклинание, попавшее в стену, разрушает её.
        walls = walls.filter((wall) => wall.q !== target.q || wall.r !== target.r);
        wallLog = 'Стена разрушена.';
      } else if (spell?.visual === 'wall' && target) {
        walls = [...walls, { ...target, ...(spell.projectile ? { asset: spell.projectile } : {}) }];
        wallLog = `${spell.title} выросла на выбранной клетке.`;
      }

      return {
        state: {
          ...state,
          phase: 'move',
          selectedSpellId: undefined,
          activeSpellId: undefined,
          castTarget: undefined,
          walls,
          log: [...state.log, wallLog ?? 'Заклинание достигло цели.'],
        },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'end-turn' && state.phase === 'move') {
      const turn = state.turn + 1;
      const shield = state.shield
        ? state.shield.turnsLeft > 1
          ? { ...state.shield, turnsLeft: state.shield.turnsLeft - 1 }
          : undefined
        : undefined;
      return {
        state: {
          ...state,
          turn,
          movesLeft: state.movesPerTurn,
          shield,
          log: [
            ...state.log,
            `Ход ${turn}. Осталось шагов: ${state.movesPerTurn}.`,
            ...(shield ? [`Щит ещё держится: ${shield.turnsLeft} хода.`] : state.shield ? ['Щит рассеялся.'] : []),
          ],
        },
        effects: [],
        status: 'active',
      };
    }

    const match = /^move:(-?\d+):(-?\d+)$/.exec(event.type);
    if (match && state.phase === 'move') {
      const target = { q: Number(match[1]), r: Number(match[2]) };
      const distance = hexDistance({ q: state.q, r: state.r }, target);
      if (
        target.q < 0 || target.r < 0 || target.q >= state.width || target.r >= state.height
        || distance === 0 || distance > state.movesLeft
        || state.walls.some((wall) => wall.q === target.q && wall.r === target.r)
      ) {
        return { state: { ...state, log: [...state.log, 'Туда сейчас не добраться.'] }, effects: [], status: 'active' };
      }
      const path = hexPath({ q: state.q, r: state.r }, target);
      const movesLeft = state.movesLeft - distance;
      return {
        state: {
          ...state,
          q: target.q,
          r: target.r,
          movesLeft,
          log: [...state.log, `Маг идёт: ${path.map((cell) => `${cell.q},${cell.r}`).join(' → ')}. Осталось шагов: ${movesLeft}.`],
        },
        effects: [],
        status: 'active',
      };
    }

    return { state, effects: [], status: 'active' };
  },
};
