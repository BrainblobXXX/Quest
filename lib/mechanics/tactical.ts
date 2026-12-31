import type { MechanicPlugin, PluginContext, PluginResult } from '../core/plugin';
import tacticalSchema from '../../engine_docs/schemas/plugins/tactical.schema.json';
import type { CoreEffect } from '../core/types';
import type { CoreActivityAction, CoreTacticalNode, CoreViewModel } from '../core/view';
import { hexDistance, hexNeighbors, hexPath, reachableHexes } from '../core/hex';

export type TacticalFrames = {
  idle?: readonly string[];
  walk?: readonly string[];
  cast?: readonly string[];
};

export type TacticalElement = 'fire' | 'water' | 'air' | 'earth';

export type TacticalResistances = Partial<Record<TacticalElement, number>>;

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
  /** Стихия заклинания: влияет на сопротивление врага. */
  element?: TacticalElement;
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
  /** Боевые параметры героя. Если не заданы, бой остаётся тренировочным. */
  hero?: {
    hp?: number;
    maxHp?: number;
    /** Счётчик истории, в котором хранится текущее здоровье. */
    hpCounter?: string;
    armor?: Partial<Record<TacticalElement, number>>;
    /** Счётчики брони по стихиям; имеют приоритет над armor. */
    armorCounters?: Partial<Record<TacticalElement, string>>;
  };
  /** После каста ход сразу переходит врагу (по умолчанию каст не завершает ход). */
  spellEndsTurn?: boolean;
  /** Сцены перехода после победы/поражения; без них победа остаётся тренировочной. */
  winScene?: string;
  loseScene?: string;
  enemy?: {
    name?: string;
    hp?: number;
    art?: string;
    start?: { q: number; r: number };
    /** Урон за ответный ход. */
    attack?: number;
    /** Дальность ответной атаки; по умолчанию 1. */
    attackRange?: number;
    /** Стихия атаки врага; броня героя снижает урон. */
    element?: TacticalElement;
    /** Множители урона заклинаний по стихиям: 1 — полный, 0.5 — половина, 0 — иммунитет. */
    resistances?: TacticalResistances;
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
  heroHp?: number;
  heroMaxHp?: number;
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

function counterValue(ctx: PluginContext | undefined, id: string | undefined): number | undefined {
  if (!id) return undefined;
  const value = ctx?.counters?.[id];
  return typeof value === 'number' ? value : undefined;
}

function normalise(config: TacticalConfig, ctx?: PluginContext): TacticalState {
  const width = Math.max(1, Math.floor(config.width ?? DEFAULT_WIDTH));
  const height = Math.max(1, Math.floor(config.height ?? DEFAULT_HEIGHT));
  const start = config.start ?? { q: 4, r: 4 };
  const q = Math.min(width - 1, Math.max(0, Math.floor(start.q)));
  const r = Math.min(height - 1, Math.max(0, Math.floor(start.r)));
  const movesPerTurn = Math.max(1, Math.floor(config.movesPerTurn ?? DEFAULT_MOVES));
  const heroMaxHp = config.hero
    ? Math.max(1, Math.floor(config.hero.maxHp ?? config.hero.hp ?? 100))
    : undefined;
  const heroHp = config.hero
    ? Math.max(0, Math.floor(counterValue(ctx, config.hero.hpCounter) ?? config.hero.hp ?? config.hero.maxHp ?? 100))
    : undefined;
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
    ...(heroHp !== undefined ? { heroHp, ...(heroMaxHp !== undefined ? { heroMaxHp } : {}) } : {}),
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

function heroArmor(state: TacticalState, element: TacticalElement | undefined, ctx: PluginContext | undefined): number {
  if (!element) return 0;
  const fromCounter = counterValue(ctx, state.config.hero?.armorCounters?.[element]);
  if (fromCounter !== undefined) return Math.max(0, fromCounter);
  return Math.max(0, state.config.hero?.armor?.[element] ?? 0);
}

function enemyResistance(state: TacticalState, element: TacticalElement | undefined): number {
  if (!element) return 1;
  const resistance = state.config.enemy?.resistances?.[element];
  return typeof resistance === 'number' ? Math.min(1, Math.max(0, resistance)) : 1;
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
  if (hexDistance(enemy, hero) <= 1) return { enemy, log: [`${enemy.name} уже рядом с магом.`] };
  const blocked = (cell: { q: number; r: number }) =>
    cell.q < 0 || cell.r < 0 || cell.q >= state.width || cell.r >= state.height
    || (cell.q === hero.q && cell.r === hero.r)
    || state.walls.some((wall) => wall.q === cell.q && wall.r === cell.r);
  const candidates = hexNeighbors(enemy)
    .filter((cell) => !blocked(cell))
    .sort((a, b) => hexDistance(a, hero) - hexDistance(b, hero) || a.q - b.q || a.r - b.r);
  const step = candidates[0];
  if (!step) return { enemy, log: [`${enemy.name} не может сделать шаг.`] };
  return {
    enemy: {
      ...enemy,
      q: step.q,
      r: step.r,
      facing: step.q < enemy.q ? 'left' : step.q > enemy.q ? 'right' : enemy.facing,
    },
    log: [`${enemy.name} делает шаг к магу: ${step.q},${step.r}.`],
  };
}

function finishTurn(state: TacticalState, ctx?: PluginContext): PluginResult<TacticalState> {
  const turn = state.turn + 1;
  const shield = state.shield
    ? state.shield.turnsLeft > 1
      ? { ...state.shield, turnsLeft: state.shield.turnsLeft - 1 }
      : undefined
    : undefined;
  const enemyMove = moveEnemy(state);
  const nextEnemy = enemyMove.enemy;
  const log = [
    ...state.log,
    `Ход ${turn}. Осталось шагов: ${state.movesPerTurn}.`,
    ...(shield ? [`Щит ещё держится: ${shield.turnsLeft} хода.`] : state.shield ? ['Щит рассеялся.'] : []),
    ...enemyMove.log,
  ];
  const effects: CoreEffect[] = [];
  let heroHp = state.heroHp;
  let status: PluginResult<TacticalState>['status'] = 'active';
  let finished = state.finished;
  let outcome: unknown;

  const enemyAttack = state.config.enemy?.attack ?? 0;
  if (nextEnemy && heroHp !== undefined && enemyAttack > 0) {
    const attackRange = state.config.enemy?.attackRange ?? 1;
    if (hexDistance(nextEnemy, { q: state.q, r: state.r }) <= attackRange) {
      const armor = heroArmor(state, state.config.enemy?.element, ctx);
      const damage = Math.max(0, enemyAttack - armor);
      heroHp = Math.max(0, heroHp - damage);
      if (armor > 0) {
        log.push(`${nextEnemy.name} атакует: −${damage} здоровья (броня ${armor}).`);
      } else {
        log.push(`${nextEnemy.name} атакует: −${damage} здоровья.`);
      }
      const hpCounter = state.config.hero?.hpCounter;
      if (hpCounter) effects.push({ type: 'set_counter', id: hpCounter, value: heroHp });
      if (heroHp <= 0) {
        log.push('Вы погибли.');
        finished = true;
        status = 'completed';
        outcome = { result: 'defeat' };
        if (state.config.loseScene) effects.push({ type: 'goto', scene: state.config.loseScene });
      }
    }
  }

  return {
    state: {
      ...state,
      turn,
      movesLeft: state.movesPerTurn,
      shield,
      enemy: nextEnemy,
      ...(heroHp !== undefined ? { heroHp } : {}),
      log,
      finished: finished ? true : undefined,
    },
    effects,
    status,
    ...(outcome ? { outcome } : {}),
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
    enemy: state.enemy
      ? {
          ...state.enemy,
          ...(state.config.enemy?.attack !== undefined ? { attack: state.config.enemy.attack } : {}),
          ...(state.config.enemy?.attackRange !== undefined ? { attackRange: state.config.enemy.attackRange } : {}),
          ...(state.config.enemy?.element ? { element: state.config.enemy.element } : {}),
          ...(state.config.enemy?.resistances ? { resistances: state.config.enemy.resistances } : {}),
        }
      : undefined,
    ...(state.heroHp !== undefined ? { heroHp: state.heroHp, ...(state.heroMaxHp !== undefined ? { heroMaxHp: state.heroMaxHp } : {}) } : {}),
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
  configSchema: tacticalSchema,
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
    const elements: TacticalElement[] = ['fire', 'water', 'air', 'earth'];
    for (const spell of config.spells ?? []) {
      if (!spell.id || !spell.title) errors.push('spell id/title is required');
      if (!(spell.range >= 0)) errors.push(`spell ${spell.id}: range must be >= 0`);
      if (spell.turns !== undefined && spell.turns < 1) errors.push(`spell ${spell.id}: turns must be >= 1`);
      if (spell.element && !elements.includes(spell.element)) errors.push(`spell ${spell.id}: unknown element ${spell.element}`);
    }
    if (config.hero) {
      if (config.hero.hp !== undefined && config.hero.hp < 0) errors.push('hero.hp must be >= 0');
      if (config.hero.maxHp !== undefined && config.hero.maxHp < 1) errors.push('hero.maxHp must be >= 1');
      for (const element of elements) {
        const armor = config.hero.armor?.[element];
        if (armor !== undefined && armor < 0) errors.push(`hero.armor.${element} must be >= 0`);
      }
    }
    if (config.enemy) {
      if (config.enemy.hp !== undefined && config.enemy.hp < 1) errors.push('enemy.hp must be >= 1');
      if (config.enemy.attack !== undefined && config.enemy.attack < 0) errors.push('enemy.attack must be >= 0');
      if (config.enemy.attackRange !== undefined && config.enemy.attackRange < 0) errors.push('enemy.attackRange must be >= 0');
      if (config.enemy.element && !elements.includes(config.enemy.element)) errors.push(`enemy.element: unknown element ${config.enemy.element}`);
      for (const element of elements) {
        const resistance = config.enemy.resistances?.[element];
        if (resistance !== undefined && (resistance < 0 || resistance > 1)) {
          errors.push(`enemy.resistances.${element} must be between 0 and 1`);
        }
      }
    }
    return errors;
  },

  createState(config, ctx) {
    return normalise(config, ctx);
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
      ...(typeof source.heroHp === 'number' ? { heroHp: source.heroHp } : {}),
      ...(typeof source.heroMaxHp === 'number' ? { heroMaxHp: source.heroMaxHp } : {}),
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

  reduce(state, event, ctx): PluginResult<TacticalState> {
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
        const nextState: TacticalState = {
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
        };
        return state.config.spellEndsTurn
          ? finishTurn(nextState, ctx)
          : { state: nextState, effects: [], status: 'active' };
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

      const baseDamage = spell?.damage ?? 0;
      if (enemy && target && enemy.q === target.q && enemy.r === target.r && baseDamage > 0) {
        const resistance = enemyResistance(state, spell?.element);
        const damage = Math.max(0, Math.floor(baseDamage * resistance));
        if (damage <= 0) {
          enemyLog = `${enemy.name}: иммунитет к стихии ${spell?.element ?? '—'}.`;
        } else {
          const hp = Math.max(0, enemy.hp - damage);
          const resistanceNote = resistance < 1 ? ' Сопротивление: половина урона.' : '';
          if (hp <= 0) {
            corpses = [...corpses, { q: enemy.q, r: enemy.r }];
            enemyLog = `${enemy.name} повержен. Тело осталось на клетке.${resistanceNote}`;
            enemy = undefined;
          } else {
            enemy = { ...enemy, hp };
            enemyLog = `${enemy.name} получает ${damage} урона. Осталось ${hp}/${enemy.maxHp}.${resistanceNote}`;
          }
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

      const nextState: TacticalState = {
        ...state,
        phase: 'move',
        selectedSpellId: undefined,
        activeSpellId: undefined,
        castTarget: undefined,
        walls,
        enemy,
        corpses,
        log: [...state.log, enemyLog ?? wallLog ?? 'Заклинание достигло цели.'],
      };
      const victory = Boolean(state.enemy) && !enemy && state.config.winScene;
      const effects: PluginResult<TacticalState>['effects'] = victory
        ? [{ type: 'goto', scene: state.config.winScene! }]
        : [];
      if (victory) {
        return {
          state: { ...nextState, finished: true },
          effects,
          status: 'completed',
          outcome: { result: 'victory' },
        };
      }
      return state.config.spellEndsTurn
        ? finishTurn(nextState, ctx)
        : { state: nextState, effects: [], status: 'active' };
    }

    if (event.type === 'end-turn' && state.phase === 'move') {
      return finishTurn(state, ctx);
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
