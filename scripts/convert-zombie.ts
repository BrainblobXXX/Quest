import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { parseQuest2 } from '../lib/quest2';
import type { Choice, CombatDef, Game, Scene, SceneEffect } from '../lib/types';

const root = resolve('games/zombie-blood');
const raw = parseYaml(readFileSync(resolve(root, 'quest2.yaml'), 'utf8')) as Record<string, unknown>;
const { game } = parseQuest2('zombie-blood', raw);
const weaponIcons = (JSON.parse(readFileSync(resolve(root, 'assets/weapons/weapons.json'), 'utf8')) as { items?: Record<string, string> }).items ?? {};
const itemIcons = (JSON.parse(readFileSync(resolve(root, 'assets/items/items.json'), 'utf8')) as { items?: Record<string, string> }).items ?? {};

type Condition = Record<string, unknown>;
type Effect = Record<string, unknown>;

function cleanCondition(text: string): string {
  let value = text.trim();
  while (value.startsWith('(') && value.endsWith(')')) value = value.slice(1, -1).trim();
  return value;
}

function condition(text?: string): Condition | undefined {
  if (!text) return undefined;
  const value = cleanCondition(text);
  if (!value) return undefined;
  const splitTop = (input: string, op: RegExp): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let last = 0;
    for (let i = 0; i < input.length; i += 1) {
      if (input[i] === '(') depth += 1;
      else if (input[i] === ')') depth -= 1;
      else if (depth === 0) {
        const rest = input.slice(i);
        const match = op.exec(rest);
        if (match?.index === 0) {
          parts.push(input.slice(last, i));
          last = i + match[0].length;
          i += match[0].length - 1;
        }
      }
    }
    if (last > 0) parts.push(input.slice(last));
    return parts;
  };
  const allParts = splitTop(value, /^\s+and\s+/i);
  if (allParts.length > 1) {
    return { all: allParts.map((part) => condition(part) ?? { always: true }) };
  }
  const anyParts = splitTop(value, /^\s+or\s+/i);
  if (anyParts.length > 1) {
    return { any: anyParts.map((part) => condition(part) ?? { always: true }) };
  }
  const not = /^not\s*\((.+)\)$/i.exec(value);
  if (not) return { not: condition(not[1]) ?? { always: true } };
  const item = /^has_item\s+([A-Za-z0-9_-]+)(?:\s+(\d+))?$/i.exec(value);
  if (item) return { item: { id: item[1], ...(item[2] ? { min: Number(item[2]) } : {}) } };
  const stat = /^stat\s+([A-Za-z0-9_-]+)\s*(>=|<=|=|>|<)\s*(-?\d+)$/i.exec(value);
  if (stat) return { counter: { id: stat[1], op: stat[2], value: Number(stat[3]) } };
  const flag = /^flag\s+([A-Za-z0-9_-]+)$/i.exec(value);
  if (flag) return { flag: { id: flag[1] } };
  return undefined;
}

function effectsFromOld(effects: SceneEffect[] | undefined, scene: string): Effect[] {
  const out: Effect[] = [];
  for (const [effectIndex, effect] of (effects ?? []).entries()) {
    const startLength = out.length;
    const cond = condition(effect.if);
    const withIf = <T extends Effect>(value: T): T => cond ? { ...value, if: cond } : value;
    const counts = (value: string | string[] | Record<string, number> | undefined) => {
      if (!value) return [];
      if (typeof value === 'string') return [[value, 1] as const];
      if (Array.isArray(value)) return value.map((id) => [id, 1] as const);
      return Object.entries(value);
    };
    if (effect.take) for (const [id, count] of counts(effect.take)) out.push(withIf({ type: 'add_item', id, count }));
    if (effect.use) out.push(withIf({ type: 'add_item', id: effect.use, count: -(effect.useCount ?? 1) }));
    if (effect.drop) out.push(withIf({ type: 'add_item', id: effect.drop, count: -(effect.dropCount ?? 1) }));
    if (effect.set) for (const id of (Array.isArray(effect.set) ? effect.set : [effect.set])) out.push({ type: 'set_flag', id, value: true });
    if (effect.stat) for (const [id, delta] of Object.entries(effect.stat)) out.push({ type: 'add_counter', id, delta });
    if (effect.statRoll) for (const [id, formula] of Object.entries(effect.statRoll)) out.push({ type: 'roll_counter', id, formula });
    if (effect.dropBestWeapon) out.push({ type: 'drop_best_weapon' });
    if (effect.goto) out.push(withIf({ type: 'goto', scene: effect.goto }));
    if (effect.applyEffect) out.push(withIf({ type: 'set_flag', id: `effect_${effect.applyEffect}`, value: true }));
    if (effect.once) {
      const flagId = `once_${scene}_${effectIndex}`;
      const notFlag: Condition = { not: { flag: { id: flagId } } };
      for (let i = startLength; i < out.length; i += 1) {
        const item = out[i] as Effect & { if?: Condition };
        item.if = item.if ? { all: [notFlag, item.if] } : notFlag;
      }
      out.push({ type: 'set_flag', id: flagId, value: true });
    }
  }
  return out;
}

