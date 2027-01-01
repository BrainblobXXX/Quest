import { rollFormula } from '../../../rng';
import type { MechanicPlugin, PluginResult } from '../../../core/plugin';
import zombieCombatSchema from './zombie-combat.schema.json';
import type { CoreEffect } from '../../../core/types';
import type { CoreActivityAction, CoreCombatNode, CoreViewNode, CoreViewModel } from '../../../core/view';
import { CORE_TIMING } from '../../../core/timing';

export type ZombieWeapon = {
  id: string;
  title: string;
  damage: string;
  icon?: string;
  ammo?: string;
};

export type ZombieCombatConfig = {
  enemy: {
    name: string;
    count: number;
    attack: number;
    health?: number;
    armor?: number;
    boss?: boolean;
  };
  win: string;
  lose?: string;
  weapons?: ZombieWeapon[];
  allowedWeapons?: string[];
  staminaCounter?: string;
  /** Снять Выносливость на значение этого счётчика при старте боя. */
  staminaPenaltyCounter?: string;
  maxStamina?: number;
  threshold?: number;
  bonusDamage?: number;
  enemyAsset?: string;
  encounterId?: string;
  enemyCountCounter?: string;
  allies?: { id?: string; name: string; damage: string; weapon?: string; weaponTitle?: string; weaponIcon?: string }[];
  enemyAttackRoll?: string;
  /** Множитель ответного урона после броска (например, 1d6×2). */
  enemyAttackMultiplier?: number;
  initialStamina?: number;
  /** Предбой как режим того же плагина. */
  prebattleOnly?: boolean;
  prebattle?: ZombiePrebattleConfig;
  damageModifierFlag?: string;
  damageModifier?: number;
  /** Предмет, который можно бросить в бою (в аркаде — grenade). */
  grenadeItem?: string;
  /** Формула урона гранаты (по умолчанию 2d6+1). */
  grenadeDamage?: string;
  /** Расход одной коробки патронов при старте боя с оружием. */
  consumeAmmo?: boolean;
  /** Граната — дополнительное действие: не тратит ход и не вызывает ответ врага. */
  grenadeFreeAction?: boolean;
  /** Автоматически использовать аптечку при достижении 0 Выносливости. */
  autoMedkit?: boolean;
};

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
  nextScene?: string;
  autoStartEffect?: boolean;
};

export type ZombiePrebattleState = {
  config: ZombiePrebattleConfig;
  phase: 'ready' | 'rolling' | 'animation' | 'result' | 'done';
  result?: { rolls: number[]; bonus: number; total: number; text: string };
  remaining?: number;
  hasItem: boolean;
  useItem: boolean;
  log: string[];
};

export type ZombieCombatState = {
  config: ZombieCombatConfig;
  stamina: number;
  maxStamina: number;
  enemyCount: number;
  initialEnemyCount: number;
  enemyHealth?: number;
  maxEnemyHealth?: number;
  round: number;
  log: string[];
  done: boolean;
  restoreStamina: number;
  animationState: 'passive' | 'attack';
  phase: 'prebattle' | 'loadout' | 'fight' | 'rolling' | 'enemy' | 'dying' | 'victory' | 'defeat';
  prebattle?: ZombiePrebattleState;
  hasMedkit?: boolean;
  /** сколько аптечек осталось в бою */
  medkits?: number;
  autoMedkit?: boolean;
  lastRoll?: { faces: number[]; total: number; label: string; formula?: string };
  lastEnemyRoll?: { faces: number[]; total: number; label: string; formula?: string };
  lastAllyRolls?: { name: string; faces: number[]; total: number; formula?: string; weapon?: string; weaponIcon?: string }[];
  lastSound?: { id: string; src: string };
  lastEnemySound?: { id: string; src: string };
  lastEnemyAttack?: boolean;
  damageModifier: number;
  lastWeaponTitle?: string;
  /** Какой тип атаки был последним: нужен для анимации гранаты. */
  lastAttackKind?: 'weapon' | 'grenade';
  /** Сколько гранат доступно в бою (если включён grenadeItem). */
  grenades?: number;
  selectedWeaponId: string;
  usableWeaponIds: string[];
  pending?: {
    weaponTitle: string;
    playerLog: string;
    allyLogs: string[];
    enemyCountAfter: number;
    enemyHealthAfter?: number;
    playerEnemyCount?: number;
    playerEnemyHealth?: number;
    totalDamage: number;
    shouldCounter: boolean;
    enemyLog?: string;
    counterStamina?: number;
    lastEnemyRoll?: { faces: number[]; total: number; label: string; formula?: string };
    lastEnemySound?: { id: string; src: string };
  };
};

function defaultWeapons(): ZombieWeapon[] {
  return [
    { id: 'fists', title: 'Кулаки', damage: '1d6-3' },
    { id: 'penknife', title: 'Перочинный ножик', damage: '1d6-2' },
    { id: 'baseball_bat', title: 'Бейсбольная бита', damage: '1d6' },
    { id: 'axe', title: 'Топор', damage: '1d6' },
    { id: 'crowbar', title: 'Лом', damage: '1d6' },
    { id: 'sword', title: 'Меч', damage: '1d6' },
    { id: 'pistol', title: 'Пистолет', damage: '1d6+2' },
    { id: 'shotgun', title: 'Дробовик', damage: '1d6+5' },
    { id: 'sawed_off', title: 'Обрез', damage: '1d6+4' },
    { id: 'submachine', title: 'Пистолет-пулемёт', damage: '2d6+5' },
    { id: 'chainsaw', title: 'Бензопила', damage: '2d6+3' },
  ];
}

function isUsableWeapon(state: ZombieCombatState, id: string): boolean {
  const ids = state.usableWeaponIds
    ?? (state.config.weapons ?? defaultWeapons()).map((weapon) => weapon.id);
  return ids.includes(id);
}

