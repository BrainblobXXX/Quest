import type { MechanicPlugin, PluginContext, PluginResult } from '../../../../core/plugin';
import arcadeMiniBattleSchema from './schema.json';
import type { CoreViewModel } from '../../../../core/view';
import { zombieStartingStamina, type ZombieDifficulty } from '../../../../zombieDifficulty';
import { zombieCombatPlugin, type ZombieCombatConfig, type ZombieCombatState } from '../zombieCombat';
import {
  generateZombieArcadeWave,
  zombieArcadeLoot,
  ZOMBIE_ARCADE_AMMO_PRICES,
  ZOMBIE_ARCADE_GRENADE_DAMAGE,
  ZOMBIE_ARCADE_GRENADE_ITEM,
  ZOMBIE_ARCADE_GRENADE_PRICE,
  ZOMBIE_ARCADE_MAX_STAMINA,
  ZOMBIE_ARCADE_MAX_MEDKITS,
  ZOMBIE_ARCADE_MAX_GRENADES,
  ZOMBIE_ARCADE_MEDKIT_PRICE,
  ZOMBIE_ARCADE_TOTAL_WAVES,
  ZOMBIE_ARCADE_WEAPON_DEFS,
  ZOMBIE_ARCADE_WEAPON_PRICES,
  ZOMBIE_ARCADE_START_WEAPONS,
  type ZombieArcadeWeapon,
  type ZombieArcadeWave,
} from '../../../../zombieArcade';
import type {
  ArcadeMiniBattleAmmo,
  ArcadeMiniBattleConfig,
  ArcadeMiniBattleState,
  ArcadeMiniBattleViewState,
} from './types';

function initialState(config: ArcadeMiniBattleConfig = {}): ArcadeMiniBattleState {
  const difficulty: ZombieDifficulty = config.difficulty ?? 'normal';
  return {
    contest: 'zombie-blood',
    difficulty,
    phase: 'intro',
    waveNumber: 1,
    money: 15,
    weapons: [...ZOMBIE_ARCADE_START_WEAPONS],
    ammo: { ammo: 0, shotgun_ammo: 0 },
    medkits: 0,
    grenades: 0,
    stamina: zombieStartingStamina(difficulty),
    lastLoot: 0,
    log: [],
  };
}

function weaponDef(id: string): ZombieArcadeWeapon | undefined {
  return ZOMBIE_ARCADE_WEAPON_DEFS.find((weapon) => weapon.id === id);
}

function battleConfigFor(wave: ZombieArcadeWave): ZombieCombatConfig {
  const enemy = wave.enemy;
  return {
    enemy: {
      name: enemy.name,
      count: wave.count,
      attack: enemy.attack,
      health: enemy.health,
      ...(enemy.armor ? { armor: enemy.armor } : {}),
      ...(enemy.boss ? { boss: true } : {}),
    },
    win: '__arcade_end',
    lose: '__arcade_death',
    weapons: ZOMBIE_ARCADE_WEAPON_DEFS.map((weapon) => ({
      id: weapon.id,
      title: weapon.title,
      damage: weapon.damage,
      ...(weapon.icon ? { icon: weapon.icon } : {}),
      ...(weapon.ammo ? { ammo: weapon.ammo } : {}),
    })),
    maxStamina: ZOMBIE_ARCADE_MAX_STAMINA,
    initialStamina: ZOMBIE_ARCADE_MAX_STAMINA,
    enemyAsset: enemy.asset,
    ...(enemy.enemyAttackRoll ? { enemyAttackRoll: enemy.enemyAttackRoll } : {}),
    ...(enemy.attackMultiplier ? { enemyAttackMultiplier: enemy.attackMultiplier } : {}),
    ...(enemy.armor !== undefined ? { threshold: enemy.armor } : {}),
    ...(enemy.kind !== 'yurr'
      ? {
          grenadeItem: ZOMBIE_ARCADE_GRENADE_ITEM,
          grenadeDamage: ZOMBIE_ARCADE_GRENADE_DAMAGE,
          grenadeFreeAction: true,
        }
      : {}),
    ...(enemy.kind === 'yurr' ? { allowedWeapons: ['fists', 'penknife', 'baseball_bat', 'axe', 'crowbar', 'sword'] } : {}),
  };
}

