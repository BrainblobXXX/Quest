import type { MechanicPlugin, PluginResult } from '../plugin';
import type { CoreActivityAction, CoreTacticalNode, CoreViewModel } from '../view';
import { hexDistance, hexNeighbors, hexPath, reachableHexes } from '../hex';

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
  /** Урон по противнику. */
  damage?: number;
};

export type TacticalConfig = {
  width?: number;
  height?: number;
  start?: { q: number; r: number };
  movesPerTurn?: number;
  frames?: TacticalFrames;
  spells?: readonly TacticalSpell[];
  /** Фон пола тактической арены (относительно assets/). */
  background?: string;
  exitScene?: string;
  unitName?: string;
  /** id векторного компонента персонажа. */
  unitArt?: string;
  /** id векторной «шапки» арены. */
  headerArt?: string;
  floorArt?: string;
  enemy?: {
    name?: string;
    hp?: number;
    art?: string;
    start?: { q: number; r: number };
  };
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
  facing: 'left' | 'right';
  enemy?: {
    id: string;
    name: string;
    q: number;
    r: number;
    hp: number;
    maxHp: number;
    art?: string;
    facing: 'left' | 'right';
  };
  corpses: { q: number; r: number }[];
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
    facing: 'right',
    enemy: config.enemy
      ? {
          id: 'zombie',
          name: config.enemy.name ?? 'ЗОМБИ',
          q: Math.min(width - 1, Math.max(0, config.enemy.start?.q ?? width - 1)),
          r: Math.min(height - 1, Math.max(0, config.enemy.start?.r ?? height - 1)),
          hp: Math.max(1, config.enemy.hp ?? 5),
          maxHp: Math.max(1, config.enemy.hp ?? 5),
          art: config.enemy.art ?? 'zombie',
          facing: 'left',
        }
      : undefined,
    corpses: [],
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

function moveEnemy(state: TacticalState): { enemy?: TacticalState['enemy']; log: string[] } {
  const enemy = state.enemy;
  if (!enemy) return { enemy, log: [] };
  const hero = { q: state.q, r: state.r };
  if (hexDistance(enemy, hero) <= 1) return { enemy, log: ['Зомби уже рядом с магом.'] };
  const blocked = (cell: { q: number; r: number }) =>
    cell.q < 0 || cell.r < 0 || cell.q >= state.width || cell.r >= state.height
    || (cell.q === hero.q && cell.r === hero.r)
    || state.walls.some((wall) => wall.q === cell.q && wall.r === cell.r);
  const candidates = hexNeighbors(enemy)
    .filter((cell) => !blocked(cell))
    .sort((a, b) => hexDistance(a, hero) - hexDistance(b, hero) || a.q - b.q || a.r - b.r);
  const step = candidates[0];
  if (!step) return { enemy, log: ['Зомби не может сделать шаг.'] };
  return {
    enemy: {
      ...enemy,
      q: step.q,
      r: step.r,
      facing: step.q < enemy.q ? 'left' : step.q > enemy.q ? 'right' : enemy.facing,
    },
    log: [`Зомби делает шаг к магу: ${step.q},${step.r}.`],
  };
}

function tacticalView(state: TacticalState): CoreViewModel {
  const { width, height, q, r, phase } = state;
  const spells = state.config.spells ?? [];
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
      facing: state.facing,
      art: state.config.unitArt,
      frames: state.config.frames ?? {},
    },
    reachable: phase === 'move' ? reachableHexes({ q, r }, width, height, state.movesLeft) : [],
    targetable: targetableHexes(state),
    spells,
    background: state.config.background,
    headerArt: state.config.headerArt,
    floorArt: state.config.floorArt,
    selectedSpellId: state.selectedSpellId,
    activeSpellId: state.activeSpellId,
    castTarget: state.castTarget,
    castKey: state.castKey,
    walls: state.walls,
    shield: state.shield ? { title: state.shield.title, asset: state.shield.asset, turnsLeft: state.shield.turnsLeft } : undefined,
    enemy: state.enemy ? { ...state.enemy } : undefined,
    corpses: state.corpses,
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

  migrate(state: unknown, _fromVersion: string): TacticalState {
    const source = (state ?? {}) as Partial<TacticalState>;
    const base = normalise(source.config ?? {});
    const enemy = source.enemy
      ? {
          id: source.enemy.id ?? 'zombie',
          name: source.enemy.name ?? 'ЗОМБИ',
          q: source.enemy.q ?? base.q,
          r: source.enemy.r ?? base.r,
          hp: source.enemy.hp ?? 5,
          maxHp: source.enemy.maxHp ?? source.enemy.hp ?? 5,
          ...(source.enemy.art ? { art: source.enemy.art } : {}),
          facing: (source.enemy.facing === 'right' ? 'right' : 'left') as 'left' | 'right',
        }
      : base.enemy;
    return {
      ...base,
      q: typeof source.q === 'number' ? source.q : base.q,
      r: typeof source.r === 'number' ? source.r : base.r,
      movesLeft: typeof source.movesLeft === 'number' ? source.movesLeft : base.movesLeft,
      movesPerTurn: typeof source.movesPerTurn === 'number' ? source.movesPerTurn : base.movesPerTurn,
      turn: typeof source.turn === 'number' ? source.turn : base.turn,
      phase: source.phase && PHASE_LABELS[source.phase as TacticalPhase] ? source.phase : base.phase,
      facing: source.facing === 'left' || source.facing === 'right' ? source.facing : base.facing,
      enemy,
      corpses: Array.isArray(source.corpses) ? source.corpses : [],
      walls: Array.isArray(source.walls) ? source.walls : [],
      selectedSpellId: typeof source.selectedSpellId === 'string' ? source.selectedSpellId : undefined,
      activeSpellId: typeof source.activeSpellId === 'string' ? source.activeSpellId : undefined,
      castTarget: source.castTarget ?? undefined,
      castKey: typeof source.castKey === 'number' ? source.castKey : undefined,
      shield: source.shield ?? undefined,
      log: Array.isArray(source.log) ? source.log : base.log,
      finished: source.finished === true ? true : undefined,
    };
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
          facing: target.q < state.q ? 'left' : target.q > state.q ? 'right' : state.facing,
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
      let enemy = state.enemy;
      let corpses = state.corpses;
      let enemyLog: string | undefined;

      if (enemy && target && enemy.q === target.q && enemy.r === target.r && (spell?.damage ?? 0) > 0) {
        const hp = Math.max(0, enemy.hp - (spell?.damage ?? 0));
        if (hp <= 0) {
          corpses = [...corpses, { q: enemy.q, r: enemy.r }];
          enemyLog = `${enemy.name} повержен. Тело осталось на клетке.`;
          enemy = undefined;
        } else {
          enemy = { ...enemy, hp };
          enemyLog = `${enemy.name} получает урон. Осталось ${hp}/${enemy.maxHp}.`;
        }
      }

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
          enemy,
          corpses,
          log: [...state.log, enemyLog ?? wallLog ?? 'Заклинание достигло цели.'],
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
      const enemyMove = moveEnemy(state);
      return {
        state: {
          ...state,
          turn,
          movesLeft: state.movesPerTurn,
          shield,
          enemy: enemyMove.enemy,
          log: [
            ...state.log,
            `Ход ${turn}. Осталось шагов: ${state.movesPerTurn}.`,
            ...(shield ? [`Щит ещё держится: ${shield.turnsLeft} хода.`] : state.shield ? ['Щит рассеялся.'] : []),
            ...enemyMove.log,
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
          facing: target.q < state.q ? 'left' : target.q > state.q ? 'right' : state.facing,
          log: [...state.log, `Маг идёт: ${path.map((cell) => `${cell.q},${cell.r}`).join(' → ')}. Осталось шагов: ${movesLeft}.`],
        },
        effects: [],
        status: 'active',
      };
    }

    return { state, effects: [], status: 'active' };
  },
};
