import brawlSchema from '../../../engine_docs/schemas/plugins/brawl.schema.json';
import type { MechanicPlugin } from '../../core/plugin';
import type { BrawlConfig, BrawlState } from './types';
import { createInitialState, reduceBrawl } from './reduce';
import { buildViewModel } from './view';

const ITEM_KINDS = ['smoke', 'sleep', 'belt', 'heal'];
const OUTCOME_RESULTS = ['win', 'lose', 'fail', 'stun', 'scene'];
const DEBUFFS = ['bleed', 'stun', 'weak', 'vulnerable'];

export const brawlPlugin: MechanicPlugin<BrawlState, BrawlConfig> = {
  manifest: {
    id: 'brawl',
    version: '3.1.0',
    stateVersion: 4,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'brawl',
    capabilities: ['assets', 'audio'],
  },

  configSchema: brawlSchema,

  validate(config) {
    const errors: string[] = [];
    if (!config || typeof config !== 'object') return ['config must be an object'];

    if (!Array.isArray(config.enemies) || config.enemies.length === 0) {
      errors.push('enemies must contain at least one character');
    } else if (config.enemies.length > 4) {
      errors.push('enemies must contain at most four characters');
    }
    if (config.playerCharacterId !== undefined && (typeof config.playerCharacterId !== 'string' || !config.playerCharacterId)) {
      errors.push('playerCharacterId must be a non-empty string');
    }
    if (config.armoredPlayerCharacterId !== undefined && (typeof config.armoredPlayerCharacterId !== 'string' || !config.armoredPlayerCharacterId)) {
      errors.push('armoredPlayerCharacterId must be a non-empty string');
    }
    if (config.playerArmorItemIds !== undefined && (!Array.isArray(config.playerArmorItemIds) || config.playerArmorItemIds.some((id) => typeof id !== 'string' || !id))) {
      errors.push('playerArmorItemIds must be an array of non-empty strings');
    }
    if (config.party !== undefined) {
      if (!Array.isArray(config.party) || config.party.length === 0) {
        errors.push('party must contain at least one character');
      } else if (config.party.length > 4) {
        errors.push('party must contain at most four characters');
      }
    }
    if (!config.winScene) errors.push('winScene is required');
    if (!config.loseScene) errors.push('loseScene is required');

    if (config.debuffs !== undefined) {
      if (!config.debuffs || typeof config.debuffs !== 'object') {
        errors.push('debuffs must be an object');
      } else {
        for (const [id, debuff] of Object.entries(config.debuffs)) {
          if (!debuff || typeof debuff !== 'object') errors.push(`debuffs.${id} must be an object`);
          else if (debuff.title !== undefined && typeof debuff.title !== 'string') {
            errors.push(`debuffs.${id}.title must be a string`);
          }
        }
      }
    }

    if (!config.abilities || typeof config.abilities !== 'object' || Array.isArray(config.abilities)) {
      errors.push('abilities must be an object');
    } else {
        for (const [id, ability] of Object.entries(config.abilities)) {
          if (!ability || typeof ability !== 'object') {
            errors.push(`abilities.${id} must be an object`);
            continue;
          }
          if (!ability.title) errors.push(`abilities.${id}.title is required`);
          if (!Number.isFinite(ability.damage) || ability.damage < 1) {
            errors.push(`abilities.${id}.damage must be >= 1`);
          }
          if (ability.debuff !== undefined && !DEBUFFS.includes(ability.debuff)) errors.push(`abilities.${id}.debuff is invalid`);
          if (ability.area !== undefined && typeof ability.area !== 'boolean') errors.push(`abilities.${id}.area must be boolean`);
          const coins = ability.coins ?? 3;
          const need = ability.need ?? Math.min(2, coins);
          if (!Number.isInteger(coins) || coins < 1) errors.push(`abilities.${id}.coins must be a positive integer`);
          if (!Number.isInteger(need) || need < 1) errors.push(`abilities.${id}.need must be a positive integer`);
          if (need > coins) errors.push(`abilities.${id}.need cannot exceed coins`);
        }
      }

    if (!config.characters || typeof config.characters !== 'object' || Array.isArray(config.characters) || Object.keys(config.characters).length === 0) {
      errors.push('characters must be a non-empty object');
    } else {
        for (const [id, character] of Object.entries(config.characters)) {
          if (!character || typeof character !== 'object') {
            errors.push(`characters.${id} must be an object`);
            continue;
          }
          if (!character.name) errors.push(`characters.${id}.name is required`);
          if (!Number.isFinite(character.hp) || character.hp < 1) errors.push(`characters.${id}.hp must be >= 1`);
          if (!Array.isArray(character.abilities) || character.abilities.length !== 2) {
            errors.push(`characters.${id}.abilities must contain exactly two abilities`);
          } else if (config.abilities && typeof config.abilities === 'object' && !Array.isArray(config.abilities)) {
            for (const abilityId of character.abilities) {
              if (!config.abilities[abilityId]) errors.push(`characters.${id} references unknown ability ${abilityId}`);
            }
          }
          if (character.sprite !== undefined && typeof character.sprite !== 'string') {
            errors.push(`characters.${id}.sprite must be a string`);
          }
          if (character.actionPack !== undefined && typeof character.actionPack !== 'string') {
            errors.push(`characters.${id}.actionPack must be a string`);
          }
        }
      }

    const characterIds = new Set(Object.keys(config.characters ?? {}));
    const effectiveParty = config.party ?? [config.playerCharacterId ?? 'player'];
    for (const id of [...(Array.isArray(effectiveParty) ? effectiveParty : []), ...(Array.isArray(config.enemies) ? config.enemies : [])]) {
      if (typeof id !== 'string' || !id) {
        errors.push('participant id must be a string');
        continue;
      }
      if (characterIds.size > 0 && !characterIds.has(id)) errors.push(`unknown character: ${id}`);
    }

    if (config.items !== undefined) {
      if (!Array.isArray(config.items)) {
        errors.push('items must be an array');
      } else {
        const ids = new Set<string>();
        for (const [index, item] of config.items.entries()) {
          if (!item.id) errors.push(`items[${index}].id is required`);
          if (!item.title) errors.push(`items[${index}].title is required`);
          if (!ITEM_KINDS.includes(item.kind)) errors.push(`items[${index}].kind is invalid`);
          if (!item.itemId && !item.counterId) errors.push(`items[${index}] requires itemId or counterId`);
          if (item.keepInventory && item.chargesPerBattle === undefined) {
            errors.push(`items[${index}].keepInventory requires chargesPerBattle`);
          }
          if (item.chargesPerBattle !== undefined && (!Number.isInteger(item.chargesPerBattle) || item.chargesPerBattle < 1)) {
            errors.push(`items[${index}].chargesPerBattle must be a positive integer`);
          }
          if (item.id && ids.has(item.id)) errors.push(`items[${index}].id is duplicated`);
          if (item.id) ids.add(item.id);
        }
      }
    }

    if (config.availableItems !== undefined) {
      if (!Array.isArray(config.availableItems)) {
        errors.push('availableItems must be an array');
      } else {
        const known = new Set((config.items ?? []).map((item) => item.id));
        for (const id of config.availableItems) {
          if (known.size > 0 && !known.has(id)) errors.push(`unknown available item: ${String(id)}`);
        }
      }
    }

    if (config.equipmentAbilities !== undefined) {
      if (!config.equipmentAbilities || typeof config.equipmentAbilities !== 'object' || Array.isArray(config.equipmentAbilities)) {
        errors.push('equipmentAbilities must be an object');
      } else {
        for (const [itemId, ids] of Object.entries(config.equipmentAbilities)) {
          if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
            errors.push(`equipmentAbilities.${itemId} must be an array of ability ids`);
          }
        }
      }
    }
    if (config.actionPack !== undefined && typeof config.actionPack !== 'string') {
      errors.push('actionPack must be a string');
    }
    if (config.itemDelayMs !== undefined && (!Number.isFinite(config.itemDelayMs) || config.itemDelayMs < 0)) {
      errors.push('itemDelayMs must be >= 0');
    }
    if (config.outcomes !== undefined) {
      if (!config.outcomes || typeof config.outcomes !== 'object') {
        errors.push('outcomes must be an object');
      } else {
        for (const [id, outcome] of Object.entries(config.outcomes)) {
          if (!outcome || typeof outcome !== 'object') {
            errors.push(`outcomes.${id} must be an object`);
            continue;
          }
          if (!OUTCOME_RESULTS.includes(outcome.result)) errors.push(`outcomes.${id}.result is invalid`);
          if (outcome.result === 'scene' && !outcome.scene) {
            errors.push(`outcomes.${id}.scene is required for result "scene"`);
          }
        }
      }
    }

    if (config.text !== undefined) {
      if (!config.text || typeof config.text !== 'object') {
        errors.push('text must be an object');
      } else {
        for (const [key, value] of Object.entries(config.text)) {
          if (typeof value !== 'string') errors.push(`text.${key} must be a string`);
        }
      }
    }

    if (config.finishDelayMs !== undefined && (!Number.isFinite(config.finishDelayMs) || config.finishDelayMs < 0)) {
      errors.push('finishDelayMs must be >= 0');
    }
    for (const key of ['idleFps', 'actionFps', 'reactionFps', 'animationFps'] as const) {
      if (config[key] !== undefined && (!Number.isFinite(config[key]) || config[key] < 1)) {
        errors.push(`${key} must be >= 1`);
      }
    }
    for (const key of ['actionDelayMs', 'rollDelayMs'] as const) {
      if (config[key] !== undefined && (!Number.isFinite(config[key]) || config[key] < 0)) {
        errors.push(`${key} must be >= 0`);
      }
    }
    if (config.impactRatio !== undefined && (
      !Number.isFinite(config.impactRatio) || config.impactRatio < 0 || config.impactRatio > 1
    )) {
      errors.push('impactRatio must be between 0 and 1');
    }
    return errors;
  },

  createState(config, ctx) {
    return createInitialState(config, ctx);
  },

  view(state) {
    return buildViewModel(state);
  },

  reduce(state, event, ctx) {
    return reduceBrawl(state, event, ctx);
  },

  migrate(state): BrawlState {
    const old = state as Partial<BrawlState> & { config?: BrawlConfig };
    if (old.participants) {
      const config = old.config;
      if (!config) return state as BrawlState;
      // Активные бои, начатые до v4, могли сохранить старую аптечку
      // (heal: 1 и расход из инвентаря). Обновляем определение предмета,
      // чтобы старые сохранения тоже лечили полностью и не теряли аптечку.
      const items = config.items?.map((item) => (
        item.id === 'medkit'
          ? { ...item, fullHeal: true, keepInventory: true, chargesPerBattle: 1 }
          : item
      ));
      const current = state as BrawlState;
      const itemCharges = { ...(current.itemCharges ?? {}) };
      for (const item of items ?? []) {
        if (item.chargesPerBattle === undefined || itemCharges[item.id] !== undefined) continue;
        itemCharges[item.id] = Math.min(item.chargesPerBattle, current.items?.[item.id] ?? 0);
      }
      const migratedConfig = items ? { ...config, items } : config;
      const participants = current.participants.map((participant) => {
        if (participant.controlled !== undefined) return participant;
        const playerId = migratedConfig.playerCharacterId ?? 'player';
        const armoredId = migratedConfig.armoredPlayerCharacterId ?? 'player_armour';
        return {
          ...participant,
          controlled: participant.side === 'party'
            && (participant.characterId === playerId || participant.characterId === armoredId),
        };
      });
      return {
        ...current,
        ...(migratedConfig !== config ? { config: migratedConfig } : {}),
        participants,
        itemCharges,
      };
    }
    // Старые активные бои (до v3) не имеют отрядов и способностей. Завершаем
    // такой бой поражением, чтобы игрок вернулся в сюжет, а не получил ошибку.
    const config = old.config;
    return {
      config: config ?? ({} as BrawlConfig),
      round: 1,
      participants: [],
      order: [],
      turnIndex: 0,
      turnStarted: false,
      itemUsed: false,
      items: {},
      log: [],
      actionSeq: 0,
      finish: { result: 'lose', ...(config?.loseScene ? { scene: config.loseScene } : {}) },
    } as BrawlState;
  },
};