function choiceEffects(choice: Choice): Effect[] {
  const out: Effect[] = [];
  const counts = (value: string | string[] | Record<string, number> | undefined) => {
    if (!value) return [];
    if (typeof value === 'string') return [[value, 1] as const];
    if (Array.isArray(value)) return value.map((id) => [id, 1] as const);
    return Object.entries(value);
  };
  for (const [id, count] of counts(choice.take)) out.push({ type: 'add_item', id, count });
  if (choice.use) out.push({ type: 'add_item', id: choice.use, count: -(choice.useCount ?? 1) });
  if (choice.drop) out.push({ type: 'add_item', id: choice.drop, count: -(choice.dropCount ?? 1) });
  if (choice.set) for (const id of (Array.isArray(choice.set) ? choice.set : [choice.set])) out.push({ type: 'set_flag', id, value: true });
  if (choice.stat) for (const [id, delta] of Object.entries(choice.stat)) out.push({ type: 'add_counter', id, delta });
  return out;
}

function weaponConfig(game: Game): { id: string; title: string; damage: string; icon?: string; ammo?: string }[] {
  const byId = new Map<string, { id: string; title: string; damage: string; icon?: string; ammo?: string }>();
  byId.set('fists', { id: 'fists', title: 'Кулаки', damage: '1d6-3', icon: 'assets/weapons/bare_hands.png' });
  for (const [id, item] of Object.entries(game.items ?? {})) {
    if (!item.damage || byId.has(id) || id === 'grenade') continue;
    byId.set(id, {
      id,
      title: item.title || id,
      damage: String(item.damage),
      ...(weaponIcons[id] ? { icon: `assets/weapons/${weaponIcons[id]}` } : {}),
      ...(item.ammo ? { ammo: item.ammo } : {}),
    });
  }
  return [...byId.values()];
}

function enemyAsset(name: string): string {
  if (/крыс/i.test(name)) return 'assets/rats/rats.json';
  if (/собак|собак/i.test(name)) return 'assets/dogs/dogs.json';
  if (/конг/i.test(name)) return 'assets/zombie-kong/zombie-kong.json';
  if (/юрр/i.test(name)) return 'assets/yurr/yurr.json';
  if (/топор|с оружием|вооруж/i.test(name)) return 'assets/zombie-axe/zombie-axe.json';
  return 'assets/zombies/zombies.json';
}

function prebattleFrames(kind?: string): string[] {
  if (kind === 'grenade') {
    return [
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/throw/grenade-0${n}.png`),
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/explosion/explosion-0${n}.png`),
    ];
  }
  if (kind === 'browning') {
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `assets/effects/browning/machinegun-${String(n).padStart(2, '0')}.png`);
  }
  return [];
}

function combatActivity(def: CombatDef, key: string) {
  const hasPre = Boolean(def.preDamage || def.preStamina);
  const enemyCounter = `pre-${key}-enemies`;
  return {
    type: 'zombie-combat',
    ...(hasPre ? {
      preActions: [{
        type: 'zombie-prebattle',
        config: {
          enemyName: def.enemy.name,
          enemyAsset: enemyAsset(def.enemy.name),
          enemyCount: def.enemy.count ?? 1,
          enemyCounter,
          staminaCounter: 'stamina',
          initialStamina: 20,
          ...(def.preDamage ? { preDamage: def.preDamage } : {}),
          ...(def.preDamageKind ? { preDamageKind: def.preDamageKind } : {}),
          ...(def.preDamageItem ? { preDamageItem: def.preDamageItem } : {}),
          ...(def.preDamageOptional ? { preDamageOptional: true } : {}),
          ...(prebattleFrames(def.preDamageKind).length ? { preDamageFrames: prebattleFrames(def.preDamageKind) } : {}),
          ...(def.preStamina ? { preStamina: def.preStamina } : {}),
        },
      }],
    } : {}),
    config: {
      enemy: {
        name: def.enemy.name,
        count: def.enemy.count ?? 1,
        attack: def.enemy.attack,
        health: def.enemy.health,
        ...(def.enemy.armor !== undefined ? { armor: def.enemy.armor } : {}),
        ...(def.enemy.boss ? { boss: true } : {}),
      },
      win: def.win,
      lose: def.lose ?? '__death',
      weapons: weaponConfig(game),
      ...(def.restrictions?.allowedWeapons ? { allowedWeapons: def.restrictions.allowedWeapons } : {}),
      maxStamina: 32,
      initialStamina: 20,
      ...(def.enemy.attackRoll ? { enemyAttackRoll: def.enemy.attackRoll } : {}),
      enemyAsset: enemyAsset(def.enemy.name),
      ...(key === '17' || def.encounter === 'zombie-horde-17' ? { encounterId: 'zombie-horde-17' } : {}),
      ...(hasPre ? { enemyCountCounter: enemyCounter } : {}),
      ...(def.threshold !== undefined ? { threshold: def.threshold } : {}),
      ...(def.allies?.length ? { allies: def.allies.map((ally) => {
        const weapon = ally.weapon ? game.items?.[ally.weapon] : undefined;
        return {
          ...(ally.id ? { id: ally.id } : {}),
          name: ally.name,
          damage: ally.damage,
          ...(ally.weapon ? { weapon: ally.weapon } : {}),
          ...(weapon?.title ? { weaponTitle: weapon.title } : {}),
          ...(ally.weapon && weaponIcons[ally.weapon] ? { weaponIcon: `assets/weapons/${weaponIcons[ally.weapon]}` } : {}),
        };
      }) } : {}),
      ...(def.bonusDamage ? { bonusDamage: def.bonusDamage } : {}),
      damageModifierFlag: 'effect_concussion',
      damageModifier: -4,
    },
  };
}


