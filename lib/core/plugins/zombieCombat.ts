import { rollFormula } from '../../rng';
import type { MechanicPlugin, PluginResult } from '../plugin';
import type { CoreEffect } from '../types';
import type { CoreViewNode, CoreViewModel } from '../view';
import { CORE_TIMING } from '../timing';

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
  initialStamina?: number;
  damageModifierFlag?: string;
  damageModifier?: number;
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
  phase: 'loadout' | 'fight' | 'rolling' | 'enemy' | 'dying' | 'victory' | 'defeat';
  hasMedkit?: boolean;
  autoMedkit?: boolean;
  lastRoll?: { faces: number[]; total: number; label: string; formula?: string };
  lastEnemyRoll?: { faces: number[]; total: number; label: string; formula?: string };
  lastAllyRolls?: { name: string; faces: number[]; total: number; formula?: string; weapon?: string; weaponIcon?: string }[];
  lastSound?: { id: string; src: string };
  lastEnemySound?: { id: string; src: string };
  lastEnemyAttack?: boolean;
  damageModifier: number;
  lastWeaponTitle?: string;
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

export const zombieCombatPlugin: MechanicPlugin<ZombieCombatState, ZombieCombatConfig> = {
  manifest: {
    id: 'zombie-combat',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'combat',
    capabilities: ['assets', 'audio'],
  },

  validate(config) {
    const errors: string[] = [];
    if (!config.enemy?.name) errors.push('enemy.name is required');
    if (!config.enemy?.count || config.enemy.count < 1) errors.push('enemy.count must be >= 1');
    if (!config.win) errors.push('win is required');
    return errors;
  },

  createState(config, ctx) {
    const rawStamina = ctx.counters[config.staminaCounter ?? 'stamina'] ?? 20;
    const penalty = config.staminaPenaltyCounter
      ? Math.max(0, ctx.counters[config.staminaPenaltyCounter] ?? 0)
      : 0;
    const baseStamina = Math.max(0, rawStamina - penalty);
    const restoreStamina = ctx.initialCounters[config.staminaCounter ?? 'stamina'] ?? rawStamina;
    const hasMedkit = (ctx.items.medkit?.count ?? 0) > 0;
    const autoMedkit = baseStamina <= 0 && hasMedkit;
    const stamina = autoMedkit ? Math.max(1, restoreStamina) : baseStamina;
    const encounterEnemies = config.encounterId ? ctx.encounters[config.encounterId]?.count : undefined;
    const counterEnemies = config.enemyCountCounter ? ctx.counters[config.enemyCountCounter] : undefined;
    const enemyCount = encounterEnemies !== undefined
      ? Math.max(0, encounterEnemies)
      : counterEnemies !== undefined ? Math.max(0, counterEnemies) : config.enemy.count;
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
      ...(config.enemy.health !== undefined ? { enemyHealth: config.enemy.health, maxEnemyHealth: config.enemy.health } : {}),
      round: 1,
      log: [
        `${config.enemy.name}: ${config.enemy.count}.`,
        ],
      done: false,
      restoreStamina,
      animationState: 'passive',
      phase: baseStamina <= 0 && !hasMedkit ? 'defeat' : 'loadout',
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
      phase: stuck ? 'fight' : old.phase ?? 'loadout',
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
      ...(old.hasMedkit !== undefined ? { hasMedkit: old.hasMedkit } : {}),
      ...(old.autoMedkit !== undefined ? { autoMedkit: old.autoMedkit } : {}),
    };
  },

  view(state): CoreViewModel {
    const config = state.config;
    // Защита для старых сохранений: 0 HP на выборе оружия — это поражение,
    // даже если phase остался loadout. С аптечкой оставляем loadout.
    const phase = state.stamina <= 0 && state.phase === 'loadout' && !state.hasMedkit ? 'defeat' : state.phase;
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
    const actions: import('../view').CoreActivityAction[] = [];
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
      actions.push({ id: 'attack', label: 'A. АТАКОВАТЬ', tone: 'primary' });
      if (state.hasMedkit && state.stamina < state.restoreStamina) {
        actions.push({ id: 'use:medkit', label: 'B. АПТЕЧКА', tone: 'secondary' });
      }
      actions.push({ id: 'loadout', label: 'C. СМЕНИТЬ ОРУЖИЕ', tone: 'secondary' });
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
      ...(state.lastWeaponTitle ? { playerWeapon: state.lastWeaponTitle } : {}),
      selectedWeaponId: state.selectedWeaponId,
      ...(notes.length ? { notes } : {}),
      ...(config.threshold !== undefined ? { threshold: config.threshold } : {}),
      ...(config.bonusDamage ? { bonusDamage: config.bonusDamage } : {}),
      ...(config.allies?.length ? { allies: config.allies } : {}),
      ...(state.lastAllyRolls?.length ? { allyRolls: state.lastAllyRolls } : {}),
      log: state.log,
      ...(state.hasMedkit && state.stamina < state.restoreStamina ? { canMedkit: true } : {}),
      ...(config.enemyAsset ? { enemyAsset: config.enemyAsset } : {}),
      ...(state.pending ? { nextEnemyCount: state.pending.enemyCountAfter } : {}),
      ...(state.pending?.enemyHealthAfter !== undefined ? { nextEnemyHealth: state.pending.enemyHealthAfter } : {}),
      ...(state.pending?.playerEnemyCount !== undefined ? { playerEnemyCount: state.pending.playerEnemyCount } : {}),
      ...(state.pending?.playerEnemyHealth !== undefined ? { playerEnemyHealth: state.pending.playerEnemyHealth } : {}),
      ...(state.lastSound ? { playerSound: { ...state.lastSound, src: `assets/sounds/weapons/${state.lastSound.src}` } } : {}),
      ...(state.lastEnemySound ? { enemySound: { ...state.lastEnemySound, src: `assets/sounds/enemies/${state.lastEnemySound.src}` } } : {}),
      ...(enemySoundFile(config.enemy.name) ? { enemySoundFile: enemySoundFile(config.enemy.name)! } : {}),
      ...(state.lastRoll ? { lastRoll: state.lastRoll } : {}),
      ...(state.lastEnemyRoll ? { lastEnemyRoll: state.lastEnemyRoll } : {}),
      ...(state.lastEnemyAttack ? { enemyAttack: true } : {}),
      ...(actions.length ? { actions } : {}),
      ...(phase === 'rolling' ? { autoAction: 'attack:resolve', autoDelay: CORE_TIMING.resolve + (state.config.allies?.length ?? 0) * CORE_TIMING.ally } : {}),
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
        const autoEffects: CoreEffect[] = state.autoMedkit
          ? [
              { type: 'add_item', id: 'medkit', count: -1 },
              { type: 'log', text: `АПТЕЧКА: Выносливость восстановлена до ${state.stamina}.` },
            ]
          : [];
        return {
          state: {
            ...state,
            phase: 'fight',
            autoMedkit: false,
            hasMedkit: (ctx.items.medkit?.count ?? 0) > 1,
            ...(weapon ? { lastWeaponTitle: weapon.title } : {}),
          },
          effects: [
            ...autoEffects,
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
        state: { ...state, phase: 'victory' },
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
      if (state.phase !== 'fight' || !state.hasMedkit || state.stamina >= state.restoreStamina) {
        return { state, effects: [], status: 'active' };
      }
      const nextStamina = Math.min(state.maxStamina, state.restoreStamina);
      return {
        state: { ...state, stamina: nextStamina, hasMedkit: false, log: [...state.log, 'АПТЕЧКА: Выносливость восстановлена.'] },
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
      if (!pending.shouldCounter) {
        return {
          state: {
            ...state,
            enemyCount: 0,
            ...(state.enemyHealth !== undefined ? { enemyHealth: 0 } : {}),
            phase: 'dying',
            round: state.round + 1,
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
      const autoMedkit = rawStamina <= 0 && Boolean(state.hasMedkit);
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
          done: stamina <= 0,
          ...(autoMedkit ? { hasMedkit: false } : {}),
        },
        effects,
        status: 'active',
        ...(stamina <= 0 ? { outcome: { result: 'defeat' } } : {}),
      };
    }

    if (state.done || state.phase !== 'fight' || !(event.type === 'attack' || event.type.startsWith('attack:'))) {
      return { state, effects: [], status: state.done ? 'completed' : 'active' };
    }
    const id = event.type.startsWith('attack:') ? event.type.slice('attack:'.length) : state.selectedWeaponId;
    const allowed = state.config.allowedWeapons;
    if (allowed && !allowed.includes(id)) return { state, effects: [], status: 'active' };
    const weapon = (state.config.weapons ?? defaultWeapons()).find((item) => item.id === id);
    if (!weapon || !isUsableWeapon(state, id)) return { state, effects: [], status: 'active' };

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
      const enemyRoll = state.config.enemyAttackRoll ? rollFormula(state.config.enemyAttackRoll, ctx.rng) : null;
      if (enemyRoll) lastEnemyRoll = { faces: enemyRoll.rolls, total: enemyRoll.total, label: 'ПРОТИВНИК', formula: state.config.enemyAttackRoll };
      const damageToPlayer = (enemyRoll ? enemyRoll.total : state.config.enemy.attack) * counterFactor;
      counterStamina = Math.max(0, state.stamina - damageToPlayer);
      enemyLog = `ОТВЕТ: ${enemyRoll ? `${enemyRoll.text} × ${counterFactor} = ` : ''}−${damageToPlayer} ВЫНОСЛИВОСТИ.`;
      if (enemySoundFile(state.config.enemy.name)) {
        lastEnemySound = { id: `enemy-${state.round}-${state.config.enemy.name}`, src: enemySoundFile(state.config.enemy.name)! };
      }
    }
    const lastSound = { id: `attack-${state.round}-${id}`, src: WEAPON_SOUNDS[id] ?? 'fists.mp3' };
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
        lastWeaponTitle: weapon.title,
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