function enemySoundFile(name: string): string | null {
  const lower = name.toLowerCase();
  if (lower.includes('конг')) return 'kong-zombie.mp3';
  if (lower.includes('юрр')) return 'yurr.mp3';
  if (lower.includes('с оружием') || lower.includes('топор')) return 'zombie-axe.mp3';
  if (lower.includes('собак')) return 'dog.mp3';
  if (lower.includes('крыс')) return 'rat.mp3';
  if (lower.includes('зомби')) return 'zombies.mp3';
  return null;
}

const WEAPON_SOUNDS: Record<string, string> = {
  fists: 'fists.mp3',
  penknife: 'knife.mp3',
  baseball_bat: 'bat.mp3',
  axe: 'bat.mp3',
  sword: 'sword.mp3',
  chainsaw: 'chainsaw.mp3',
  crowbar: 'crowbar.mp3',
  pistol: 'pistol.mp3',
  sawed_off: 'shotgun.mp3',
  shotgun: 'shotgun.mp3',
  submachine: 'sub-machine.mp3',
};

const PREBATTLE_FRAME_FALLBACK: Record<string, string[]> = {
  grenade: [1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/throw/grenade-0${n}.webp`),
  browning: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `assets/effects/browning/machinegun-${String(n).padStart(2, '0')}.webp`),
};

const GRENADE_ACTION_FRAMES: string[] = [
  ...PREBATTLE_FRAME_FALLBACK.grenade,
  ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/explosion/explosion-0${n}.webp`),
];

function createPrebattleState(
  config: ZombiePrebattleConfig,
  ctx: Parameters<NonNullable<MechanicPlugin['createState']>>[1],
): ZombiePrebattleState {
  return {
    config,
    phase: config.autoStartEffect
      ? (config.preDamage ? 'rolling' : 'animation')
      : 'ready',
    ...(config.preDamage ? { result: rollFormula(config.preDamage, ctx.rng) } : {}),
    remaining: config.enemyCount,
    hasItem: !config.preDamageItem || (ctx.items[config.preDamageItem]?.count ?? 0) > 0,
    useItem: false,
    log: [],
  };
}

function medkitCount(state: ZombieCombatState): number {
  return state.medkits ?? (state.hasMedkit ? 1 : 0);
}

function grenadeCount(state: ZombieCombatState): number {
  return state.grenades ?? 0;
}

function prebattleApplies(state: ZombiePrebattleState): boolean {
  return Boolean(state.config.preDamage && (state.useItem || !state.config.preDamageOptional));
}

function prebattleViewModel(state: ZombiePrebattleState): CoreViewModel {
  const config = state.config;
  const remaining = state.remaining ?? config.enemyCount ?? 0;
  const frames = config.preDamageFrames ?? (config.preDamageKind ? PREBATTLE_FRAME_FALLBACK[config.preDamageKind] : []);
  const isBrowning = config.preDamageKind === 'browning';
  const isGrenade = config.preDamageKind === 'grenade';
  const effectLabel = isBrowning ? 'БРАУНИНГ' : isGrenade ? 'ГРАНАТА' : 'ПОДГОТОВКА';
  const weaponTitle = config.preDamageItem ? 'ГРАНАТА' : isBrowning ? 'БРАУНИНГ' : 'ПОДГОТОВКА';
  const weaponIcon = config.preDamageItem
    ? 'assets/items/grenade.webp'
    : isBrowning
      ? 'assets/weapons/submachine.webp'
      : undefined;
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
  } else if (state.phase === 'result') {
    actions.push({ id: 'finish', label: 'A. ПРОДОЛЖИТЬ', tone: 'primary' });
  }

  const phase: CoreCombatNode['phase'] = state.phase === 'rolling'
    ? 'rolling'
    : state.phase === 'animation'
      ? 'enemy'
      : state.phase === 'result'
        ? (remaining <= 0 ? 'victory' : 'fight')
        : 'fight';

  const node: CoreCombatNode = {
    type: 'combat',
    id: 'combat-prebattle',
    prebattle: true,
    phase,
    round: 1,
    stamina: config.initialStamina ?? 20,
    maxStamina: Math.max(config.initialStamina ?? 20, 20),
    enemy: {
      name: config.enemyName ?? 'ПРОТИВНИК',
      count: remaining,
      initialCount: config.enemyCount ?? remaining,
    },
    weapons: [{
      id: config.preDamageKind ?? 'prebattle',
      title: weaponTitle,
      damage: config.preDamage ?? '',
      ...(weaponIcon ? { icon: weaponIcon } : {}),
    }],
    playerWeapon: weaponTitle,
    selectedWeaponId: config.preDamageKind ?? 'prebattle',
    ...(config.enemyAsset ? { enemyAsset: config.enemyAsset } : {}),
    ...(frames.length ? { effectFrames: frames, effectLabel } : {}),
    ...(state.result && state.phase === 'rolling' ? {
      lastRoll: {
        faces: state.result.rolls,
        total: state.result.total,
        label: 'УРОН',
        formula: config.preDamage,
      },
    } : {}),
    ...(isBrowning || isGrenade ? {
      playerSound: {
        id: `prebattle-${config.preDamageKind}-${state.phase}`,
        src: isBrowning ? 'assets/sounds/effects/machinegun.mp3' : 'assets/sounds/effects/grenade-throw.mp3',
      },
    } : {}),
    log: state.log,
    ...(actions.length ? { actions } : {}),
    ...(state.phase === 'rolling' ? { autoAction: 'animate', autoDelay: CORE_TIMING.roll + CORE_TIMING.resultHold + 250 } : {}),
    ...(state.phase === 'animation' ? { autoAction: 'resolve', autoDelay: 3200 } : {}),
    ...(state.phase === 'result' ? {
      nextEnemyCount: remaining,
    } : {}),
  };

  return { title: 'ПЕРЕД БОЕМ', presentation: 'combat', body: [node] };
}

