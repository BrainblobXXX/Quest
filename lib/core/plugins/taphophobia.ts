import type { MechanicPlugin, PluginContext, PluginEvent, PluginResult } from '../plugin';
import type { CoreActivityAction, CoreActivityLayout, CoreActivityStatusItem, CoreViewNode, CoreViewModel } from '../view';
import type { CoreEffect } from '../types';
import { fishingChanceHit } from '../fishingChance';

export type TaphophobiaMode =
  | 'coffin'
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
  /** Телефон: варианты звонков. */
  contacts?: TaphophobiaContact[];
  /** Телефон: PIN-код и стартовый экран. */
  pin?: string;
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
  /** Рулетка. */
  chambers?: number;
  bullets?: number[];
  targetPulls?: number;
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
};

const TIMING_MODES: readonly TaphophobiaMode[] = ['breath', 'fire', 'cuffs', 'wound', 'pick'];

const DEFAULT_TITLES: Record<TaphophobiaMode, string> = {
  coffin: 'ГРОБ',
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
  const steps = Math.max(1, asNumber(state.config.steps, 3));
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
  state.panic = clamp(state.panic + 8, 0, 100);
  addLog(state, 'СБИЛИСЬ. Попробуйте ещё раз.');
  if (state.misses >= maxMisses) {
    return fail(state, 'Больше не получается.', ctx);
  }
  state.message = `Промахов: ${state.misses} из ${maxMisses}.`;
  return { state, effects: [], status: 'active' };
}

function contactsOf(config: TaphophobiaConfig): TaphophobiaContact[] {
  return Array.isArray(config.contacts) ? config.contacts : [];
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
  const steps = Math.max(1, asNumber(config.steps, mode === 'breath' ? 3 : 2));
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
  } else if (TIMING_MODES.includes(mode)) {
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
    actions.push(
      { id: 'roulette:pull', label: 'СПУСТИТЬ КУРОК', tone: 'danger', shortcut: 'A' },
      { id: 'roulette:pass', label: 'ОТКАЗАТЬСЯ ОТ ИГРЫ', tone: 'secondary', shortcut: 'B' },
    );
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
  if (mode === 'lock' || mode === 'pick') {
    status.push({ label: 'ПОПЫТКИ', value: state.attempts, max: 3 });
  }
  if (mode === 'radio' || mode === 'therapy') {
    status.push({ label: 'ВОПРОС', value: Math.min(state.questionIndex + 1, config.questions?.length ?? 1), max: config.questions?.length ?? 1 });
  }
  if (mode === 'inspect') {
    status.push({ label: 'НАЙДЕНО', value: state.found.length, max: config.hotspots?.length ?? 1 });
  }
  if (mode === 'roulette') {
    status.push({ label: 'ВЫСТРЕЛОВ', value: state.pulls, max: asNumber(config.targetPulls, 3) });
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
  const charge = clamp(config.mode === 'phone' ? counter(ctx, 'charge', 5) : counter(ctx, 'charge', 5), 0, 5);
  const blood = clamp(counter(ctx, 'blood', 100), 0, 100);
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
  };
}

function reduce(state: TaphophobiaState, event: PluginEvent, ctx: PluginContext): PluginResult<TaphophobiaState> {
  if (state.phase !== 'active') return { state, effects: [], status: 'completed' };
  const mode = modeOf(state);
  const config = state.config;

  if (mode === 'breath') {
    if (event.type === 'breath:penalty') {
      if (!config.tutorial) {
        state.oxygen = clamp(state.oxygen - 8, 0, 100);
        state.panic = clamp(state.panic + 12, 0, 100);
        addLog(state, 'Дыхание сбилось. Кислород уходит, паника растёт.');
      } else {
        const line = 'Ничего страшного. Попробуйте ещё раз.';
        if (state.log[state.log.length - 1] !== line) addLog(state, line);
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
    if (event.type === 'breath:failure') return fail(state, 'Вы не справились с дыханием.', ctx);
  }

  const timing = timingAction(state, event, ctx);
  if (timing) return timing;

  if (event.type === 'timing:cancel') {
    return fail(state, 'Вы отступаете.', ctx);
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
      state.panic = clamp(state.panic + 4, 0, 100);
      addLog(state, 'Вы выдираете гвоздь пряжкой ремня. Воздух уходит.');
      state.message = state.progress >= 2 ? 'Доски шатаются. Осталось толкнуть.' : 'Крышка держится на гвоздях.';
      return failFromResources() ?? { state, effects: [], status: 'active' };
    }
    if (event.type === 'coffin:kick') {
      if (state.progress >= 3) return { state, effects: [], status: 'active' };
      state.progress += 1;
      spendAir(15);
      state.panic = clamp(state.panic + 12, 0, 100);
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
        state.panic = clamp(state.panic + 8, 0, 100);
        addLog(state, 'Доски ещё крепки. Вы тратите силы и воздух, но они не поддаются.');
        state.message = 'Рано толкать: нужно ослабить ещё гвозди.';
        return failFromResources() ?? { state, effects: [], status: 'active' };
      }
      return succeed(state, 'Вы раздвигаете доски и выбираетесь из гроба.', ctx);
    }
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
    state.charge = clamp(state.charge - 1, 0, 5);
    addLog(state, contact.reply ?? `Вы набираете: ${contact.label}.`);
    if (contact.route) {
      return succeed(state, 'Соединение установлено.', ctx, { target: contact.route });
    }
    if (contact.target) {
      return succeed(state, 'Соединение установлено.', ctx);
    }
    state.message = `Заряд: ${state.charge}/5.`;
    if (state.charge <= 0) return fail(state, 'Телефон разрядился.', ctx);
    return { state, effects: [], status: 'active' };
  }

  if (mode === 'fire' || mode === 'cuffs' || mode === 'wound' || mode === 'pick') {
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
    if (event.type === 'roulette:pass') return fail(state, 'Вы отказываетесь от игры.', ctx);
    if (event.type !== 'roulette:pull') return { state, effects: [], status: 'active' };
    const bullets = Array.isArray(config.bullets) ? config.bullets : [2];
    const chambers = Math.max(1, asNumber(config.chambers, 6));
    const chamber = state.chamber % chambers;
    if (bullets.includes(chamber)) return fail(state, 'Выстрел.', ctx);
    state.chamber += 1;
    state.pulls += 1;
    addLog(state, 'Щелчок. Барабан пуст.');
    if (state.pulls >= asNumber(config.targetPulls, 3)) return succeed(state, 'Вы выиграли игру.', ctx);
    state.message = `Пустых камер: ${state.pulls}.`;
    return { state, effects: [], status: 'active' };
  }

  return { state, effects: [], status: 'active' };
}

export const taphophobiaPlugin: MechanicPlugin<TaphophobiaState, TaphophobiaConfig> = {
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