/** Недостающие одиночные prop-иллюстрации, найденные при аудите глав. */
const scenePropOverrides: Record<string, { image: string; alt?: string }> = {
  '141': { image: 'assets/furniture/mattresses/mattress-floor.png', alt: 'Старый матрас, лежащий на полу' },
  '202': { image: 'assets/furniture/mattresses/mattress-standing.png', alt: 'Грязный старый матрас, прислонённый к стене' },
  '36': { image: 'assets/furniture/bags/drawstring-bag-open.png', alt: 'Открытый мешочек' },
  '127': { image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Шкафчик в ванной' },
  '175': { image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Шкафчик в ванной' },
  '225': { image: 'assets/furniture/containers/grey-bin-closed.png', alt: 'Большой контейнер для мусора' },
  '280': { image: 'assets/furniture/containers/wooden-crate-open.png', alt: 'Ящики с пулеметными лентами' },
  '397': { image: 'assets/furniture/containers/yellow-bin-open.png', alt: 'Открытый жёлтый мусорный бак' },
  '56': { image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф под лестницей' },
  '69': { image: 'assets/furniture/closets/distressed-cabinet-open.png', alt: 'Красный настенный шкафчик' },
  '86': { image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф в библиотеке' },
  '93': { image: 'assets/furniture/bags/drawstring-bag-closed.png', alt: 'Чёрный холщовый мешок' },
  '111': { image: 'assets/furniture/safes/safe-open.png', alt: 'Открытый сейф' },
  '137': { image: 'assets/furniture/tables/desk-a.png', alt: 'Письменный стол' },
  '170': { image: 'assets/furniture/bags/sack-closed.png', alt: 'Пластиковый мешок с углём' },
  '181': { image: 'assets/furniture/safes/safe-open.png', alt: 'Открытый сейф' },
  '183': { image: 'assets/furniture/containers/wicker-basket-closed.png', alt: 'Плетёная корзина' },
  '223': { image: 'assets/furniture/tables/desk-a.png', alt: 'Резной стол красного дерева' },
  '246': { image: 'assets/furniture/containers/cardboard-box-open.png', alt: 'Картонные коробки' },
  '296': { image: 'assets/furniture/tables/desk-a.png', alt: 'Письменный стол' },
  '300': { image: 'assets/furniture/bags/backpack-closed.png', alt: 'Сумка' },
  '313': { image: 'assets/furniture/closets/mirrored-cabinet-closed.png', alt: 'Шкафчик в ванной' },
  '315': { image: 'assets/furniture/bags/backpack-closed.png', alt: 'Сумка' },
  '362': { image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф в стене' },
  '395': { image: 'assets/furniture/bags/backpack-closed.png', alt: 'Сумка' },
};


/** Сцены с несколькими объектами мебели и выбором, какой из них открыть. */
const scenePropSets: Record<string, {
  props: Array<{ id: string; image: string; opened?: string; alt?: string; label?: string }>;
  openProps?: Record<string, string>;
}> = {
  '16': {
    props: [
      { id: 'metal-box', image: 'assets/furniture/containers/metal-box-open.png', alt: 'Открытый металлический ящик', label: 'Металлический ящик' },
    ],
  },
  '34': {
    props: [
      { id: 'cardboard-boxes', image: 'assets/furniture/containers/cardboard-box-open.png', alt: 'Открытые картонные коробки', label: 'Картонные коробки' },
      { id: 'danger-box', image: 'assets/furniture/containers/warning-box-closed.png', alt: 'Чёрная металлическая коробка с надписью «Опасно»', label: 'Коробка «Опасно»' },
    ],
  },
  '76': {
    props: [
      { id: 'mirror-cabinet', image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Открытый зеркальный шкаф', label: 'Зеркальный шкаф' },
    ],
  },
  '145': {
    props: [
      { id: 'red-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Маленький красный металлический сундучок', label: 'Сундучок' },
    ],
  },
  '170': {
    props: [
      { id: 'plastic-bag', image: 'assets/furniture/bags/sack-open.png', alt: 'Открытый пластиковый мешок', label: 'Мешок' },
    ],
  },
  '196': {
    props: [
      { id: 'chest', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Взорванный сундук', label: 'Сундук' },
    ],
  },
  '208': {
    props: [
      { id: 'suitcases', image: 'assets/furniture/bags/suitcase-plaid-open.png', alt: 'Открытые чемоданы', label: 'Чемоданы' },
    ],
  },
  '213': {
    props: [
      { id: 'chest', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Открытый сундук', label: 'Сундук' },
    ],
  },
  '222': {
    props: [
      { id: 'mirror-cabinet', image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Открытый зеркальный шкафчик', label: 'Зеркальный шкафчик' },
    ],
  },
  '261': {
    props: [
      { id: 'suitcase', image: 'assets/furniture/bags/suitcase-brown-open.png', alt: 'Открытый чемодан', label: 'Чемодан' },
    ],
  },
  '281': {
    props: [
      { id: 'suitcases', image: 'assets/furniture/bags/suitcase-plaid-closed.png', alt: 'Стопка клетчатых чемоданов', label: 'Чемоданы' },
    ],
  },
  '297': {
    props: [
      { id: 'boxes', image: 'assets/furniture/containers/cardboard-box-open.png', alt: 'Открытые картонные коробки', label: 'Коробки' },
      { id: 'safe', image: 'assets/furniture/safes/safe-closed.png', alt: 'Небольшой сейф в стене', label: 'Сейф' },
    ],
  },
  '302': {
    props: [
      { id: 'basket', image: 'assets/furniture/containers/wicker-basket-open.png', alt: 'Открытая плетёная корзина', label: 'Корзина' },
    ],
  },
  '317': {
    props: [
      { id: 'metal-box', image: 'assets/furniture/containers/metal-box-closed.png', opened: 'assets/furniture/containers/metal-box-open.png', alt: 'Маленькая железная коробка под плитой', label: 'Железная коробка' },
    ],
    openProps: { 'choice-0': 'metal-box' },
  },
  '334': {
    props: [
      { id: 'cello-case', image: 'assets/furniture/bags/instrument-case-closed.png', opened: 'assets/furniture/bags/instrument-case-open.png', alt: 'Футляр для виолончели', label: 'Футляр' },
      { id: 'coffer', image: 'assets/furniture/chests/locked-chest-closed.png', opened: 'assets/furniture/chests/locked-chest-open.png', alt: 'Транспортный кофр', label: 'Кофр' },
    ],
    openProps: { 'choice-0': 'cello-case', 'choice-1': 'coffer' },
  },
  '336': {
    props: [
      { id: 'suitcases', image: 'assets/furniture/bags/suitcase-old-open.png', alt: 'Открытые старые чемоданы', label: 'Чемоданы' },
    ],
  },
  '2': {
    props: [
      { id: 'suitcase', image: 'assets/furniture/bags/suitcase-old-closed.png', alt: 'Старый чемодан', label: 'Чемодан' },
    ],
  },
  '6': {
    props: [
      { id: 'trash-bin', image: 'assets/furniture/containers/yellow-bin-closed.png', opened: 'assets/furniture/containers/yellow-bin-open.png', alt: 'Жёлтый мусорный бак с кровавыми отпечатками', label: 'Мусорный бак' },
    ],
    openProps: { 'choice-0': 'trash-bin' },
  },
  '127': {
    props: [],
  },
  '175': {
    props: [],
  },
  '225': {
    props: [],
  },
  '315': {
    props: [],
  },
  '362': {
    props: [],
  },
  '112': {
    props: [],
  },
  '133': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '162': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Взломанный дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '84': {
    props: [
      { id: 'plastic-box', image: 'assets/furniture/containers/blue-bin-open.png', alt: 'Открытая пластиковая коробка для хранения', label: 'Пластиковая коробка' },
    ],
  },
  '388': {
    props: [
      { id: 'danger-box', image: 'assets/furniture/containers/warning-box-closed.png', alt: 'Чёрный металлический ящик с надписью «Опасно»', label: 'Ящик «Опасно»' },
    ],
  },
  '231': {
    props: [
      { id: 'suitcase', image: 'assets/furniture/bags/suitcase-old-closed.png', alt: 'Старый чемодан', label: 'Чемодан' },
    ],
  },
  '41': {
    props: [
      { id: 'bookshelf', image: 'assets/furniture/shelves/bookshelf.png', alt: 'Книжный шкаф с потайным ходом', label: 'Книжный шкаф' },
    ],
  },
  '89': {
    props: [],
  },
  '139': {
    props: [
      { id: 'bookshelf', image: 'assets/furniture/shelves/bookshelf.png', alt: 'Полки с сотнями книг', label: 'Книжные полки' },
    ],
  },
  '288': {
    props: [
      { id: 'bookshelf', image: 'assets/furniture/shelves/old-bookshelf.png', alt: 'Старые книжные шкафы', label: 'Книжные шкафы' },
    ],
  },
  '301': {
    props: [
      { id: 'bookshelf', image: 'assets/furniture/shelves/old-bookshelf.png', alt: 'Старые книжные шкафы', label: 'Книжные шкафы' },
    ],
  },
  '347': {
    props: [
      { id: 'shelf', image: 'assets/furniture/shelves/wood-shelf.png', alt: 'Полки с настольными играми', label: 'Полки' },
    ],
  },
  '391': {
    props: [],
  },
  '95': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Большой дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '276': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Большой дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '105': {
    props: [
      { id: 'cello-case', image: 'assets/furniture/bags/instrument-case-open.png', alt: 'Открытый футляр для виолончели', label: 'Футляр' },
      { id: 'coffer', image: 'assets/furniture/chests/locked-chest-closed.png', opened: 'assets/furniture/chests/locked-chest-open.png', alt: 'Транспортный кофр', label: 'Кофр' },
    ],
    openProps: { 'choice-0': 'coffer' },
  },
  '178': {
    props: [
      { id: 'metal-box', image: 'assets/furniture/containers/metal-box-open.png', alt: 'Открытая железная коробка', label: 'Железная коробка' },
    ],
  },
  '193': {
    props: [
      { id: 'desk', image: 'assets/furniture/tables/desk-a.png', alt: 'Закрытый письменный стол', label: 'Письменный стол' },
    ],
  },
  '291': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-open.png', alt: 'Открытая сумка', label: 'Сумка' },
    ],
  },
  '300': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-closed.png', alt: 'Сумка', label: 'Сумка' },
    ],
  },
  '378': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-closed.png', alt: 'Старая чёрная сумка', label: 'Сумка' },
    ],
  },
  '395': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-closed.png', alt: 'Сумка', label: 'Сумка' },
    ],
  },
  '246': {
    props: [
      { id: 'boxes', image: 'assets/furniture/containers/cardboard-box-closed.png', alt: 'Закрытые картонные коробки', label: 'Картонные коробки' },
    ],
  },
  '251': {
    props: [
      { id: 'glass-cabinets', image: 'assets/furniture/shelves/old-shelf.png', alt: 'Лабораторные шкафы', label: 'Шкафы' },
    ],
  },
  '283': {
    props: [
      { id: 'wardrobe', image: 'assets/furniture/closets/wardrobe-closed.png', alt: 'Шкаф', label: 'Шкаф' },
      { id: 'shelf', image: 'assets/furniture/shelves/old-shelf.png', alt: 'Стеллаж с инструментами', label: 'Полки' },
    ],
  },
  '238': {
    props: [
      { id: 'office-desk', image: 'assets/furniture/tables/desk-a.png', alt: 'Огромный ореховый письменный стол', label: 'Письменный стол' },
    ],
  },
  '20': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Изодранная одежда зомби', label: 'Одежда' },
    ],
  },
  '29': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Одежда' },
    ],
  },
  '56': {
    props: [
      { id: 'safe', image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф под лестницей', label: 'Сейф' },
    ],
  },
  '118': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-b.png', alt: 'Потрёпанная одежда Бориса', label: 'Карманы Бориса' },
    ],
  },
  '142': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Одежда' },
    ],
  },
  '149': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-b.png', alt: 'Потрёпанная одежда Бориса', label: 'Карманы Бориса' },
    ],
  },
  '169': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Одежда' },
    ],
  },
  '232': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/white-shirt.png', alt: 'Окровавленная рубашка', label: 'Карман рубашки' },
    ],
  },
  '263': {
    props: [
      { id: 'locker', image: 'assets/furniture/closets/locker-open.png', alt: 'Открытый шкафчик', label: 'Шкафчик' },
      { id: 'wallet', image: 'assets/furniture/bags/wallet-brown-open.png', alt: 'Кожаный бумажник', label: 'Бумажник' },
    ],
  },
  '268': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/denim-shorts.png', alt: 'Изодранная одежда зомби', label: 'Одежда' },
    ],
  },
  '349': {
    props: [
      { id: 'wallet', image: 'assets/furniture/bags/wallet-old-open.png', alt: 'Пустой бумажник с водительским удостоверением', label: 'Бумажник' },
    ],
  },
  '365': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-b.png', alt: 'Одежда зомби', label: 'Карман одежды' },
    ],
  },
  '384': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Карманы' },
    ],
  },
  '226': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Старинный дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '272': {
    props: [
      { id: 'coffer', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Открытый транспортный кофр', label: 'Кофр' },
      { id: 'cello-case', image: 'assets/furniture/bags/instrument-case-closed.png', opened: 'assets/furniture/bags/instrument-case-open.png', alt: 'Футляр для виолончели', label: 'Футляр' },
    ],
    openProps: { 'choice-0': 'cello-case' },
  },
};

