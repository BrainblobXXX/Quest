import type { MechanicPlugin, PluginContext, PluginEvent, PluginResult } from '../../../core/plugin';
import taphophobiaSchema from './taphophobia.schema.json';
import type { CoreActivityAction, CoreActivityLayout, CoreActivityStatusItem, CoreViewNode, CoreViewModel } from '../../../core/view';
import type { CoreEffect } from '../../../core/types';
import { fishingChanceHit } from '../../../mechanics/fishingChance';

export type TaphophobiaMode =
  | 'coffin'
  | 'nails'
  | 'breath'
  | 'phone'
  | 'fire'
  | 'cuffs'
  | 'wound'
  | 'lock'
  | 'pick'
  | 'combine'
  | 'radio'
  | 'therapy'
  | 'inspect'
  | 'roulette';

export type TaphophobiaNail = {
  asset?: string;
  /** Начальное состояние гвоздя: 0 — забит, 1 — наполовину, 2 — уже вытащен. */
  initialState?: number;
  /** Ширина зелёной зоны в градусах при первом вытаскивании. */
  greenDegrees?: number;
  /** Скорость метки, градусов в секунду. */
  speed?: number;
};

export type TaphophobiaContact = {
  id: string;
  label: string;
  /** Номер/подпись контакта в списке. */
  number?: string;
  reply?: string;
  target?: boolean;
  /** Переход в конкретную сцену после выбора контакта. */
  route?: string;
};

export type TaphophobiaQuestion = {
  prompt: string;
  options: string[];
  answer: number;
};

export type TaphophobiaHotspot = {
  id: string;
  label: string;
  detail?: string;
  required?: boolean;
};

export type TaphophobiaConfig = {
  mode: TaphophobiaMode;
  success: string;
  failure?: string;
  successFlag?: string;
  failureFlag?: string;
  /** Куда вернуть после не смертельного провала дыхательной активности. */
  failureWarning?: string;
  title?: string;
  stageTitle?: string;
  stageDetail?: string;
  intro?: string;
  /** Требуемое число успешных действий для тайминговых мини-игр. */
  steps?: number;
  /** Обучающий режим: подсказки объясняют управление. */
  tutorial?: boolean;
  /** Базовый шанс попадания в зелёную зону (0..1). */
  chance?: number;
  maxMisses?: number;
  /** Рана: сколько крови тратится за каждый промах. */
  bloodCost?: number;
  /** Рана: границы зелёной зоны натяжения (0..100). */
  tensionMin?: number;
  tensionMax?: number;
  /** Рана: скорость роста натяжения в единицах в секунду. */
  tensionSpeed?: number;
  /** Рана: кадры перевязки (слабый/натяжение/фиксация). */
  bandageAssets?: string[];
  /** Флаг, который снимается при успешном завершении активности. */
  successClearFlag?: string;
  /** Гвозди: четыре гвоздя с разной шириной зелёной зоны. */
  nails?: TaphophobiaNail[];
  /** Телефон: варианты звонков. */
  contacts?: TaphophobiaContact[];
  /** Телефон: PIN-код и стартовый экран. */
  pin?: string;
  /** Телефон: куда перейти после правильного PIN (если не открывать контакты). */
  pinUnlockTarget?: string;
  /** Телефон: сколько неверных попыток PIN допускается до блокировки. */
  pinAttempts?: number;
  /** Телефон: подсказки-воспоминания; первая видна до первой попытки. */
  pinHints?: string[];
  startScreen?: 'pin' | 'contacts';
  /** Телефон: ассет корпуса/экрана. */
  phoneAsset?: string;
  /** Локация/замок: код. */
  code?: string;
  /** Комбинирование: предметы и рецепт. */
  items?: { id: string; label: string }[];
  recipes?: string[][];
  recipe?: string[];
  reward?: string;
  rewardCount?: number;
  /** Викторины: радио, терапия, вопросы. */
  questions?: TaphophobiaQuestion[];
  minCorrect?: number;
  /** Осмотр: горячие точки. */
  hotspots?: TaphophobiaHotspot[];
  /** Рулетка: 6 камор, ход игрока или распорядителя. */
  chambers?: number;
  /** Рулетка: количество патронов в барабане. */
  bulletCount?: number;
  /** Рулетка: чей ход. */
  turn?: 'player' | 'host';
  /** Рулетка: ассет пистолета. */
  pistolAsset?: string;
  /** Рулетка: выстрел в охранника. */
  guardTarget?: string;
  /** Рулетка: двойной выстрел в себя. */
  doubleTarget?: string;
  /** Отмычка: ассет корпуса замка. */
  lockAsset?: string;
  /** Отмычка: ассет самой отмычки. */
  pickAsset?: string;
  /** Отмычка: допуск попадания штифта в нужную зону (0..100). */
  pickTolerance?: number;
};

export type TaphophobiaState = {
  config: TaphophobiaConfig;
  mode: TaphophobiaMode;
  phase: 'active' | 'done';
  outcome?: 'success' | 'failure';
  log: string[];
  oxygen: number;
  panic: number;
  charge: number;
  blood: number;
  progress: number;
  misses: number;
  attempts: number;
  entered: string;
  selected: string[];
  found: string[];
  questionIndex: number;
  correct: number;
  chamber: number;
  pulls: number;
  message: string;
  phoneScreen: 'pin' | 'contacts';
  nailProgress: number[];
  nailGreenCenters: number[];
  nailSelected: number | null;
  pickPosition: number;
  pickTargets: number[];
};

const TIMING_MODES: readonly TaphophobiaMode[] = ['breath', 'fire', 'cuffs', 'wound'];

const DEFAULT_TITLES: Record<TaphophobiaMode, string> = {
  coffin: 'ГРОБ',
  nails: 'ГВОЗДИ',
  breath: 'ДЫХАНИЕ',
  phone: 'ТЕЛЕФОН',
  fire: 'СВЕЧА И ПЕЧЬ',
  cuffs: 'НАРУЧНИКИ',
  wound: 'РАНА',
  lock: 'КОДОВЫЙ ЗАМОК',
  pick: 'ОТМЫЧКА',
  combine: 'ПРЕДМЕТЫ',
  radio: 'РАДИО «COOL FM»',
  therapy: 'СЕАНС',
  inspect: 'ОСМОТР',
  roulette: 'ИГРА',
};