function battleContext(state: ArcadeMiniBattleState, ctx: PluginContext): PluginContext {
  const items: Record<string, { count: number }> = {
    ammo: { count: state.ammo.ammo },
    shotgun_ammo: { count: state.ammo.shotgun_ammo },
    medkit: { count: state.medkits },
    [ZOMBIE_ARCADE_GRENADE_ITEM]: { count: state.grenades ?? 0 },
  };
  for (const weapon of ZOMBIE_ARCADE_WEAPON_DEFS) {
    if (weapon.id === 'fists') continue;
    items[weapon.id] = { count: state.weapons.includes(weapon.id) ? 1 : 0 };
  }
  return {
    ...ctx,
    counters: { ...ctx.counters, stamina: state.stamina },
    initialCounters: { ...ctx.initialCounters, stamina: ZOMBIE_ARCADE_MAX_STAMINA },
    items,
    flags: {},
    encounters: {},
  };
}

function syncBattle(state: ArcadeMiniBattleState, battle: ZombieCombatState): ArcadeMiniBattleState {
  return {
    ...state,
    battle,
    stamina: battle.stamina,
    medkits: Math.min(ZOMBIE_ARCADE_MAX_MEDKITS, battle.medkits ?? state.medkits),
    grenades: Math.min(ZOMBIE_ARCADE_MAX_GRENADES, battle.grenades ?? state.grenades ?? 0),
  };
}

function beginWave(state: ArcadeMiniBattleState, waveNumber: number, ctx: PluginContext): ArcadeMiniBattleState {
  const wave = generateZombieArcadeWave(waveNumber, ctx.rng);
  const battleConfig = battleConfigFor(wave);
  const battle = zombieCombatPlugin.createState?.(battleConfig, battleContext(state, ctx));
  if (!battle) return state;
  return syncBattle({ ...state, phase: 'battle', waveNumber, wave, battleConfig, battle: undefined }, battle);
}

function finishBattle(state: ArcadeMiniBattleState, ctx: PluginContext): ArcadeMiniBattleState {
  if (!state.battle) return state;
  if (state.battle.phase === 'defeat') {
    return {
      ...state,
      phase: 'defeat',
      stamina: state.battle.stamina,
      medkits: Math.min(ZOMBIE_ARCADE_MAX_MEDKITS, state.battle.medkits ?? state.medkits),
      grenades: Math.min(ZOMBIE_ARCADE_MAX_GRENADES, state.battle.grenades ?? state.grenades ?? 0),
      battle: undefined,
    };
  }
  if (state.battle.phase !== 'victory') return state;
  const loot = state.wave ? zombieArcadeLoot(state.wave, ctx.rng) : 0;
  const won = state.waveNumber >= ZOMBIE_ARCADE_TOTAL_WAVES;
  return {
    ...state,
    phase: won ? 'victory' : 'shop',
    stamina: state.battle.stamina,
    medkits: Math.min(ZOMBIE_ARCADE_MAX_MEDKITS, state.battle.medkits ?? state.medkits),
    grenades: Math.min(ZOMBIE_ARCADE_MAX_GRENADES, state.battle.grenades ?? state.grenades ?? 0),
    money: state.money + loot,
    lastLoot: loot,
    battle: undefined,
  };
}

function battleEvent(state: ArcadeMiniBattleState, ctx: PluginContext, action: string, payload?: unknown): ArcadeMiniBattleState {
  const battle = state.battle;
  if (!battle) return state;
  if (action === 'finish') return finishBattle(state, ctx);
  if (action === 'start' && battle.phase === 'loadout') {
    const weapon = weaponDef(battle.selectedWeaponId);
    if (weapon?.ammo) {
      const ammoKey = weapon.ammo as keyof ArcadeMiniBattleAmmo;
      const have = state.ammo[ammoKey] ?? 0;
      if (have <= 0) return state;
      const nextState = { ...state, ammo: { ...state.ammo, [ammoKey]: have - 1 } };
      const result = zombieCombatPlugin.reduce(battle, { type: 'start' }, battleContext(nextState, ctx));
      return syncBattle(nextState, result.state);
    }
  }
  const result = zombieCombatPlugin.reduce(battle, { type: action, payload }, battleContext(state, ctx));
  return syncBattle(state, result.state);
}