const DIALOGUE_CAST = {
  boris: {
    name: 'БОРИС',
    portraits: {
      neutral: 'assets/dialogue/boris/neutral.png',
      'light-smile': 'assets/dialogue/boris/light-smile.png',
      smile: 'assets/dialogue/boris/smile.png',
      skeptical: 'assets/dialogue/boris/skeptical.png',
      stern: 'assets/dialogue/boris/stern.png',
      angry: 'assets/dialogue/boris/angry.png',
      downcast: 'assets/dialogue/boris/downcast.png',
      rage: 'assets/dialogue/boris/rage.png',
      pleading: 'assets/dialogue/boris/pleading.png',
    },
  },
  gregor: {
    name: 'ГРЕГОР',
    portraits: {
      neutral: 'assets/dialogue/gregor/neutral.png',
      smile: 'assets/dialogue/gregor/neutral.png',
      skeptical: 'assets/dialogue/gregor/skeptical.png',
      stern: 'assets/dialogue/gregor/stern.png',
      angry: 'assets/dialogue/gregor/angry.png',
      sad: 'assets/dialogue/gregor/sad.png',
      downcast: 'assets/dialogue/gregor/downcast.png',
      rage: 'assets/dialogue/gregor/rage.png',
      pleading: 'assets/dialogue/gregor/sad.png',
    },
  },
};