function reducePrebattle(
  state: ZombieCombatState,
  prebattle: ZombiePrebattleState,
  event: PluginResult<ZombieCombatState> extends never ? never : Parameters<MechanicPlugin['reduce']>[1],
  ctx: Parameters<MechanicPlugin['reduce']>[2],
): PluginResult<ZombieCombatState> {
  if (prebattle.phase === 'ready' && (event.type === 'use' || event.type === 'skip')) {
    if (event.type === 'use' && prebattle.config.preDamageItem && !prebattle.hasItem) {
      return { state, effects: [], status: 'active' };
    }
    const useItem = event.type === 'use';
    const applies = Boolean(prebattle.config.preDamage && (useItem || !prebattle.config.preDamageOptional));
    return {
      state: {
        ...state,
        prebattle: {
          ...prebattle,
          useItem,
          phase: applies
            ? 'rolling'
            : prebattle.config.preStamina
              ? 'animation'
              : 'result',
          log: [...prebattle.log, useItem ? 'ПОДГОТОВКА: эффект.' : 'БЕЗ ЭФФЕКТА.'],
        },
      },
      effects: [],
      status: 'active',
    };
  }

  if (prebattle.phase === 'rolling' && event.type === 'animate') {
    return { state: { ...state, prebattle: { ...prebattle, phase: 'animation' } }, effects: [], status: 'active' };
  }

  if (prebattle.phase === 'animation' && event.type === 'resolve') {
    const config = prebattle.config;
    const effects: CoreEffect[] = [];
    let enemyCount = config.enemyCount ?? 0;
    const before = enemyCount;
    if (prebattle.useItem && config.preDamageItem) {
      effects.push({ type: 'add_item', id: config.preDamageItem, count: -1 });
    }
    if (prebattleApplies(prebattle)) {
      const rolled = prebattle.result ?? rollFormula(config.preDamage!, ctx.rng);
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
    return {
      state: { ...state, prebattle: { ...prebattle, phase: 'result', remaining: enemyCount } },
      effects,
      status: 'active',
    };
  }

  if (prebattle.phase === 'result' && event.type === 'finish') {
    return {
      state: {
        ...state,
        prebattle: { ...prebattle, phase: 'done' },
        ...(prebattle.config.nextScene ? {} : { phase: state.phase }),
      },
      effects: prebattle.config.nextScene ? [{ type: 'goto', scene: prebattle.config.nextScene }] : [],
      status: 'completed',
    };
  }

  return { state, effects: [], status: 'active' };
}

export const zombieCombatPlugin: MechanicPlugin<ZombieCombatState, ZombieCombatConfig> = {
  configSchema: zombieCombatSchema,
  manifest: {
    id: 'zombie-combat',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'combat',
    ui: { startLabel: 'НАЧАТЬ БОЙ' },
    capabilities: ['assets', 'audio'],
  },

  validate(config) {
    const errors: string[] = [];
    if (config.prebattleOnly) {
      if (!config.prebattle) errors.push('prebattle config is required in prebattleOnly mode');
      return errors;
    }
    if (!config.enemy?.name) errors.push('enemy.name is required');
    if (!config.enemy?.count || config.enemy.count < 1) errors.push('enemy.count must be >= 1');
    if (!config.win) errors.push('win is required');
    return errors;
  },

  createState(config, ctx) {
    const prebattleConfig = config.prebattleOnly ? config.prebattle : undefined;
    const prebattle = prebattleConfig ? createPrebattleState(prebattleConfig, ctx) : undefined;
    const rawStamina = ctx.counters[config.staminaCounter ?? 'stamina'] ?? 20;
    const penalty = config.staminaPenaltyCounter
      ? Math.max(0, ctx.counters[config.staminaPenaltyCounter] ?? 0)
      : 0;
    const baseStamina = Math.max(0, rawStamina - penalty);
    const restoreStamina = ctx.initialCounters[config.staminaCounter ?? 'stamina'] ?? rawStamina;
    const medkits = ctx.items.medkit?.count ?? 0;
    const hasMedkit = medkits > 0;
    const autoMedkit = config.autoMedkit !== false && baseStamina <= 0 && hasMedkit;
    const stamina = autoMedkit ? Math.max(1, restoreStamina) : baseStamina;
    const encounterEnemies = config.encounterId ? ctx.encounters[config.encounterId]?.count : undefined;
    const counterEnemies = config.enemyCountCounter ? ctx.counters[config.enemyCountCounter] : undefined;
    const enemyCount = encounterEnemies !== undefined
      ? Math.max(0, encounterEnemies)
      : counterEnemies !== undefined ? Math.max(0, counterEnemies) : (config.enemy?.count ?? prebattleConfig?.enemyCount ?? 0);
    const weaponList = config.weapons ?? defaultWeapons();
    const usableWeaponIds = weaponList
      .filter((weapon) => weapon.id === 'fists'
        || ((ctx.items[weapon.id]?.count ?? 0) > 0
          && (!weapon.ammo || (ctx.items[weapon.ammo]?.count ?? 0) > 0)))
      .map((weapon) => weapon.id);
    const selectedWeapon = weaponList.find((weapon) => weapon.id === usableWeaponIds[0]) ?? weaponList[0];
    return {
      config,
      stamina,
      maxStamina: config.maxStamina ?? Math.max(baseStamina, 20),
      enemyCount,
      initialEnemyCount: enemyCount,
      ...(config.enemy?.health !== undefined ? { enemyHealth: config.enemy.health, maxEnemyHealth: config.enemy.health } : {}),
      ...(config.grenadeItem ? { grenades: ctx.items[config.grenadeItem]?.count ?? 0 } : {}),
      round: 1,
      log: [
        `${config.enemy?.name ?? prebattleConfig?.enemyName ?? 'ПРОТИВНИК'}: ${enemyCount}.`,
        ],
      done: false,
      restoreStamina,
      animationState: 'passive',
      phase: prebattle ? 'prebattle' : baseStamina <= 0 && (config.autoMedkit === false || !hasMedkit) ? 'defeat' : 'loadout',
      ...(prebattle ? { prebattle } : {}),
      autoMedkit,
      hasMedkit,
      damageModifier: config.damageModifierFlag && (ctx.flags?.[config.damageModifierFlag] ?? false) ? (config.damageModifier ?? 0) : 0,
      ...((config.weapons ?? defaultWeapons())[0] ? { lastWeaponTitle: (config.weapons ?? defaultWeapons())[0].title } : {}),
      selectedWeaponId: selectedWeapon?.id ?? 'fists',
      usableWeaponIds,
    };
  },

  migrate(state: unknown): ZombieCombatState {
    const old = (state ?? {}) as Partial<ZombieCombatState>;
    const config = (old.config ?? { enemy: { name: 'Противник', count: 1, attack: 1 }, win: '__end' }) as ZombieCombatConfig;
    const weapons = config.weapons ?? defaultWeapons();
    const usableWeaponIds = old.usableWeaponIds ?? weapons.map((weapon) => weapon.id);
    const stuck = (old.phase === 'rolling' || old.phase === 'enemy') && !old.pending;
    const prebattle = old.prebattle;
    const phase = old.phase === 'prebattle' && !prebattle
      ? 'loadout'
      : stuck
        ? 'fight'
        : old.phase ?? 'loadout';
    return {
      config,
      stamina: old.stamina ?? 20,
      maxStamina: old.maxStamina ?? 20,
      enemyCount: old.enemyCount ?? config.enemy.count,
      initialEnemyCount: old.initialEnemyCount ?? config.enemy.count,
      ...(old.enemyHealth !== undefined ? { enemyHealth: old.enemyHealth } : {}),
      ...(old.maxEnemyHealth !== undefined ? { maxEnemyHealth: old.maxEnemyHealth } : {}),
      round: old.round ?? 1,
      done: old.done ?? false,
      restoreStamina: old.restoreStamina ?? old.maxStamina ?? 20,
      animationState: old.animationState ?? 'passive',
      ...(prebattle ? { prebattle } : {}),
      phase,
      log: old.log ?? [],
      usableWeaponIds,
      selectedWeaponId: old.selectedWeaponId ?? usableWeaponIds[0] ?? 'fists',
      damageModifier: old.damageModifier ?? 0,
      ...(old.lastRoll ? { lastRoll: old.lastRoll } : {}),
      ...(old.lastEnemyRoll ? { lastEnemyRoll: old.lastEnemyRoll } : {}),
      ...(old.lastAllyRolls ? { lastAllyRolls: old.lastAllyRolls } : {}),
      ...(old.lastSound ? { lastSound: old.lastSound } : {}),
      ...(old.lastEnemySound ? { lastEnemySound: old.lastEnemySound } : {}),
      ...(old.lastEnemyAttack !== undefined ? { lastEnemyAttack: old.lastEnemyAttack } : {}),
      ...(old.pending ? { pending: old.pending } : {}),
      ...(old.lastWeaponTitle ? { lastWeaponTitle: old.lastWeaponTitle } : {}),
      ...(old.lastAttackKind ? { lastAttackKind: old.lastAttackKind } : {}),
      ...(old.grenades !== undefined ? { grenades: old.grenades } : {}),
      ...(old.hasMedkit !== undefined ? { hasMedkit: old.hasMedkit } : {}),
      ...(old.medkits !== undefined
        ? { medkits: old.medkits }
        : old.hasMedkit !== undefined
          ? { medkits: old.hasMedkit ? 1 : 0 }
          : {}),
      ...(old.autoMedkit !== undefined ? { autoMedkit: old.autoMedkit } : {}),
    };
  },

  view(state): CoreViewModel {
    if (state.phase === 'prebattle' && state.prebattle) return prebattleViewModel(state.prebattle);
    const config = state.config;
    // Защита для старых сохранений: 0 HP на выборе оружия — это поражение,
    // даже если phase остался loadout. С аптечкой оставляем loadout.
    const phase = (state.stamina <= 0 && state.phase === 'loadout' && !state.hasMedkit ? 'defeat' : state.phase) as CoreCombatNode['phase'];
    const allowed = config.allowedWeapons;
    const usableWeaponIds = state.usableWeaponIds ?? (config.weapons ?? defaultWeapons()).map((weapon) => weapon.id);
    const weapons = (config.weapons ?? defaultWeapons())
      .filter((weapon) => usableWeaponIds.includes(weapon.id))
      .filter((weapon) => !allowed || allowed.includes(weapon.id));
    const notes: string[] = [];
    if (allowed?.length === 1 && allowed[0] === 'fists') notes.push('В ЭТОМ БОЮ ТОЛЬКО ГОЛЫЕ РУКИ.');
    else if (allowed) {
      const denied = (config.weapons ?? defaultWeapons())
        .filter((weapon) => !allowed.includes(weapon.id))
        .map((weapon) => weapon.title);
      if (denied.length) notes.push(`НЕДОСТУПНО В ЭТОМ БОЮ: ${denied.join(', ')}.`);
    }
    if (weapons.length <= 1) notes.push('ОРУЖИЯ НЕТ — ТОЛЬКО КУЛАКИ.');
    const actions: import('../../../core/view').CoreActivityAction[] = [];
    if (phase === 'loadout') {
      weapons.forEach((weapon, index) => {
        actions.push({
          id: `select:${weapon.id}`,
          label: `${String.fromCharCode(65 + index)}. ${weapon.title.toUpperCase()} · ${weapon.damage}`,
          ...(weapon.icon ? { icon: weapon.icon } : {}),
          tone: state.selectedWeaponId === weapon.id ? 'primary' : 'secondary',
        });
      });
      actions.push({ id: 'start', label: `${String.fromCharCode(65 + weapons.length)}. НАЧАТЬ БОЙ`, tone: 'primary' });
    } else if (phase === 'fight') {
      let actionIndex = 0;
      const addFightAction = (id: string, text: string, tone: 'primary' | 'secondary' | 'danger', icon?: string) => {
        actions.push({ id, label: `${String.fromCharCode(65 + actionIndex)}. ${text}`, tone, ...(icon ? { icon } : {}) });
        actionIndex += 1;
      };
      addFightAction('attack', 'АТАКОВАТЬ', 'primary');
      if (medkitCount(state) > 0 && state.stamina < state.restoreStamina) {
        addFightAction('use:medkit', 'АПТЕЧКА', 'secondary');
      }
      if (state.config.grenadeItem && grenadeCount(state) > 0) {
        addFightAction('use:grenade', 'КИНУТЬ ГРАНАТУ', 'secondary', 'assets/items/grenade.webp');
      }
      addFightAction('loadout', 'СМЕНИТЬ ОРУЖИЕ', 'secondary');
    } else if (phase === 'victory' || phase === 'defeat') {
      actions.push({ id: 'finish', label: 'A. ПРОДОЛЖИТЬ', tone: 'primary' });
    }
    const combat: CoreViewNode = {
      type: 'combat',
      // стабильный id: React не должен перемонтировать бой при смене фазы
      id: 'combat',
      phase: phase,
      round: state.round,
      stamina: state.stamina,
      maxStamina: state.maxStamina,
      enemy: {
        name: config.enemy.name,
        count: state.enemyCount,
        initialCount: state.initialEnemyCount,
        ...(config.enemy.health !== undefined ? { health: state.enemyHealth ?? config.enemy.health } : {}),
        ...(config.enemy.armor !== undefined ? { armor: config.enemy.armor } : {}),
        ...(config.enemy.boss ? { boss: true } : {}),
      },
      weapons: weapons.map((weapon) => ({ ...weapon, sound: WEAPON_SOUNDS[weapon.id] ?? 'fists.mp3' })),
      ...(state.lastAttackKind === 'grenade' && (state.phase === 'rolling' || state.phase === 'enemy' || state.phase === 'dying')
        ? { effectFrames: GRENADE_ACTION_FRAMES, effectLabel: 'ГРАНАТА', playerWeapon: 'ГРАНАТА' }
        : state.lastWeaponTitle ? { playerWeapon: state.lastWeaponTitle } : {}),
      selectedWeaponId: state.selectedWeaponId,
      ...(notes.length ? { notes } : {}),
      ...(config.threshold !== undefined ? { threshold: config.threshold } : {}),
      ...(config.bonusDamage ? { bonusDamage: config.bonusDamage } : {}),
      ...(config.allies?.length ? { allies: config.allies } : {}),
      ...(state.lastAllyRolls?.length ? { allyRolls: state.lastAllyRolls } : {}),
      log: state.log,
      ...(medkitCount(state) > 0 && state.stamina < state.restoreStamina ? { canMedkit: true } : {}),
      ...(config.enemyAsset ? { enemyAsset: config.enemyAsset } : {}),
      ...(state.pending ? { nextEnemyCount: state.pending.enemyCountAfter } : {}),
      ...(state.pending?.enemyHealthAfter !== undefined ? { nextEnemyHealth: state.pending.enemyHealthAfter } : {}),
      ...(state.pending?.playerEnemyCount !== undefined ? { playerEnemyCount: state.pending.playerEnemyCount } : {}),
      ...(state.pending?.playerEnemyHealth !== undefined ? { playerEnemyHealth: state.pending.playerEnemyHealth } : {}),
      ...(state.lastSound ? { playerSound: { ...state.lastSound, src: state.lastSound.src.startsWith('assets/') ? state.lastSound.src : `assets/sounds/weapons/${state.lastSound.src}` } } : {}),
      ...(state.lastEnemySound ? { enemySound: { ...state.lastEnemySound, src: `assets/sounds/enemies/${state.lastEnemySound.src}` } } : {}),
      ...(enemySoundFile(config.enemy.name) ? { enemySoundFile: enemySoundFile(config.enemy.name)! } : {}),
      ...(state.lastRoll ? { lastRoll: state.lastRoll } : {}),
      ...(state.lastEnemyRoll ? { lastEnemyRoll: state.lastEnemyRoll } : {}),
      ...(state.lastEnemyAttack ? { enemyAttack: true } : {}),
      ...(actions.length ? { actions } : {}),
      ...(phase === 'rolling' ? {
        autoAction: 'attack:resolve',
        autoDelay: (state.lastAttackKind === 'grenade'
          ? CORE_TIMING.roll + CORE_TIMING.resultHold + CORE_TIMING.effect + CORE_TIMING.effectImpact + 300
          : CORE_TIMING.resolve) + (state.config.allies?.length ?? 0) * CORE_TIMING.ally,
      } : {}),
      ...(phase === 'enemy' ? { autoAction: 'attack:enemy', autoDelay: CORE_TIMING.attack } : {}),
      ...(phase === 'dying' ? { autoAction: 'victory:done', autoDelay: CORE_TIMING.victory } : {}),
    };
    return {
      presentation: 'combat',
      title: phase === 'loadout' ? 'ВЫБОР ОРУЖИЯ' : phase === 'victory' || phase === 'dying' ? 'ПОБЕДА' : phase === 'defeat' ? 'ПОРАЖЕНИЕ' : 'БОЙ',
      body: [combat],
    };
  },

  reduce(state, event, ctx): PluginResult<ZombieCombatState> {
    if (state.phase === 'prebattle' && state.prebattle) return reducePrebattle(state, state.prebattle, event, ctx);
    if (state.phase === 'loadout') {
      if (event.type.startsWith('select:')) {
        const id = event.type.slice('select:'.length);
        const allowed = state.config.allowedWeapons;
        const weapon = (state.config.weapons ?? defaultWeapons()).find((item) => item.id === id);
        if (!weapon || !isUsableWeapon(state, id) || (allowed && !allowed.includes(id))) return { state, effects: [], status: 'active' };
        return { state: { ...state, selectedWeaponId: id }, effects: [], status: 'active' };
      }
      if (event.type === 'start') {
        const weapon = (state.config.weapons ?? defaultWeapons()).find((item) => item.id === state.selectedWeaponId);
        const ammoId = state.config.consumeAmmo ? weapon?.ammo : undefined;
        const ammoCount = ammoId ? ctx.items[ammoId]?.count ?? 0 : 0;
        if (ammoId && ammoCount <= 0) {
          const soldOut = `ПАТРОНЫ: для ${weapon?.title ?? 'оружия'} больше нет подходящих патронов.`;
          return {
            state: { ...state, log: [...state.log, soldOut] },
            effects: [],
            status: 'active',
          };
        }
        const autoEffects: CoreEffect[] = state.autoMedkit
          ? [
              { type: 'add_item', id: 'medkit', count: -1 },
              { type: 'log', text: `АПТЕЧКА: Выносливость восстановлена до ${state.stamina}.` },
            ]
          : [];
        const ammoEffects: CoreEffect[] = ammoId
          ? [
              { type: 'add_item', id: ammoId, count: -1 },
              { type: 'log', text: `ПАТРОНЫ: ${weapon?.title ?? 'оружие'} — израсходована коробка.` },
            ]
          : [];
        return {
          state: {
            ...state,
            phase: 'fight',
            autoMedkit: false,
            medkits: Math.max(0, (ctx.items.medkit?.count ?? 0) - (state.autoMedkit ? 1 : 0)),
            hasMedkit: (ctx.items.medkit?.count ?? 0) - (state.autoMedkit ? 1 : 0) > 0,
            ...(weapon ? { lastWeaponTitle: weapon.title } : {}),
            ...(ammoId ? { log: [...state.log, `ПАТРОНЫ: ${weapon?.title ?? 'оружие'} — израсходована коробка.`] } : {}),
          },
          effects: [
            ...autoEffects,
            ...ammoEffects,
            { type: 'set_counter', id: state.config.staminaCounter ?? 'stamina', value: state.stamina },
            { type: 'log', text: `ОРУЖИЕ: ${weapon?.title ?? 'Кулаки'}.` },
          ],
          status: 'active',
        };
      }
      return { state, effects: [], status: 'active' };
    }
    if (state.phase === 'fight' && event.type === 'loadout') {
      return { state: { ...state, phase: 'loadout' }, effects: [], status: 'active' };
    }
    if (state.phase === 'dying') {
      if (event.type !== 'victory:done') return { state, effects: [], status: 'active' };
      return {
        state: { ...state, phase: 'victory', lastAttackKind: undefined },
        effects: [],
        status: 'active',
        outcome: { result: 'victory' },
      };
    }
    if (state.phase === 'victory' || state.phase === 'defeat') {
      if (event.type !== 'finish') return { state, effects: [], status: 'active' };
      const target = state.phase === 'victory' ? state.config.win : state.config.lose;
      return {
        state,
        effects: target ? [{ type: 'goto', scene: target }] : [],
        status: target ? 'completed' : 'active',
        outcome: { result: state.phase },
      };
    }
    if (event.type === 'use:medkit') {
      const medkits = medkitCount(state);
      if (state.phase !== 'fight' || medkits <= 0 || state.stamina >= state.restoreStamina) {
        return { state, effects: [], status: 'active' };
      }
      const nextStamina = Math.min(state.maxStamina, state.restoreStamina);
      return {
        state: { ...state, stamina: nextStamina, medkits: medkits - 1, hasMedkit: medkits > 1, log: [...state.log, 'АПТЕЧКА: Выносливость восстановлена.'] },
        effects: [
          { type: 'add_item', id: 'medkit', count: -1 },
          { type: 'set_counter', id: state.config.staminaCounter ?? 'stamina', value: nextStamina },
          { type: 'log', text: 'АПТЕЧКА: Выносливость восстановлена.' },
        ],
        status: 'active',
      };
    }

    // Фаза 1 → 2: кубик уже брошен, применяем урон игрока.
    if (state.phase === 'rolling' && event.type === 'attack:resolve') {
      const pending = state.pending;
      if (!pending) return { state, effects: [], status: 'active' };
      const log = state.log;
      const effects: CoreEffect[] = [];
      if (state.damageModifier !== 0 && state.config.damageModifierFlag) {
        effects.push({ type: 'set_flag', id: state.config.damageModifierFlag, value: false });
      }
      const freeGrenade = state.lastAttackKind === 'grenade' && state.config.grenadeFreeAction === true;
      if (!pending.shouldCounter) {
        return {
          state: {
            ...state,
            enemyCount: 0,
            ...(state.enemyHealth !== undefined ? { enemyHealth: 0 } : {}),
            phase: 'dying',
            round: freeGrenade ? state.round : state.round + 1,
            log,
            pending: undefined,
            damageModifier: 0,
            done: true,
          },
          effects,
          status: 'active',
          outcome: { result: 'victory' },
        };
      }
      if (freeGrenade) {
        return {
          state: {
            ...state,
            enemyCount: pending.enemyCountAfter,
            ...(pending.enemyHealthAfter !== undefined ? { enemyHealth: pending.enemyHealthAfter } : {}),
            phase: 'fight',
            log,
            pending: undefined,
            damageModifier: 0,
            lastEnemyRoll: undefined,
            lastEnemySound: undefined,
            lastEnemyAttack: false,
            lastAttackKind: undefined,
          },
          effects,
          status: 'active',
        };
      }
      return {
        state: {
          ...state,
          enemyCount: pending.enemyCountAfter,
          ...(pending.enemyHealthAfter !== undefined ? { enemyHealth: pending.enemyHealthAfter } : {}),
          phase: 'enemy',
          log,
          pending,
          damageModifier: 0,
          lastEnemyRoll: pending.lastEnemyRoll,
          lastEnemySound: pending.lastEnemySound,
          lastEnemyAttack: true,
        },
        effects,
        status: 'active',
      };
    }

    // Фаза 3: ответ врага уже показан, фиксируем Выносливость.
    if (state.phase === 'enemy' && event.type === 'attack:enemy') {
      const pending = state.pending;
      if (!pending) return { state, effects: [], status: 'active' };
      const rawStamina = Math.max(0, pending.counterStamina ?? state.stamina);
      const medkits = medkitCount(state);
      const autoMedkit = state.config.autoMedkit !== false && rawStamina <= 0 && medkits > 0;
      const stamina = autoMedkit ? Math.min(state.maxStamina, state.restoreStamina) : rawStamina;
      const healedLog = autoMedkit ? 'АПТЕЧКА: Выносливость восстановлена автоматически.' : '';
      const log = [
        ...(pending.enemyLog ? [...state.log, pending.enemyLog] : state.log),
        ...(healedLog ? [healedLog] : []),
      ];
      const effects: CoreEffect[] = [
        { type: 'log', text: pending.enemyLog ?? '' },
        { type: 'set_counter', id: state.config.staminaCounter ?? 'stamina', value: stamina },
        ...(autoMedkit ? [
          { type: 'add_item' as const, id: 'medkit', count: -1 },
          { type: 'log' as const, text: healedLog },
        ] : []),
      ];
      return {
        state: {
          ...state,
          stamina,
          phase: stamina <= 0 ? 'defeat' : 'fight',
          round: state.round + 1,
          log,
          pending: undefined,
          lastEnemyAttack: false,
          lastAttackKind: undefined,
          done: stamina <= 0,
          ...(autoMedkit ? { medkits: medkits - 1, hasMedkit: medkits > 1 } : {}),
        },
        effects,
        status: 'active',
        ...(stamina <= 0 ? { outcome: { result: 'defeat' } } : {}),
      };
    }

    const isGrenade = event.type === 'use:grenade';
    if (state.done || state.phase !== 'fight' || !(isGrenade || event.type === 'attack' || event.type.startsWith('attack:'))) {
      return { state, effects: [], status: state.done ? 'completed' : 'active' };
    }
    const id = isGrenade ? 'grenade' : event.type.startsWith('attack:') ? event.type.slice('attack:'.length) : state.selectedWeaponId;
    const allowed = state.config.allowedWeapons;
    if (!isGrenade && allowed && !allowed.includes(id)) return { state, effects: [], status: 'active' };
    if (isGrenade && (!state.config.grenadeItem || grenadeCount(state) <= 0)) {
      return { state, effects: [], status: 'active' };
    }
    const weapon = isGrenade
      ? { id: 'grenade', title: 'Граната', damage: state.config.grenadeDamage ?? '2d6+1' }
      : (state.config.weapons ?? defaultWeapons()).find((item) => item.id === id);
    if (!weapon || (!isGrenade && !isUsableWeapon(state, id))) return { state, effects: [], status: 'active' };

    const roll = rollFormula(weapon.damage, ctx.rng);
    const damage = Math.max(0, roll.total + state.damageModifier);
    let totalDamage = damage;
    const enemyCountAfterPlayer = Math.max(0, state.enemyCount - damage);
    let enemyCount = enemyCountAfterPlayer;
    const allyLogs: string[] = [];
    const lastAllyRolls: { name: string; faces: number[]; total: number; formula?: string; weapon?: string; weaponIcon?: string }[] = [];
    if (state.config.allies?.length) {
      for (const ally of state.config.allies) {
        const allyRoll = rollFormula(ally.damage, ctx.rng);
        enemyCount = Math.max(0, enemyCount - allyRoll.total);
        totalDamage += allyRoll.total;
        allyLogs.push(state.config.threshold !== undefined
          ? `${ally.name}: ${allyRoll.text}.`
          : `${ally.name}: ${allyRoll.text} → ${enemyCount}.`);
        lastAllyRolls.push({
          name: ally.name,
          faces: allyRoll.rolls,
          total: allyRoll.total,
          formula: ally.damage,
          ...(ally.weapon ? { weapon: ally.weapon } : {}),
          ...(ally.weaponIcon ? { weaponIcon: ally.weaponIcon } : {}),
        });
      }
    }
    const singleHealth = state.enemyCount === 1 && (state.maxEnemyHealth ?? state.config.enemy.health ?? 1) > 1;
    const armor = state.config.threshold;
    const healthBefore = state.enemyHealth ?? state.config.enemy.health ?? 1;
    const overflow = armor !== undefined ? Math.max(0, totalDamage - armor) : 0;
    // Броня поглощает первые N урона. Всё, что выше брони, снимает здоровье.
    let enemyHealthAfter = armor !== undefined
      ? Math.max(0, healthBefore - overflow)
      : singleHealth
        ? Math.max(0, healthBefore - totalDamage)
        : state.enemyHealth;
    const playerEnemyHealth = armor !== undefined
      ? healthBefore
      : singleHealth
        ? Math.max(0, healthBefore - damage)
        : state.enemyHealth !== undefined
          ? (enemyCountAfterPlayer > 0 ? state.enemyHealth : 0)
          : undefined;
    const playerEnemyCount = armor !== undefined
      ? (healthBefore > 0 ? state.enemyCount : 0)
      : singleHealth ? ((playerEnemyHealth ?? 0) > 0 ? 1 : 0) : enemyCountAfterPlayer;
    const poolEnemyCount = singleHealth ? ((enemyHealthAfter ?? 0) > 0 ? 1 : 0) : enemyCount;
    const enemyCountAfter = armor !== undefined
      ? ((enemyHealthAfter ?? 0) > 0 ? state.enemyCount : 0)
      : poolEnemyCount;
    if (armor === undefined && !singleHealth) {
      enemyHealthAfter = state.enemyHealth !== undefined
        ? (enemyCountAfter > 0 ? state.enemyHealth : 0)
        : undefined;
    }
    const shouldCounter = (enemyHealthAfter ?? 0) > 0 && enemyCountAfter > 0;
    const playerLog = state.config.threshold !== undefined
      ? `ИГРОК: ${weapon.title} · ${roll.text}.`
      : `ИГРОК: ${weapon.title} ${roll.text} → ${damage}.${singleHealth ? ` HP: ${enemyHealthAfter ?? 0}.` : ` ВРАГОВ: ${enemyCountAfter}.`}`;
    let enemyLog: string | undefined;
    let counterStamina = state.stamina;
    let lastEnemyRoll: { faces: number[]; total: number; label: string; formula?: string } | undefined;
    let lastEnemySound: { id: string; src: string } | undefined;
    if (shouldCounter) {
      const counterFactor = state.config.threshold !== undefined ? 1 : Math.max(1, enemyCountAfter);
      const attackMultiplier = Math.max(0, state.config.enemyAttackMultiplier ?? 1);
      const enemyRoll = state.config.enemyAttackRoll ? rollFormula(state.config.enemyAttackRoll, ctx.rng) : null;
      if (enemyRoll) lastEnemyRoll = { faces: enemyRoll.rolls, total: enemyRoll.total, label: 'ПРОТИВНИК', formula: state.config.enemyAttackRoll };
      const damageToPlayer = (enemyRoll ? enemyRoll.total : state.config.enemy.attack) * attackMultiplier * counterFactor;
      counterStamina = Math.max(0, state.stamina - damageToPlayer);
      const multiplierLog = attackMultiplier !== 1 ? ` × ${attackMultiplier}` : '';
      enemyLog = `ОТВЕТ: ${enemyRoll ? `${enemyRoll.text}${multiplierLog} × ${counterFactor} = ` : ''}−${damageToPlayer} ВЫНОСЛИВОСТИ.`;
      if (enemySoundFile(state.config.enemy.name)) {
        lastEnemySound = { id: `enemy-${state.round}-${state.config.enemy.name}`, src: enemySoundFile(state.config.enemy.name)! };
      }
    }
    const lastSound = isGrenade
      ? { id: `grenade-${state.round}`, src: 'assets/sounds/effects/grenade-throw.mp3' }
      : { id: `attack-${state.round}-${id}`, src: WEAPON_SOUNDS[id] ?? 'fists.mp3' };
    const allyTotal = totalDamage - damage;
    const sumLog = state.config.allies?.length
      ? `СУММА: ${damage} + ${allyTotal} = ${totalDamage}.`
      : '';
    const armorLog = armor !== undefined
      ? overflow > 0
        ? `БРОНЯ ${armor}: ${totalDamage} − ${armor} = ${overflow}. HP: ${enemyHealthAfter ?? 0}.`
        : `БРОНЯ ${armor}: ${totalDamage} — урон не прошёл. HP: ${enemyHealthAfter ?? 0}.`
      : '';
    const log = [...state.log, playerLog, ...allyLogs, ...(sumLog ? [sumLog] : []), ...(armorLog ? [armorLog] : [])];
    const killed = Math.max(0, state.enemyCount - enemyCountAfter);
    const effects: CoreEffect[] = [
      ...(isGrenade && state.config.grenadeItem ? [{ type: 'add_item' as const, id: state.config.grenadeItem, count: -1 }] : []),
      ...(killed ? [{ type: 'add_counter' as const, id: 'zombiesKilled', delta: killed }] : []),
      ...(state.config.encounterId ? [{ type: 'set_encounter' as const, id: state.config.encounterId, count: enemyCountAfter }] : []),
      { type: 'log', text: playerLog },
      ...allyLogs.map((text) => ({ type: 'log' as const, text })),
      ...(sumLog ? [{ type: 'log' as const, text: sumLog }] : []),
      ...(armorLog ? [{ type: 'log' as const, text: armorLog }] : []),
    ];
    return {
      state: {
        ...state,
        phase: 'rolling',
        log,
        lastRoll: { faces: roll.rolls, total: roll.total, label: 'ИГРОК', formula: weapon.damage },
        lastEnemyRoll: undefined,
        lastSound,
        lastAllyRolls,
        lastEnemySound: undefined,
        ...(isGrenade ? { grenades: Math.max(0, grenadeCount(state) - 1), lastAttackKind: 'grenade' as const } : { lastWeaponTitle: weapon.title, lastAttackKind: 'weapon' as const }),
        lastEnemyAttack: false,
        pending: {
          weaponTitle: weapon.title,
          playerLog,
          allyLogs,
          enemyCountAfter,
          ...(enemyHealthAfter !== undefined ? { enemyHealthAfter } : {}),
          playerEnemyCount,
          ...(playerEnemyHealth !== undefined ? { playerEnemyHealth } : {}),
          totalDamage,
          shouldCounter,
          enemyLog,
          counterStamina,
          lastEnemyRoll,
          lastEnemySound,
        },
      },
      effects,
      status: 'active',
    };
  },
};