export const arcadeMiniBattlePlugin: MechanicPlugin<ArcadeMiniBattleState, ArcadeMiniBattleConfig> = {
  configSchema: arcadeMiniBattleSchema,
  manifest: {
    id: 'arcade-mini-battle',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'zombie-arcade',
    capabilities: ['assets', 'audio'],
    ui: { competition: true },
  },

  validate(config) {
    if (config.contest && config.contest !== 'zombie-blood') return ['unsupported contest'];
    return [];
  },

  createState(config) {
    return initialState(config);
  },

  view(state): CoreViewModel {
    const battleView = state.battle ? zombieCombatPlugin.view?.(state.battle) : undefined;
    const viewState: ArcadeMiniBattleViewState = {
      ...state,
      ...(battleView ? { battleView } : {}),
      weaponDefs: ZOMBIE_ARCADE_WEAPON_DEFS,
    };
    return {
      title: 'АРКАДА · КРОВЬ ЗОМБИ',
      presentation: 'zombie-arcade',
      body: [{
        type: 'activity',
        presentation: 'zombie-arcade',
        layout: { status: [], log: state.log, actions: [] },
        state: viewState,
      }],
    };
  },

  reduce(state, event, ctx): PluginResult<ArcadeMiniBattleState> {
    const type = event.type;
    let next = state;
    if (type === 'start' && state.phase === 'intro') {
      next = beginWave(state, 1, ctx);
    } else if (type === 'next-wave' && state.phase === 'shop') {
      next = beginWave(state, state.waveNumber + 1, ctx);
    } else if (type === 'battle') {
      const payload = event.payload as { type?: string; payload?: unknown } | undefined;
      if (payload?.type) next = battleEvent(state, ctx, payload.type, payload.payload);
    } else if (type === 'buy-weapon') {
      const id = (event.payload as { id?: string } | undefined)?.id;
      const price = id ? ZOMBIE_ARCADE_WEAPON_PRICES[id] : undefined;
      if (id && price && state.phase === 'shop' && state.money >= price && !state.weapons.includes(id)) {
        next = { ...state, money: state.money - price, weapons: [...state.weapons, id], log: [...state.log, `КУПЛЕНО: ${weaponDef(id)?.title ?? id}.`] };
      }
    } else if (type === 'buy-ammo') {
      const id = (event.payload as { id?: string } | undefined)?.id;
      const price = id ? ZOMBIE_ARCADE_AMMO_PRICES[id] : undefined;
      if (id && price && state.phase === 'shop' && state.money >= price) {
        next = {
          ...state,
          money: state.money - price,
          ammo: { ...state.ammo, [id]: (state.ammo[id as keyof ArcadeMiniBattleAmmo] ?? 0) + 1 },
          log: [...state.log, `КУПЛЕНО: ${id === 'ammo' ? 'патроны' : 'дробовые патроны'}.`],
        };
      }
    } else if (type === 'buy-medkit') {
      if (state.phase === 'shop' && state.money >= ZOMBIE_ARCADE_MEDKIT_PRICE && state.medkits < ZOMBIE_ARCADE_MAX_MEDKITS) {
        next = { ...state, money: state.money - ZOMBIE_ARCADE_MEDKIT_PRICE, medkits: state.medkits + 1, log: [...state.log, 'КУПЛЕНО: аптечка.'] };
      }
    } else if (type === 'buy-grenade') {
      if (state.phase === 'shop' && state.money >= ZOMBIE_ARCADE_GRENADE_PRICE && (state.grenades ?? 0) < ZOMBIE_ARCADE_MAX_GRENADES) {
        next = { ...state, money: state.money - ZOMBIE_ARCADE_GRENADE_PRICE, grenades: (state.grenades ?? 0) + 1, log: [...state.log, 'КУПЛЕНО: граната.'] };
      }
    } else if (type === 'restart') {
      next = initialState({ contest: 'zombie-blood', difficulty: state.difficulty });
    }
    return { state: next, effects: [], status: 'active' };
  },
};