/** Диалоговые сцены первой встречи с Борисом и Грегором. */
const sceneDialogues: Record<string, unknown> = {
  '51': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'gregor', emotion: 'neutral', speaker: 'РАССКАЗ', text: 'Вы называете свое имя и рассказываете им, как вас похитили.' },
      { actor: 'boris', emotion: 'neutral', text: '— Расскажите это кому-нибудь, кому не все равно. — Борис пожимает плечами; его явно не трогают ваши страдания.' },
      { actor: 'boris', emotion: 'skeptical', text: '— Послушай, мы можем вам помочь. У нас есть вещи, которые вам нужны и которые мы могли бы продать вам. Но только за определенную цену. И эта цена — доллары. Бери или уходи.' },
    ],
  },
  '131': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'light-smile', text: '— Хорошее решение. — Борис ухмыляется. — Вы, наверное, хотите знать, что происходит в этом замке! Я скажу вам это за 10 долларов.' },
    ],
  },
  '229': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'neutral', text: '— Гингрич Юрр — безумный мегаломаньяк, одержимый идеей мирового господства. В своем извращенном уме он считает, что единственный способ сделать это — возглавить армию зомби и завоевать человечество.' },
      { actor: 'boris', emotion: 'neutral', text: '— Юрр презирает всех людей, терпит только своих ученых и нескольких слуг, да и то по необходимости. Ученые годами экспериментировали в его подземной лаборатории, разрабатывая мутаген. Они обнаружили, что могут превращать физически слабых людей в безмозглых зомби, вводя им зараженную кровь.' },
      { actor: 'boris', emotion: 'stern', text: '— За последний год приспешники Юрра похитили сотни жертв. Их держали взаперти и морили голодом, пока они не ослабели настолько, чтобы стать материалом для армии зомби. Зомби содержатся под землей в полутьме, в огромных подвалах. Некоторым иногда позволяют побродить по замку для развлечения Юрра.' },
      { actor: 'boris', emotion: 'stern', text: '— Неудивительно, что мы хотим убраться отсюда до наступления этого дня. — Борис хмурится. — Мы заработали здесь приличные деньги, но нам не разрешают уехать. Мы с Грегором надеемся подкупить одного из ученых, чтобы он вытащил нас из этой дыры. Это будет настоящий Армагеддон, когда Юрр выпустит своих зомби наружу.' },
      { actor: 'boris', emotion: 'angry', text: '— Но, может быть, вы хотите остановить его? Это трудная задача, но не невозможная. Вам придется убить его зомби. Каждого из них. Вы должны убить их всех. Если не убьете всех, мы все обречены. И вы тоже.' },
      { speaker: 'РАССКАЗ', text: 'Невероятные слова Бориса эхом звенят у вас в голове. То, что он рассказал о Юрре, кажется безумием, но, может быть, это правда? Может быть, это зомби толкали вас во дворе, когда вы приехали? Нашли ли вы, по иронии судьбы, мифологических существ, которых так долго искали? Или они вот-вот найдут вас?' },
      { speaker: 'ВЫ', text: 'Вы улыбаетесь Борису и говорите ему, что вам нечего терять и что сделаете это — или умрете, пытаясь.' },
      { actor: 'boris', emotion: 'neutral', text: '— Один совет, прежде чем начнете убивать зомби, незнакомец. — Борис смотрит на ваши запястья. — Смотрите, чтобы на открытые раны не попала кровь зомби, иначе вы тоже заразитесь. Вирус зомби очень заразен.' },
    ],
  },
  '329': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'neutral', text: '— На данный момент у нас не так много запасов, но вы можете воспользоваться тем, что есть. Извините, но мне придется обвинить вас в краже. Если какой-нибудь предмет пропадет и Юрр узнает об этом, нас тут же превратят в зомби.' },
      { actor: 'boris', emotion: 'light-smile', text: '— Здесь все стоит доллар. У нас есть резиновые перчатки, мизинчиковые батарейки, ножовки, отвертки, карандаши, стальные шкивы, увеличительные стекла, магниты, шнурки, рыболовные крючки, солнцезащитные очки, точилки для ножей, клей, упаковочная лента и ножницы. Немного смешанный набор, но вот все, что у нас есть. Что бы вы хотели купить?' },
      { speaker: 'РАССКАЗ', text: 'Купите, что хотите, и заплатите 1 доллар за каждый предмет.' },
    ],
  },
  '284': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'stern', text: '— Я бы на вашем месте этого не делал. — Борис смотрит на вас, когда вы делаете шаг ему навстречу. — Уверяю вас, я вполне способен постоять за себя.' },
    ],
  },
  '28': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'smile', text: '— У нас нет провизии на продажу, но мы с Грегором рады поделиться своими скудными запасами. — Борис протягивает вам плитку шоколада и бутылку воды.' },
      { speaker: 'РАССКАЗ', text: 'Вы съедаете шоколад и глотаете воду. Восстановите 3 очка Выносливости. Вы благодарите этих людей за помощь, прощаетесь и идете к двери в дальней стене.' },
      { actor: 'boris', emotion: 'angry', text: '— Убейте их всех. Вы должны убить их всех! — звучит вам вслед голос Бориса.' },
    ],
  },
};