const DEFAULT_GLYPHS: Record<TaphophobiaMode, string> = {
  coffin: '✟',
  nails: '⛏',
  breath: '◉',
  phone: '☎',
  fire: '✦',
  cuffs: '⛓',
  wound: '✚',
  lock: '⌘',
  pick: '⌁',
  combine: '✧',
  radio: '♬',
  therapy: '◈',
  inspect: '⌕',
  roulette: '✹',
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Единый дефолт шагов для режимов, чтобы view и логика не расходились. */
function stepsFor(config: TaphophobiaConfig, mode: TaphophobiaMode): number {
  if (mode === 'breath') return Math.max(1, asNumber(config.steps, 3));
  if (mode === 'pick') return Math.max(1, asNumber(config.steps, 4));
  return Math.max(1, asNumber(config.steps, 2));
}

function counter(ctx: PluginContext, id: string, fallback: number): number {
  const value = ctx.counters[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function modeOf(state: TaphophobiaState): TaphophobiaMode {
  return state.config.mode;
}

function timingChance(state: TaphophobiaState): number {
  return clamp(asNumber(state.config.chance, 0.5), 0.05, 0.95);
}

function addPanic(state: TaphophobiaState, amount: number, ctx: PluginContext): void {
  const multiplier = ctx.flags.effect_stress_vulnerable === true ? 2 : 1;
  state.panic = clamp(state.panic + amount * multiplier, 0, 100);
}

function woundBounds(config: TaphophobiaConfig): { min: number; max: number } {
  const chance = clamp(asNumber(config.chance, 0.5), 0.05, 0.95);
  const half = chance * 30;
  const min = clamp(asNumber(config.tensionMin, 70 - half), 0, 100);
  const max = clamp(asNumber(config.tensionMax, 70 + half), min + 1, 100);
  return { min, max: Math.max(min + 1, max) };
}

const DEFAULT_BANDAGE_ASSETS = [
  'assets/wound/bandage-1.webp',
  'assets/wound/bandage-2.webp',
  'assets/wound/bandage-3.webp',
];

function bandageAssetsOf(config: TaphophobiaConfig): string[] {
  return Array.isArray(config.bandageAssets) && config.bandageAssets.length > 0
    ? config.bandageAssets
    : DEFAULT_BANDAGE_ASSETS;
}

function addLog(state: TaphophobiaState, line: string): void {
  state.log = [...state.log.slice(-16), line];
}

function finish(
  state: TaphophobiaState,
  outcome: 'success' | 'failure',
  ctx: PluginContext,
  extra?: { reward?: string; rewardCount?: number; target?: string },
): PluginResult<TaphophobiaState> {
  const config = state.config;
  const target = extra?.target ?? (outcome === 'success' ? config.success : (config.failure ?? config.success));
  const effects: CoreEffect[] = [
    { type: 'set_counter', id: 'oxygen', value: clamp(Math.round(state.oxygen), 0, 100) },
    { type: 'set_counter', id: 'panic', value: clamp(Math.round(state.panic), 0, 100) },
    { type: 'set_counter', id: 'charge', value: clamp(Math.round(state.charge), 0, 5) },
    { type: 'set_counter', id: 'blood', value: clamp(Math.round(state.blood), 0, 100) },
  ];
  const flag = outcome === 'success' ? config.successFlag : config.failureFlag;
  if (flag) effects.push({ type: 'set_flag', id: flag, value: true });
  if (outcome === 'success' && config.successClearFlag) {
    effects.push({ type: 'set_flag', id: config.successClearFlag, value: false });
  }
  const reward = extra?.reward ?? (outcome === 'success' ? config.reward : undefined);
  if (reward) effects.push({ type: 'add_item', id: reward, count: extra?.rewardCount ?? config.rewardCount ?? 1 });
  effects.push({ type: 'goto', scene: target });
  const next: TaphophobiaState = { ...state, phase: 'done', outcome };
  return {
    state: next,
    effects,
    status: 'completed',
    outcome: { result: outcome, mode: state.mode },
  };
}

function fail(state: TaphophobiaState, line: string, ctx: PluginContext): PluginResult<TaphophobiaState> {
  addLog(state, line);
  return finish(state, 'failure', ctx);
}

function succeed(state: TaphophobiaState, line: string, ctx: PluginContext, extra?: { reward?: string; rewardCount?: number; target?: string }): PluginResult<TaphophobiaState> {
  addLog(state, line);
  return finish(state, 'success', ctx, extra);
}

function timingAction(state: TaphophobiaState, event: PluginEvent, ctx: PluginContext): PluginResult<TaphophobiaState> | undefined {
  if (!TIMING_MODES.includes(state.mode) || !event.type.startsWith('stop-chance:')) return undefined;
  const position = Number(event.type.slice('stop-chance:'.length));
  if (!Number.isFinite(position)) return { state, effects: [], status: 'active' };
  const hit = fishingChanceHit(timingChance(state), position);
  const steps = stepsFor(state.config, state.mode);
  const maxMisses = Math.max(1, asNumber(state.config.maxMisses, 3));
  if (hit) {
    state.progress += 1;
    addLog(state, 'ПОЛУЧИЛОСЬ.');
    if (state.progress >= steps) {
      return succeed(state, state.mode === 'breath' ? 'Дыхание выровнялось.' : 'Дело сделано.', ctx);
    }
    state.message = `Шаг ${state.progress} из ${steps}.`;
    return { state, effects: [], status: 'active' };
  }
  state.misses += 1;
  addPanic(state, 8, ctx);
  addLog(state, 'СБИЛИСЬ. Попробуйте ещё раз.');
  if (state.mode === 'wound') {
    const bloodCost = Math.max(0, asNumber(state.config.bloodCost, 10));
    state.blood = clamp(state.blood - bloodCost, 0, 100);
    addLog(state, `Кровь уходит: ${state.blood}/100.`);
    if (state.blood <= 0) {
      return fail(state, 'Кровь больше не может ждать.', ctx);
    }
  }
  if (state.misses >= maxMisses) {
    if (state.mode === 'wound' && state.config.failureWarning) {
      return finish(state, 'failure', ctx, { target: state.config.failureWarning });
    }
    return fail(state, 'Больше не получается.', ctx);
  }
  state.message = `Промахов: ${state.misses} из ${maxMisses}.`;
  return { state, effects: [], status: 'active' };
}

function contactsOf(config: TaphophobiaConfig): TaphophobiaContact[] {
  return Array.isArray(config.contacts) ? config.contacts : [];
}

const DEFAULT_NAILS: readonly TaphophobiaNail[] = [
  { asset: 'assets/coffin/nail.webp', greenDegrees: 80, speed: 150 },
  { asset: 'assets/coffin/nail.webp', greenDegrees: 64, speed: 150 },
  { asset: 'assets/coffin/nail.webp', greenDegrees: 48, speed: 150 },
  { asset: 'assets/coffin/nail.webp', greenDegrees: 36, speed: 150 },
];

function nailsOf(config: TaphophobiaConfig): TaphophobiaNail[] {
  return Array.isArray(config.nails) && config.nails.length > 0
    ? config.nails
    : [...DEFAULT_NAILS];
}

function phoneActions(state: TaphophobiaState): CoreActivityAction[] {
  if (state.phoneScreen === 'pin') {
    const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    return [
      ...digits.map((digit) => ({
        id: `phone:digit:${digit}`,
        label: digit,
        shortcut: digit,
        tone: 'secondary' as const,
      })),
      { id: 'phone:clear', label: 'СТЕРЕТЬ', tone: 'danger' as const },
    ];
  }
  const contacts = contactsOf(state.config);
  return contacts.map((contact, index) => ({
    id: `call:${contact.id}`,
    label: contact.label,
    detail: contact.number,
    shortcut: String.fromCharCode(65 + index),
    tone: contact.target || contact.route ? 'primary' : 'secondary',
    disabled: state.charge <= 0,
  }));
}

function quizActions(state: TaphophobiaState): CoreActivityAction[] {
  const question = state.config.questions?.[state.questionIndex];
  if (!question) return [];
  return question.options.map((option, index) => ({
    id: `answer:${index}`,
    label: option,
    shortcut: String.fromCharCode(65 + index),
    tone: 'secondary',
  }));
}

function buildView(state: TaphophobiaState): CoreViewModel {
  const mode = modeOf(state);
  const config = state.config;
  const steps = stepsFor(config, mode);
  const maxMisses = Math.max(1, asNumber(config.maxMisses, 3));
  const actions: CoreActivityAction[] = [];
  let stopChance: CoreActivityLayout['stopChance'];

  if (mode === 'coffin') {
    const progress = clamp(state.progress, 0, 3);
    actions.push(
      { id: 'coffin:nails', label: 'ВЫТАЩИТЬ ГВОЗДИ ПРЯЖКОЙ', tone: 'primary', shortcut: 'A', disabled: progress >= 3 },
      { id: 'coffin:kick', label: 'УДАРИТЬ ПО КРЫШКЕ', tone: 'secondary', shortcut: 'B', disabled: progress >= 3 },
      { id: 'coffin:rest', label: 'ПЕРЕВЕСТИ ДУХ', tone: 'secondary', shortcut: 'C' },
      { id: 'coffin:push', label: 'РАЗДВИНУТЬ ДОСКИ', tone: 'primary', shortcut: 'D', disabled: progress < 2 },
    );
  } else if (mode === 'nails') {
    const nails = nailsOf(config);
    nails.forEach((_, index) => {
      actions.push({
        id: `nail:select:${index}`,
        label: `ГВОЗДЬ ${index + 1}`,
        shortcut: String(index + 1),
        tone: state.nailSelected === index ? 'primary' : 'secondary',
        disabled: (state.nailProgress[index] ?? 0) >= 2,
      });
    });
  } else if (TIMING_MODES.includes(mode) && mode !== 'wound') {
    const labels: Record<string, string[]> = {
      breath: ['ВДОХ', 'ЗАДЕРЖКА', 'ВЫДОХ'],
      fire: ['УДЕРЖАТЬ ПЛАМЯ', 'НЕ ДАТЬ ПОГАСНУТЬ', 'ПОДБРОСИТЬ ТОПЛИВО'],
      cuffs: ['НАГРЕТЬ ПЛАСТИК', 'НЕ ОБЖЕЧЬСЯ', 'ПЕРЕТЕРЕТЬ СТЯЖКУ'],
      wound: ['ЗАТЯНУТЬ ЖГУТ', 'НЕ ОСЛАБИТЬ', 'ПРОВЕРИТЬ ПУЛЬС'],
      pick: ['НАЙТИ ШТИФТ', 'ПОВЕРНУТЬ ОТМЫЧКУ', 'ЗАФИКСИРОВАТЬ ЗАМОК'],
    };
    const sequence = labels[mode] ?? ['ДЕЙСТВОВАТЬ'];
    const label = sequence[state.progress % sequence.length] ?? 'ДЕЙСТВОВАТЬ';
    stopChance = {
      action: 'stop-chance',
      chance: timingChance(state),
      label,
      hint: mode === 'breath'
        ? config.tutorial
          ? 'Обучение: дождитесь зелёной точки в области сердца и нажмите.'
          : 'Слушайте сердце: зелёная точка — момент нажать.'
        : 'Нажмите, когда маркер в зелёной зоне.',
      speed: mode === 'breath' ? 95 : 135,
      fatigued: state.misses >= maxMisses - 1,
      fatigue: state.misses,
      maxFatigue: maxMisses,
      tutorial: Boolean(config.tutorial),
    };
    if (mode !== 'breath') {
      actions.push({ id: 'timing:cancel', label: 'ОТСТУПИТЬ', tone: 'danger', shortcut: 'B' });
    }
  } else if (mode === 'phone') {
    actions.push(...phoneActions(state));
  } else if (mode === 'pick') {
    actions.push(
      { id: 'pick:fix', label: 'ЗАФИКСИРОВАТЬ', tone: 'primary', shortcut: 'A' },
      { id: 'timing:cancel', label: 'ОТСТУПИТЬ', tone: 'danger', shortcut: 'B' },
    );
  } else if (mode === 'lock') {
    const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    digits.forEach((digit, index) => {
      actions.push({
        id: `digit:${digit}`,
        label: `ВВЕСТИ ${digit}`,
        shortcut: index < 9 ? String(index + 1) : '0',
        tone: 'secondary',
      });
    });
    actions.push({ id: 'lock:clear', label: 'СТЕРЕТЬ ВВОД', tone: 'danger', shortcut: 'C' });
  } else if (mode === 'combine') {
    for (const item of config.items ?? []) {
      const selected = state.selected.includes(item.id);
      actions.push({
        id: `combine:${item.id}`,
        label: `${selected ? 'УБРАТЬ' : 'ВЗЯТЬ'}: ${item.label.toUpperCase()}`,
        tone: selected ? 'primary' : 'secondary',
      });
    }
    if (config.failure) actions.push({ id: 'combine:cancel', label: 'ОТКАЗАТЬСЯ', tone: 'danger' });
  } else if (mode === 'radio' || mode === 'therapy') {
    actions.push(...quizActions(state));
  } else if (mode === 'inspect') {
    for (const spot of config.hotspots ?? []) {
      const found = state.found.includes(spot.id);
      actions.push({
        id: `inspect:${spot.id}`,
        label: found ? `НАЙДЕНО: ${spot.label.toUpperCase()}` : `ОСМОТРЕТЬ: ${spot.label.toUpperCase()}`,
        tone: found ? 'secondary' : 'primary',
        disabled: found,
      });
    }
  } else if (mode === 'roulette') {
    if ((config.turn ?? 'player') === 'host') {
      actions.push({ id: 'roulette:host', label: 'ВЫСТРЕЛ РАСПОРЯДИТЕЛЯ', tone: 'danger', shortcut: 'A' });
    } else {
      actions.push({ id: 'roulette:fire', label: 'СПУСТИТЬ КУРОК', tone: 'danger', shortcut: 'A' });
      if (config.guardTarget) actions.push({ id: 'roulette:guard', label: 'ВЫСТРЕЛИТЬ В ОХРАННИКА', tone: 'secondary', shortcut: 'B' });
      if (config.doubleTarget) actions.push({ id: 'roulette:double', label: 'ВЫСТРЕЛИТЬ В СЕБЯ ДВА РАЗА', tone: 'secondary', shortcut: 'C' });
    }
  }

  const status: CoreActivityStatusItem[] = [
    { label: 'КИСЛОРОД', value: Math.round(state.oxygen), max: 100 },
    { label: 'ПАНИКА', value: Math.round(state.panic), max: 100, tone: state.panic >= 75 ? 'danger' : 'normal' },
    { label: 'ЗАРЯД', value: Math.round(state.charge), max: 5, tone: state.charge <= 1 ? 'danger' : 'normal' },
    { label: 'КРОВЬ', value: Math.round(state.blood), max: 100 },
  ];

  if (mode === 'phone') {
    status.splice(2, 1, { label: 'СВЯЗЬ', value: Math.round(state.charge), max: 5, tone: state.charge <= 1 ? 'danger' : 'normal' });
  }
  if (mode === 'coffin') {
    status.push({ label: 'ГВОЗДИ', value: clamp(state.progress, 0, 3), max: 3 });
  }
  if (mode === 'nails') {
    const nails = nailsOf(config);
    status.push({ label: 'ГВОЗДИ', value: nails.filter((_, index) => (state.nailProgress[index] ?? 0) >= 2).length, max: nails.length });
  }
  if (mode === 'lock') {
    status.push({ label: 'ПОПЫТКИ', value: state.attempts, max: 3 });
  }
  if (mode === 'pick') {
    status.push({ label: 'ШТИФТЫ', value: clamp(state.progress, 0, steps), max: steps });
  }
  if (mode === 'radio' || mode === 'therapy') {
    status.push({ label: 'ВОПРОС', value: Math.min(state.questionIndex + 1, config.questions?.length ?? 1), max: config.questions?.length ?? 1 });
  }
  if (mode === 'inspect') {
    status.push({ label: 'НАЙДЕНО', value: state.found.length, max: config.hotspots?.length ?? 1 });
  }
  if (mode === 'roulette') {
    const chambers = Math.max(1, asNumber(config.chambers, 6));
    const bullets = Math.max(0, Math.min(chambers, asNumber(config.bulletCount, 1)));
    status.push({ label: 'ПАТРОНЫ', value: bullets, max: chambers });
  }
  if (mode === 'combine') {
    status.push({ label: 'ВЫБРАНО', value: state.selected.length, max: 2 });
  }

  const visibleStatus = config.tutorial
    ? []
    : mode === 'breath'
      ? status.filter((item) => item.label === 'КИСЛОРОД' || item.label === 'ПАНИКА')
      : status;
  const stageTitle = config.stageTitle ?? DEFAULT_TITLES[mode];
  const detail = mode === 'phone' ? state.message : (config.stageDetail ?? state.message);
  const node: CoreViewNode = {
    type: 'activity',
    presentation: 'taphophobia',
    layout: {
      status: visibleStatus,
      log: state.log,
      stage: {
        kind: mode,
        title: stageTitle,
        detail,
        glyph: DEFAULT_GLYPHS[mode],
      },
      ...(mode === 'phone' ? (() => {
        const allHints = Array.isArray(config.pinHints)
          ? config.pinHints.filter((hint): hint is string => typeof hint === 'string' && hint.trim().length > 0)
          : [];
        return {
          phone: {
            asset: config.phoneAsset ?? 'assets/dialogue/phone/phone.svg',
            screen: state.phoneScreen,
            entered: state.entered,
            pinLength: (config.pin ?? '').length,
            hints: state.phoneScreen === 'pin' ? allHints.slice(0, Math.min(allHints.length, state.attempts + 1)) : [],
            hintTotal: allHints.length,
          },
        };
      })() : {}),
      ...(mode === 'nails' ? (() => {
        const nails = nailsOf(config);
        return {
          nails: {
            items: nails.map((nail, index) => {
              const progress = state.nailProgress[index] ?? 0;
              const baseDegrees = Math.max(4, Math.min(180, asNumber(nail.greenDegrees, 60)));
              return {
                asset: nail.asset ?? 'assets/coffin/nail.webp',
                state: progress,
                selected: state.nailSelected === index,
                greenDegrees: Math.min(180, progress === 1 ? baseDegrees * 2 : baseDegrees),
                greenCenter: state.nailGreenCenters?.[index] ?? 0,
                // Метка движется на 50% медленнее базовой скорости из конфига.
                speed: Math.max(15, asNumber(nail.speed, 150) * 0.5),
              };
            }),
            selected: state.nailSelected,
          },
        };
      })() : {}),
      ...(mode === 'wound' ? (() => {
        const bounds = woundBounds(config);
        return {
          wound: {
            safeMin: bounds.min,
            safeMax: bounds.max,
            speed: Math.max(10, asNumber(config.tensionSpeed, 42)),
            misses: state.misses,
            maxMisses: Math.max(1, asNumber(config.maxMisses, 2)),
            bandageAssets: bandageAssetsOf(config),
          },
        };
      })() : {}),
      ...(mode === 'roulette' ? (() => {
        const chambers = Math.max(1, asNumber(config.chambers, 6));
        const bullets = Math.max(0, Math.min(chambers, asNumber(config.bulletCount, 1)));
        return {
          roulette: {
            turn: config.turn ?? 'player',
            chambers,
            bullets,
            safeDegrees: 360 * ((chambers - bullets) / chambers),
            guard: Boolean(config.guardTarget),
            double: Boolean(config.doubleTarget),
            pistolAsset: config.pistolAsset ?? 'assets/roulette/pistol.webp',
          },
        };
      })() : {}),
      ...(mode === 'pick' ? (() => {
        const total = stepsFor(config, 'pick');
        const progress = clamp(state.progress, 0, total);
        const targets = Array.isArray(state.pickTargets) && state.pickTargets.length === total
          ? state.pickTargets
          : Array.from({ length: total }, () => 50);
        const position = clamp(asNumber(state.pickPosition, 50), 0, 100);
        const target = targets[Math.min(progress, total - 1)] ?? 50;
        return {
          pick: {
            position,
            progress,
            total,
            target,
            tolerance: clamp(asNumber(config.pickTolerance, 9), 1, 40),
            pins: Array.from({ length: total }, (_, index) => ({
              position: index < progress ? (targets[index] ?? 50) : index === progress ? position : 0,
              state: index < progress ? 'locked' : index === progress ? 'active' : 'idle',
            })),
            lockAsset: config.lockAsset ?? 'assets/lockpick/lock-template.webp',
            pickAsset: config.pickAsset ?? 'assets/lockpick/pick.webp',
          },
        };
      })() : {}),
      ...(stopChance ? { stopChance } : {}),
      actions,
    },
  };

  return {
    title: config.title ?? DEFAULT_TITLES[mode],
    presentation: 'taphophobia',
    body: [node],
  };
}

function createState(config: TaphophobiaConfig, ctx: PluginContext): TaphophobiaState {
  const oxygen = clamp(counter(ctx, 'oxygen', 100), 0, 100);
  const panic = clamp(counter(ctx, 'panic', 15), 0, 100);
  const charge = clamp(counter(ctx, 'charge', 5), 0, 5);
  const blood = clamp(counter(ctx, 'blood', 100), 0, 100);
  const pickSteps = stepsFor(config, config.mode);
  return {
    config,
    mode: config.mode,
    phase: 'active',
    log: [config.intro ?? '...'],
    oxygen,
    panic,
    charge,
    blood,
    progress: 0,
    misses: 0,
    attempts: 0,
    entered: '',
    selected: [],
    found: [],
    questionIndex: 0,
    correct: 0,
    chamber: 0,
    pulls: 0,
    message: config.stageDetail ?? config.intro ?? '',
    phoneScreen: config.mode === 'phone'
      ? (config.startScreen ?? (config.pin ? 'pin' : 'contacts'))
      : 'contacts',
    nailProgress: nailsOf(config).map((nail) => clamp(asNumber(nail.initialState, 0), 0, 2)),
    nailGreenCenters: nailsOf(config).map(() => (ctx.rng() * 360) % 360),
    nailSelected: null,
    pickPosition: 50,
    pickTargets: Array.from({ length: pickSteps }, () => Math.round(20 + ctx.rng() * 60)),
  };
}

function reduce(state: TaphophobiaState, event: PluginEvent, ctx: PluginContext): PluginResult<TaphophobiaState> {
  if (state.phase !== 'active') return { state, effects: [], status: 'completed' };
  // Работаем на копии: addLog и прочие мутации не должны менять входной state.
  state = { ...state };
  const mode = modeOf(state);
  const config = state.config;

  if (mode === 'breath') {
    if (event.type === 'breath:penalty') {
      if (!config.tutorial) {
        state.oxygen = clamp(state.oxygen - 8, 0, 100);
        addPanic(state, 12, ctx);
        addLog(state, 'Дыхание сбилось. Кислород уходит, паника растёт.');
      } else {
        const line = 'Ничего страшного. Попробуйте ещё раз.';
        if (state.log[state.log.length - 1] !== line) addLog(state, line);
      }
      if (!config.tutorial && (state.oxygen <= 0 || state.panic >= 100)) {
        if (config.failureWarning) {
          return finish(state, 'failure', ctx, { target: config.failureWarning });
        }
        return fail(state, 'Вы не справились с дыханием.', ctx);
      }
      return {
        state,
        effects: [
          { type: 'set_counter', id: 'oxygen', value: clamp(Math.round(state.oxygen), 0, 100) },
          { type: 'set_counter', id: 'panic', value: clamp(Math.round(state.panic), 0, 100) },
        ],
        status: 'active',
      };
    }
    if (event.type === 'breath:success') return succeed(state, 'Дыхание выровнялось.', ctx);
    if (event.type === 'breath:failure') {
      if (!config.tutorial) {
        state.oxygen = clamp(state.oxygen - 8, 0, 100);
        addPanic(state, 12, ctx);
        addLog(state, 'Дыхание сбилось. Кислород уходит, паника растёт.');
      }
      if (!config.tutorial && (state.oxygen <= 0 || state.panic >= 100)) {
        return fail(state, 'Вы не справились с дыханием.', ctx);
      }
      if (!config.tutorial && config.failureWarning) {
        return finish(state, 'failure', ctx, { target: config.failureWarning });
      }
      return fail(state, 'Вы не справились с дыханием.', ctx);
    }
  }

  if (mode === 'wound') {
    if (!event.type.startsWith('wound:release:')) return { state, effects: [], status: 'active' };
    const raw = Number(event.type.slice('wound:release:'.length));
    if (!Number.isFinite(raw)) return { state, effects: [], status: 'active' };
    const value = clamp(raw, 0, 100);
    const bounds = woundBounds(config);
    if (value >= bounds.min && value <= bounds.max) {
      state.progress = Math.min(Math.max(1, asNumber(config.steps, 1)), state.progress + 1);
      addLog(state, 'Жгут затянут. Кровь остановлена.');
      return succeed(state, 'Кровь остановлена.', ctx);
    }
    state.misses += 1;
    addPanic(state, 8, ctx);
    const bloodCost = Math.max(0, asNumber(config.bloodCost, 10));
    state.blood = clamp(state.blood - bloodCost, 0, 100);
    addLog(state, value < bounds.min ? 'Слишком слабо — жгут не держит.' : 'Слишком туго — ткань повреждена.');
    addLog(state, `Кровь уходит: ${state.blood}/100.`);
    if (state.blood <= 0) return fail(state, 'Кровь больше не может ждать.', ctx);
    state.message = 'Жгут не затянут. Кровь продолжает уходить.';
    return {
      state,
      effects: [
        { type: 'set_counter', id: 'blood', value: clamp(Math.round(state.blood), 0, 100) },
        { type: 'set_counter', id: 'panic', value: clamp(Math.round(state.panic), 0, 100) },
      ],
      status: 'active',
    };
  }

  const timing = timingAction(state, event, ctx);
  if (timing) return timing;

  if (event.type === 'timing:cancel') {
    return fail(state, 'Вы отступаете.', ctx);
  }

  if (mode === 'pick') {
    const total = stepsFor(config, 'pick');
    if (!Array.isArray(state.pickTargets) || state.pickTargets.length !== total) {
      state.pickTargets = Array.from({ length: total }, () => Math.round(20 + ctx.rng() * 60));
    }
    const position = clamp(asNumber(state.pickPosition, 50), 0, 100);
    if (event.type.startsWith('pick:move:')) {
      const raw = Number(event.type.slice('pick:move:'.length));
      if (!Number.isFinite(raw)) return { state, effects: [], status: 'active' };
      state.pickPosition = clamp(Math.round(raw), 0, 100);
      state.message = `Штифт ${Math.min(state.progress + 1, total)} из ${total}: выберите положение.`;
      return { state, effects: [], status: 'active' };
    }
    if (event.type !== 'pick:fix') return { state, effects: [], status: 'active' };
    if (state.progress >= total) return { state, effects: [], status: 'active' };
    const target = state.pickTargets[state.progress] ?? 50;
    const tolerance = clamp(asNumber(config.pickTolerance, 9), 1, 40);
    if (Math.abs(position - target) <= tolerance) {
      state.progress += 1;
      addLog(state, `Штифт ${state.progress} зафиксирован.`);
      if (state.progress >= total) {
        return succeed(state, 'Замок щёлкает: все штифты зафиксированы.', ctx);
      }
      state.message = `Штифт ${state.progress} зафиксирован. Переходите к следующему.`;
      return { state, effects: [], status: 'active' };
    }
    addLog(state, 'Отмычка соскочила со штифта.');
    return fail(state, 'Отмычка соскочила со штифта.', ctx);
  }

  if (mode === 'coffin') {
    // Каждое действие — это время и воздух. Кислород убывает от усилия,
    // паника растёт от ударов; «перевести дух» помогает от паники, но ест воздух.
    const spendAir = (cost: number) => {
      state.oxygen = clamp(state.oxygen - cost, 0, 100);
    };
    const failFromResources = (): PluginResult<TaphophobiaState> | undefined => {
      if (state.oxygen <= 0) return fail(state, 'Кислород кончился. Земля смыкается.', ctx);
      if (state.panic >= 100) return fail(state, 'Паника захлёстывает — вы резко дёргаетесь, и земля обрушивается.', ctx);
      return undefined;
    };

    if (event.type === 'coffin:nails') {
      if (state.progress >= 3) return { state, effects: [], status: 'active' };
      state.progress += 1;
      spendAir(11);
      addPanic(state, 4, ctx);
      addLog(state, 'Вы выдираете гвоздь пряжкой ремня. Воздух уходит.');
      state.message = state.progress >= 2 ? 'Доски шатаются. Осталось толкнуть.' : 'Крышка держится на гвоздях.';
      return failFromResources() ?? { state, effects: [], status: 'active' };
    }
    if (event.type === 'coffin:kick') {
      if (state.progress >= 3) return { state, effects: [], status: 'active' };
      state.progress += 1;
      spendAir(15);
      addPanic(state, 12, ctx);
      addLog(state, 'Вы бьёте по крышке. Она трещит, а сердце колотится.');
      state.message = state.progress >= 2 ? 'Доски шатаются. Осталось толкнуть.' : 'Крышка держится на гвоздях.';
      return failFromResources() ?? { state, effects: [], status: 'active' };
    }
    if (event.type === 'coffin:rest') {
      spendAir(6);
      state.panic = clamp(state.panic - 16, 0, 100);
      addLog(state, 'Вы считаете вдохи и пытаетесь не паниковать.');
      state.message = 'Паника немного отступает, но воздух всё равно убывает.';
      return failFromResources() ?? { state, effects: [], status: 'active' };
    }
    if (event.type === 'coffin:push') {
      if (state.progress < 2) {
        spendAir(9);
        addPanic(state, 8, ctx);
        addLog(state, 'Доски ещё крепки. Вы тратите силы и воздух, но они не поддаются.');
        state.message = 'Рано толкать: нужно ослабить ещё гвозди.';
        return failFromResources() ?? { state, effects: [], status: 'active' };
      }
      return succeed(state, 'Вы раздвигаете доски и выбираетесь из гроба.', ctx);
    }
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'nails') {
    const nails = nailsOf(config);
    // Старые сохранения могли быть созданы до появления случайных зон:
    // при первом же действии назначаем им случайные центры.
    if (!Array.isArray(state.nailGreenCenters) || state.nailGreenCenters.length !== nails.length) {
      state.nailGreenCenters = nails.map(() => (ctx.rng() * 360) % 360);
    }
    if (event.type.startsWith('nail:select:')) {
      const index = Number(event.type.slice('nail:select:'.length));
      if (!Number.isInteger(index) || index < 0 || index >= nails.length) return { state, effects: [], status: 'active' };
      if ((state.nailProgress[index] ?? 0) >= 2) return { state, effects: [], status: 'active' };
      state.nailSelected = index;
      state.message = `Гвоздь ${index + 1}: выберите момент.`;
      return { state, effects: [], status: 'active' };
    }
    if (!event.type.startsWith('nail:press:')) return { state, effects: [], status: 'active' };
    const parts = event.type.split(':');
    const index = Number(parts[2]);
    const rawAngle = Number(parts[3]);
    if (!Number.isInteger(index) || index < 0 || index >= nails.length || state.nailSelected !== index || !Number.isFinite(rawAngle)) {
      return { state, effects: [], status: 'active' };
    }
    const progress = state.nailProgress[index] ?? 0;
    if (progress >= 2) return { state, effects: [], status: 'active' };
    const baseDegrees = Math.max(4, Math.min(180, asNumber(nails[index].greenDegrees, 60)));
    const greenDegrees = Math.min(180, progress === 1 ? baseDegrees * 2 : baseDegrees);
    const angle = ((rawAngle % 360) + 360) % 360;
    const center = state.nailGreenCenters?.[index] ?? 0;
    const distance = Math.min((angle - center + 360) % 360, (center - angle + 360) % 360);
    if (distance <= greenDegrees / 2) {
      state.nailProgress = [...state.nailProgress];
      state.nailProgress[index] = progress + 1;
      state.misses = 0;
      if (state.nailProgress[index] >= 2) {
        addLog(state, `Гвоздь ${index + 1} вытащен.`);
        state.nailSelected = null;
        if (nails.every((_, i) => (state.nailProgress[i] ?? 0) >= 2)) {
          return succeed(state, 'Все гвозди вынуты. Крышка поддалась.', ctx);
        }
        state.message = 'Гвоздь вытащен. Выберите следующий.';
      } else {
        addLog(state, `Гвоздь ${index + 1} вытянут наполовину.`);
        state.message = `Гвоздь ${index + 1}: вытяните его до конца — зелёная зона шире.`;
      }
      return { state, effects: [], status: 'active' };
    }
    state.misses += 1;
    addPanic(state, 4, ctx);
    addLog(state, 'Мимо. Метка пошла по кругу дальше.');
    state.message = 'Мимо. Попробуйте ещё раз.';
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'phone') {
    if (state.phoneScreen === 'pin') {
      if (event.type === 'phone:clear') {
        state.entered = '';
        state.message = 'Ввод PIN очищен.';
        return { state, effects: [], status: 'active' };
      }
      if (!event.type.startsWith('phone:digit:')) return { state, effects: [], status: 'active' };
      const digit = event.type.slice('phone:digit:'.length);
      if (!/^\d$/.test(digit)) return { state, effects: [], status: 'active' };
      const pin = String(config.pin ?? '');
      state.entered = `${state.entered}${digit}`;
      if (state.entered.length < pin.length) {
        state.message = `Введено: ${state.entered.length} из ${pin.length}`;
        return { state, effects: [], status: 'active' };
      }
      if (state.entered === pin) {
        if (config.pinUnlockTarget) {
          return succeed(state, 'Экран разблокирован.', ctx, { target: config.pinUnlockTarget });
        }
        state.phoneScreen = 'contacts';
        state.entered = '';
        state.message = 'Выберите контакт.';
        addLog(state, 'Экран разблокирован.');
        return { state, effects: [], status: 'active' };
      }
      state.entered = '';
      state.attempts += 1;
      addLog(state, 'Неверный PIN.');
      if (state.attempts >= Math.max(1, asNumber(config.pinAttempts, 3))) {
        return fail(state, 'Телефон заблокирован.', ctx);
      }
      state.message = 'Неверный PIN. Попробуйте ещё раз.';
      return { state, effects: [], status: 'active' };
    }

    if (!event.type.startsWith('call:')) return { state, effects: [], status: 'active' };
    const id = event.type.slice('call:'.length);
    const contact = contactsOf(config).find((item) => item.id === id);
    if (!contact || state.charge <= 0) return { state, effects: [], status: 'active' };
    // Заряд в оригинале задаётся текстом сцены, а не каждым звонком.
    addLog(state, contact.reply ?? `Вы набираете: ${contact.label}.`);
    if (contact.route) {
      return succeed(state, 'Соединение установлено.', ctx, { target: contact.route });
    }
    if (contact.target) {
      return succeed(state, 'Соединение установлено.', ctx);
    }
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'fire' || mode === 'cuffs') {
    // Для этих режимов основной ввод идёт через stop-chance; сюда попадают
    // только служебные события.
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'lock') {
    if (event.type === 'lock:clear') {
      state.entered = '';
      state.message = 'Ввод очищен.';
      return { state, effects: [], status: 'active' };
    }
    if (!event.type.startsWith('digit:')) return { state, effects: [], status: 'active' };
    const digit = event.type.slice('digit:'.length);
    if (!/^\d$/.test(digit)) return { state, effects: [], status: 'active' };
    const code = String(config.code ?? '');
    state.entered = `${state.entered}${digit}`;
    if (state.entered.length < code.length) {
      state.message = `Введено: ${state.entered}`;
      return { state, effects: [], status: 'active' };
    }
    if (state.entered === code) return succeed(state, 'Замок щёлкает и открывается.', ctx);
    state.entered = '';
    state.attempts += 1;
    addLog(state, 'Код не подошёл.');
    if (state.attempts >= 3) return fail(state, 'Замок заклинило окончательно.', ctx);
    state.message = 'Код не подошёл. Попробуйте ещё раз.';
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'combine') {
    if (event.type === 'combine:cancel') return fail(state, 'Вы отказываетесь от комбинации.', ctx);
    if (!event.type.startsWith('combine:')) return { state, effects: [], status: 'active' };
    const id = event.type.slice('combine:'.length);
    if (state.selected.includes(id)) {
      state.selected = state.selected.filter((item) => item !== id);
      state.message = 'Предмет убран.';
      return { state, effects: [], status: 'active' };
    }
    if (state.selected.length >= 2) state.selected = [id];
    else state.selected = [...state.selected, id];
    if (state.selected.length < 2) {
      state.message = `Выбрано: ${state.selected.length} из 2.`;
      return { state, effects: [], status: 'active' };
    }
    const recipes = config.recipes?.length ? config.recipes : (config.recipe ? [config.recipe] : []);
    const signature = [...state.selected].sort().join('+');
    const matched = recipes.some((recipe) => [...recipe].sort().join('+') === signature);
    if (matched) {
      return succeed(state, 'Комбинация сработала.', ctx);
    }
    state.selected = [];
    state.attempts += 1;
    addLog(state, 'Ничего не вышло. Предметы возвращаются в карманы.');
    state.message = 'Неподходящая комбинация.';
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'radio' || mode === 'therapy') {
    if (!event.type.startsWith('answer:')) return { state, effects: [], status: 'active' };
    const questions = config.questions ?? [];
    const index = Number(event.type.slice('answer:'.length));
    const question = questions[state.questionIndex];
    if (!question || !Number.isInteger(index) || index < 0 || index >= question.options.length) {
      return { state, effects: [], status: 'active' };
    }
    if (index === question.answer) {
      state.correct += 1;
      addLog(state, 'Ответ услышан.');
    } else {
      addLog(state, 'Ответ не убедил.');
    }
    state.questionIndex += 1;
    state.message = state.questionIndex >= questions.length ? 'Разговор окончен.' : 'Следующий вопрос.';
    if (state.questionIndex >= questions.length) {
      const minCorrect = asNumber(config.minCorrect, Math.ceil(questions.length / 2));
      return state.correct >= minCorrect
        ? succeed(state, 'Вас услышали.', ctx)
        : fail(state, 'Вас не услышали.', ctx);
    }
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'inspect') {
    if (!event.type.startsWith('inspect:')) return { state, effects: [], status: 'active' };
    const id = event.type.slice('inspect:'.length);
    const spot = config.hotspots?.find((item) => item.id === id);
    if (!spot || state.found.includes(id)) return { state, effects: [], status: 'active' };
    state.found = [...state.found, id];
    addLog(state, spot.detail ?? `Вы осматриваете: ${spot.label}.`);
    state.message = `Найдено: ${state.found.length}.`;
    const required = (config.hotspots ?? []).filter((item) => item.required !== false);
    if (required.every((item) => state.found.includes(item.id))) {
      return succeed(state, 'Вы нашли то, что искали.', ctx);
    }
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'roulette') {
    const chambers = Math.max(1, asNumber(config.chambers, 6));
    const bullets = Math.max(0, Math.min(chambers, asNumber(config.bulletCount, 1)));
    if (event.type === 'roulette:guard' && config.guardTarget) {
      return finish(state, 'failure', ctx, { target: config.guardTarget });
    }
    if (event.type === 'roulette:double' && config.doubleTarget) {
      return finish(state, 'failure', ctx, { target: config.doubleTarget });
    }
    if ((config.turn ?? 'player') === 'host') {
      if (event.type !== 'roulette:host') return { state, effects: [], status: 'active' };
      const hostDies = ctx.rng() < bullets / chambers;
      return hostDies
        ? fail(state, 'Распорядитель проиграл.', ctx)
        : succeed(state, 'Щелчок. Распорядитель жив.', ctx);
    }
    if (!event.type.startsWith('roulette:fire:')) return { state, effects: [], status: 'active' };
    const rawAngle = Number(event.type.slice('roulette:fire:'.length));
    if (!Number.isFinite(rawAngle)) return { state, effects: [], status: 'active' };
    const angle = ((rawAngle % 360) + 360) % 360;
    const safeDegrees = 360 * ((chambers - bullets) / chambers);
    const distance = Math.min(angle, 360 - angle);
    return distance <= safeDegrees / 2
      ? succeed(state, 'Щелчок. Барабан пуст.', ctx)
      : fail(state, 'Выстрел.', ctx);
  }

  return { state, effects: [], status: 'active' };
}

export const taphophobiaPlugin: MechanicPlugin<TaphophobiaState, TaphophobiaConfig> = {
  configSchema: taphophobiaSchema,
  manifest: {
    id: 'taphophobia',
    version: '0.1.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'taphophobia',
    capabilities: ['assets'],
  },

  validate(config) {
    const errors: string[] = [];
    if (!config || typeof config !== 'object') return ['config must be an object'];
    if (!config.mode) errors.push('mode is required');
    if (!config.success) errors.push('success is required');
    if (config.mode === 'phone' && !config.contacts?.some((contact) => contact.target || contact.route)) errors.push('phone mode needs a target contact');
    if (config.mode === 'roulette') {
      const chambers = asNumber(config.chambers, 6);
      const bullets = asNumber(config.bulletCount, 1);
      if (chambers < 1) errors.push('roulette needs at least one chamber');
      if (bullets < 0 || bullets > chambers) errors.push('roulette bullets must be between zero and chambers');
      if (config.turn && config.turn !== 'player' && config.turn !== 'host') errors.push('roulette turn must be player or host');
    }
    if (config.mode === 'nails' && config.nails && config.nails.length !== 4) errors.push('nails mode needs exactly four nails');
    if (config.mode === 'lock' && !/^\d{1,8}$/.test(String(config.code ?? ''))) errors.push('lock code must be digits');
    if (config.mode === 'combine' && !(config.recipe?.length === 2 || config.recipes?.some((recipe) => recipe.length === 2))) errors.push('combine mode needs a recipe');
    if ((config.mode === 'radio' || config.mode === 'therapy') && !config.questions?.length) errors.push('quiz mode needs questions');
    if (config.mode === 'inspect' && !config.hotspots?.length) errors.push('inspect mode needs hotspots');
    return errors;
  },

  createState,

  view(state) {
    return buildView(state);
  },

  reduce,
};