const dialogueChoiceLabels: Record<string, Record<string, string>> = {
  '51': { 'choice-0': 'Купить что-нибудь', 'choice-1': 'Направиться к дальней двери', 'choice-2': 'Сразиться с мужчинами' },
  '131': { 'choice-0': 'Заплатить 10 долларов за информацию', 'choice-1': 'Не платить и уйти', 'choice-2': 'Сразиться с мужчинами' },
  '229': { 'choice-0': 'Спросить о полезных вещах', 'choice-1': 'Попрощаться и уйти' },
  '329': { 'choice-0': 'Спросить о провизии', 'choice-1': 'Попрощаться и уйти' },
  '284': { 'choice-0': 'Напасть на Бориса', 'choice-1': 'Отступить к двери' },
};

function convertScene(key: string, scene: Scene): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: key,
    title: scene.title,
    text: scene.text,
  };
  if (scene.image) out.image = scene.image;
  if (scene.mood && game.moods?.[scene.mood]) {
    const tracks = game.moods[scene.mood];
    const list = Array.isArray(tracks) ? tracks : tracks ? [tracks] : [];
    if (list[0]) out.music = list[0];
    if (list.length > 1) out.musicTracks = list;
  }
  if (scene.prop?.image) out.prop = { image: scene.prop.image, ...(scene.prop.alt ? { alt: scene.prop.alt } : {}) };
  if (!out.prop && scenePropOverrides[key]) out.prop = scenePropOverrides[key];
  const propSet = scenePropSets[key];
  if (propSet) {
    delete out.prop;
    out.props = propSet.props;
  }
  if (sceneDialogues[key]) {
    out.view = 'dialogue';
    out.dialogue = sceneDialogues[key];
  }
  if (scene.ending) out.ending = true;
  const onEnter = effectsFromOld(scene.onEnter, key);
  if (onEnter.length) out.onEnter = onEnter;
  const entryRoll = onEnter.find((effect) => effect.type === 'roll_counter' && typeof effect.id === 'string' && typeof effect.formula === 'string');
  if (entryRoll && typeof scene.next === 'string' && !out.roll) {
    out.onEnter = onEnter.filter((effect) => effect !== entryRoll);
    const formula = String(entryRoll.formula);
    out.roll = {
      formula: formula.replace(/^-/, ''),
      counter: { id: String(entryRoll.id), mode: formula.startsWith('-') ? 'subtract' : 'add' },
      outcomes: [{ to: scene.next }],
    };
  }

  if (scene.attrition) {
    out.activity = {
      type: 'zombie-attrition',
      config: {
        formula: scene.attrition.formula,
        count: 27,
        encounterId: 'zombie-horde-17',
        ...(scene.attrition.consume ? { consume: scene.attrition.consume } : {}),
        ...(scene.attrition.next ? { next: scene.attrition.next } : {}),
        ...(scene.attrition.empty ? { empty: scene.attrition.empty } : {}),
        ...(scene.attrition.animation ? { animation: scene.attrition.animation } : {}),
        ...(scene.attrition.choices?.length ? {
          choices: scene.attrition.choices.map((choice) => ({ label: choice.label, to: choice.goto })),
        } : {}),
      },
    };
  }
  const combat = game.combat?.[key];
  if (combat) out.activity = combatActivity(combat, key);
  else {
    const check = game.checks?.[key];
    if (check) {
      out.activity = {
        type: 'check',
        config: {
          formula: '2d6',
          stat: check.stat ?? 'stamina',
          difficulty: check.difficulty ?? 0,
          success: check.success,
          failure: check.failure,
        },
      };
    }
  }

  const attritionChoices = scene.attrition?.choices ?? [];
  const choices = [...(scene.choices ?? []), ...attritionChoices].map((choice, index) => {
    const mapped: Record<string, unknown> = {
      id: `choice-${index}`,
      label: choice.label,
      ...(choice.letter ? { letter: choice.letter } : {}),
      to: choice.goto,
    };
    const cond = condition(choice.if);
    if (cond) mapped.if = cond;
    const effects = choiceEffects(choice);
    if (effects.length) mapped.effects = effects;
    return mapped;
  });

  // Магазин: покупка остаётся в той же сцене, уход — обычные choices.
  if (scene.shop?.length) {
    const currency = scene.shopCurrencyItem ?? 'money';
    for (const [index, offer] of scene.shop.entries()) {
      const title = game.items?.[offer.item]?.title ?? offer.item;
      const price = offer.price;
      const bought = `shop_bought_${index}_${offer.item}`;
      choices.unshift({
        id: `shop-${index}-${offer.item}`,
        label: `Купить: ${title} — ${price} ${scene.shopCurrency ?? '$'}`,
        to: key,
        if: { all: [{ item: { id: currency, min: price } }, { not: { flag: { id: bought } } }] },
        effects: [
          { type: 'add_item', id: currency, count: -price },
          { type: 'add_item', id: offer.item, count: 1 },
          { type: 'set_flag', id: bought, value: true },
        ],
      });
    }
  }
  if (choices.length) out.choices = choices;
  const labelOverrides = dialogueChoiceLabels[key];
  if (labelOverrides && Array.isArray(out.choices)) {
    for (const choice of out.choices as Array<Record<string, unknown>>) {
      const label = labelOverrides[String(choice.id)];
      if (label) choice.label = label;
    }
  }
  if (propSet?.openProps) {
    for (const choice of choices) {
      const propId = propSet.openProps[String(choice.id)];
      if (propId) (choice as Record<string, unknown>).openProp = propId;
    }
  }

  const next = scene.next;
  if (typeof next === 'string') out.next = next;
  else if (next && typeof next === 'object') {
    out.roll = {
      formula: next.roll,
      outcomes: next.outcomes.map((outcome) => ({
        ...(outcome.min !== undefined ? { min: outcome.min } : {}),
        ...(outcome.max !== undefined ? { max: outcome.max } : {}),
        to: outcome.goto,
      })),
    };
  }
  // Attrition: сохраняем хотя бы переходы, даже если сам бросок урона
  // пока не реализован отдельной activity.
  if (scene.attrition?.next && !out.next && !out.roll) out.next = scene.attrition.next;
  return out;
}

const scenes: Record<string, unknown> = {};
/** Служебная инструкция и осиротевший §335 в книгу не входят. */
const EXCLUDED_SCENES = new Set(['rules', '335']);
for (const [key, scene] of Object.entries(game.scenes)) {
  if (EXCLUDED_SCENES.has(key)) continue;
  const converted = convertScene(key, scene);
  if (scene.attrition?.choices?.length && converted.activity && Array.isArray(converted.choices)) {
    const preId = `${key}-prebattle`;
    const choiceId = `${key}-choice`;
    const activity = converted.activity as { config: Record<string, unknown> };
    const choices = converted.choices as Array<Record<string, unknown>>;
    const firstTarget = scene.attrition.choices[0]?.goto ?? scene.attrition.next;
    if (key === '200' && choices[0]) {
      // §200: первый гранатный эффект срабатывает сразу при входе.
      // После него показываем выбор: вторая граната или другое оружие.
      choices[0].to = preId;
      delete choices[0].effects;
      const mainConfig: Record<string, unknown> = { ...activity.config, next: choiceId, autoStart: true };
      delete mainConfig.choices;
      converted.activity = { ...activity, config: mainConfig, autoStart: true };
      converted.choices = [];
      scenes[choiceId] = {
        id: choiceId,
        title: scene.title,
        text: scene.text,
        choices,
      };
      if (firstTarget) {
        const preConfig: Record<string, unknown> = { ...activity.config, next: firstTarget };
        delete preConfig.choices;
        scenes[preId] = {
          id: preId,
          title: scene.title,
          text: '',
          activity: { ...activity, config: preConfig, autoStart: true },
        };
      }
    } else {
      delete converted.activity;
      if (firstTarget && choices[0]) {
        choices[0].to = preId;
        delete choices[0].effects;
        const preConfig: Record<string, unknown> = { ...activity.config, next: firstTarget };
        delete preConfig.choices;
        scenes[preId] = {
          id: preId,
          title: scene.title,
          text: '',
          activity: { ...activity, config: preConfig, autoStart: true },
        };
      }
    }
  }
  scenes[key] = converted;
}
const attritionCombat = scenes['17'] as { activity?: { autoStart?: boolean } } | undefined;
if (attritionCombat?.activity) attritionCombat.activity.autoStart = true;
scenes.__death = {
  id: '__death',
  title: 'Смерть',
  text: 'Ваше приключение закончилось.',
  ending: true,
};

const initialCounters = {
  ...Object.fromEntries(Object.entries(game.stats ?? {}).map(([id, def]) => [id, def.initial ?? 0])),
};
const initialItems = { ...(game.startItems ?? {}) };
const story = {
  format: 'story/1',
  effects: Object.fromEntries(
    Object.entries(game.effects ?? {}).map(([id, effect]) => [
      id,
      {
        title: effect.title,
        ...(effect.description ? { description: effect.description } : {}),
        ...(effect.icon ? { icon: effect.icon } : {}),
        ...(effect.modifiers?.player_damage !== undefined ? { value: effect.modifiers.player_damage } : {}),
      },
    ]),
  ),
  items: Object.fromEntries(
    Object.entries(game.items ?? {}).map(([id, item]) => [
      id,
      {
        title: item.title,
        ...(item.description ? { description: item.description } : {}),
        ...(item.damage ? { damage: String(item.damage) } : {}),
        ...(item.ammo ? { ammo: item.ammo } : {}),
        ...(itemIcons[id]
          ? { icon: itemIcons[id] }
          : weaponIcons[id]
            ? { icon: `assets/weapons/${weaponIcons[id]}` }
            : {}),
      },
    ]),
  ),
  encounters: {
    'zombie-horde-17': { name: 'Зомби без оружия', count: 27, max: 27 },
  },
  stats: Object.fromEntries(
    Object.entries(game.stats ?? {}).map(([id, stat]) => [
      id,
      {
        ...(stat.title ? { title: stat.title } : {}),
        ...(stat.initial !== undefined ? { initial: stat.initial } : {}),
        ...(stat.max !== undefined ? { max: stat.max } : {}),
        ...(stat.roll ? { roll: stat.roll } : {}),
        ...(stat.vital ? { vital: true } : {}),
        ...(stat.show !== undefined ? { show: stat.show } : {}),
      },
    ]),
  ),
  scenes,
};
const manifest = {
  format: 'game/1',
  id: 'zombie-blood',
  title: game.title,
  author: game.author ?? 'Ян Ливингстон',
  entry: game.start,
  presentation: 'classic',
  initial: {
    playerName: 'Выживший',
    counters: initialCounters,
    items: initialItems,
  },
};

mkdirSync(root, { recursive: true });
writeFileSync(resolve(root, 'game.yaml'), stringifyYaml(manifest), 'utf8');
writeFileSync(resolve(root, 'story.yaml'), stringifyYaml(story), 'utf8');
console.log(`converted: scenes=${Object.keys(scenes).length}, combats=${Object.keys(game.combat ?? {}).length}, rolls=${Object.values(game.scenes).filter((s) => s.next && typeof s.next !== 'string').length}`);
