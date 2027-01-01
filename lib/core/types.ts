/**
 * Core Kernel: чистые типы платформы.
 *
 * Никаких React, DOM и localStorage. Всё состояние сериализуемо.
 */

export type CoreOp = '=' | '!=' | '<' | '<=' | '>' | '>=';

export type CoreFlagValue = boolean | string | number;

export type CoreItemState = {
  count: number;
  equipped?: boolean;
  charges?: number;
};

export type CoreActorState = {
  id: string;
  name: string;
  counters: Record<string, number>;
  items: Record<string, CoreItemState>;
  tags: string[];
};

export type CoreQuestState = {
  status: 'active' | 'complete' | 'failed';
  step?: string;
};

export type CoreTimeState = {
  day: number;
  turn: number;
  seconds?: number;
};

export type CoreActivityStatus = 'active' | 'completed' | 'cancelled';

export type CoreActivityState = {
  id: string;
  pluginId: string;
  config: Record<string, unknown>;
  state: unknown;
  status: CoreActivityStatus;
  pluginVersion?: string;
  /** Версия формы activity.state. */
  stateVersion?: number;
  /** Длина общего лога на старте activity: её лог не должен протекать в story. */
  logStart?: number;
  sandbox?: CoreSandboxConfig;
};

export type CorePreActionRef = {
  id?: string;
  type: string;
  config?: Record<string, unknown>;
  optional?: boolean;
};

export type CoreEncounterDef = {
  name?: string;
  count: number;
  max?: number;
};

export type CoreEncounterState = {
  id: string;
  name: string;
  count: number;
  initialCount: number;
  history: { scene: string; delta: number; count: number }[];
};

export type CoreState = {
  version: 2;
  storyId: string;
  scene: string;
  player: CoreActorState;
  party: CoreActorState[];
  world: Record<string, number>;
  flags: Record<string, CoreFlagValue>;
  clues: string[];
  quests: Record<string, CoreQuestState>;
  time: CoreTimeState;
  visited: string[];
  /** Открытые prop-объекты по id сцены. */
  openedProps?: Record<string, string[]>;
  status: 'active' | 'won' | 'lost';
  log: string[];
  /** Индекс начала лога текущей сцены. */
  sceneLogStart?: number;
  /** Стартовые броски характеристик уже выполнены. */
  initialRollDone?: boolean;
  /** Значения характеристик после стартовых бросков. */
  initialCounters?: Record<string, number>;
  pluginState: Record<string, unknown>;
  encounters?: Record<string, CoreEncounterState>;
  activity?: CoreActivityState;
  activityQueue?: CoreActivityRef[];
  /** Прогресс диалога сцены: курсор и выбранные случайные реплики. */
  dialogueCursor?: { scene: string; line: number; resolved: Record<number, string> };
  /** Run-параметры (сложность, опции) — входят в сейв и восстанавливаются при «ПРОДОЛЖИТЬ». */
  runOptions?: Record<string, string>;
  /** Запомненные номера/сцены для переходов вида @slot. */
  memory?: Record<string, string>;
  /** Изученные коды из story.codes. */
  knownCodes?: string[];
  /** id уже сработавших globalTransitions с once: true. */
  firedTransitions?: string[];
};

export type CoreCondition =
  | { always: true }
  | { not: CoreCondition }
  | { all: readonly CoreCondition[] }
  | { any: readonly CoreCondition[] }
  | { counter: { id: string; op: CoreOp; value: number; actor?: string } }
  | { item: { id: string; min?: number; actor?: string } }
  | { flag: { id: string; equals?: CoreFlagValue } }
  | { clue: string }
  | { quest: { id: string; status?: CoreQuestState['status'] } }
  | { visited: string }
  | { scene: string }
  | { time: { field: keyof CoreTimeState; op: CoreOp; value: number } };

export type CoreEffect = { if?: CoreCondition } & (
  | { type: 'set_counter'; id: string; value: number; actor?: string }
  | { type: 'add_counter'; id: string; delta: number; actor?: string; min?: number; max?: number }
  | { type: 'subtract_counter'; id: string; source: string; actor?: string }
  | { type: 'keep_items'; ids: readonly string[]; max?: Readonly<Record<string, number>>; actor?: string }
  | { type: 'roll_counter'; id: string; formula: string; actor?: string; mode?: 'add' | 'subtract' }
  | { type: 'random_counter'; id: string; min: number; max: number; actor?: string }
  | { type: 'drop_best_weapon' }
  | { type: 'set_encounter'; id: string; count: number }
  | { type: 'add_encounter'; id: string; delta: number }
  | { type: 'set_item'; id: string; count: number; actor?: string }
  | { type: 'add_item'; id: string; count: number; actor?: string }
  | { type: 'set_flag'; id: string; value: CoreFlagValue }
  | { type: 'add_clue'; id: string }
  | { type: 'remove_clue'; id: string }
  | { type: 'quest'; id: string; status?: CoreQuestState['status']; step?: string }
  | { type: 'time'; seconds?: number; turns?: number; days?: number }
  | { type: 'log'; text: string }
  | { type: 'goto'; scene: string }
  | { type: 'remember_scene'; id: string }
  | { type: 'learn_code'; id: string }
  | { type: 'status'; status: CoreState['status'] }
);

export type CoreRollOutcome = { min?: number; max?: number; to: string };
export type CoreRoll = {
  formula: string;
  /** Счётчик, значение которого прибавляется к результату броска перед выбором range. */
  stat?: string;
  counter?: { id: string; mode?: 'add' | 'subtract'; actor?: string };
  outcomes: readonly CoreRollOutcome[];
};
export type CoreChoice = {
  id: string;
  label: string;
  /** id prop-объекта текущей сцены, который открывается при выборе. */
  openProp?: string;
  /** буква варианта из книги: А, Б, В… */
  letter?: string;
  to?: string;
  if?: CoreCondition;
  effects?: readonly CoreEffect[];
};
export type CoreSandboxConfig = {
  source: string;
  permissions?: readonly string[];
  manifest?: {
    id: string;
    version: string;
    apiVersion: string;
    permissions?: readonly string[];
  };
};

export type CoreActivityRef = {
  /** id зарегистрированного MechanicPlugin. */
  type: string;
  /** точная версия плагина; без неё registry берёт последнюю. */
  version?: string;
  /** стабильный id экземпляра в сцене. */
  id?: string;
  config?: Record<string, unknown>;
  /** Если задано — activity исполняется в sandbox, а не в sync registry. */
  sandbox?: CoreSandboxConfig;
  /** Декларативные преддействия перед основной activity. */
  preActions?: readonly CorePreActionRef[];
  /** Начать activity сразу при входе в сцену. */
  autoStart?: boolean;
};

export type CoreStatDef = {
  title?: string;
  initial?: number;
  max?: number;
  roll?: string;
  vital?: boolean;
  /** Показывать как яркий показатель HUD, не делая его смертельным. */
  hud?: boolean;
  show?: boolean;
  /** Не показывать показатель, пока у игрока нет этого предмета. */
  hiddenUntilItem?: string;
  /** Не показывать показатель, пока не посещена одна из этих сцен. */
  hiddenUntilVisited?: readonly string[];
  /** Скрывать показатель после посещения одной из этих сцен. */
  hiddenAfterVisited?: readonly string[];
  /** Иконка важного показателя в HUD. */
  icon?: 'heart' | 'money' | 'fatigue' | 'beer';
  /** Текстовый символ вместо стандартной иконки (для тем книг). */
  glyph?: string;
};

export type CoreSceneProp = {
  id: string;
  image: string;
  /** картинка после открытия; без неё объект остаётся закрытым */
  opened?: string;
  alt?: string;
  label?: string;
};

export type CoreDialogueReplyVariant = {
  /** Текст, который появится в ленте после выбора. */
  text: string;
  /** Ответ собеседника; массив означает случайный выбор. */
  response?: string | readonly string[];
  responseActor?: string;
  responseEmotion?: string;
  effects?: readonly CoreEffect[];
};

export type CoreDialogueReply = {
  id: string;
  label: string;
  /** Текст, который появится в ленте после выбора. */
  text: string;
  if?: CoreCondition;
  effects?: readonly CoreEffect[];
  /** Ответ собеседника; массив означает случайный выбор. */
  response?: string | readonly string[];
  responseActor?: string;
  responseEmotion?: string;
  /** Случайный вариант ответа: выбирается в момент нажатия. */
  random?: readonly CoreDialogueReplyVariant[];
};

export type CoreDialogueLine = {
  if?: CoreCondition;
  actor?: string;
  speaker?: string;
  emotion?: string;
  /** Скрыть портрет для этой реплики (например, говорит персонаж без ассета). */
  hidePortrait?: boolean;
  /** Варианты ответа игрока внутри диалога. */
  choices?: readonly CoreDialogueReply[];
  /** Эффекты, которые применяются при появлении этой реплики. */
  effects?: readonly CoreEffect[];
  /** Фон, который действует с этой реплики. */
  background?: string;
  /** Изображения объектов, которые действуют с этой реплики. */
  objectImages?: Readonly<Record<string, string>>;
  text: string;
};

export type CoreDialogueCastMember = {
  name: string;
  /** Портрет показывается как дальний/телефонный: полупрозрачный. */
  remote?: boolean;
  portraits?: Readonly<Record<string, string>>;
};

export type CoreDialogueObject = {
  id: string;
  name: string;
  image?: string;
};

export type CoreDialogue = {
  background?: string;
  /** Диалог идёт по дальней/внутримозговой связи: портрет собеседника маскируется. */
  remote?: boolean;
  cast?: Readonly<Record<string, CoreDialogueCastMember>>;
  /** Объекты слева от диалога: ноутбук, телефон и т.п. */
  objects?: readonly CoreDialogueObject[];
  lines: readonly CoreDialogueLine[];
};

export type CoreCodeDef = {
  title: string;
  offset: number;
  base?: string;
};

export type CoreGlobalTransition = {
  /** Стабильный id; нужен для once и диагностики. */
  id?: string;
  if: CoreCondition;
  to: string;
  /** Срабатывает только один раз за прохождение. */
  once?: boolean;
};

export type CoreSceneNextRoute = {
  /** Счётчик для проверки; можно не указывать, если переход только по предмету. */
  counter?: string;
  min?: number;
  item?: string;
  target: string;
  fallback: string;
};

export type CoreStateEffect = 'gas' | 'knockout' | 'stun' | 'net' | 'dizzy';

export type CoreDeathEffect =
  | 'infection'
  | 'gunshot'
  | 'explosion'
  | 'fall'
  | 'vehicle'
  | 'beast'
  | 'poison'
  | 'bleed';

export type CoreEnding = 'won' | 'lost';

export type CoreScene = {
  id: string;
  /** Номер параграфа для offset-переходов (+N/-N); по умолчанию берётся из numeric id. */
  code?: number;
  title: string;
  text: string;
  image?: string;
  prop?: { image: string; alt?: string };
  props?: readonly CoreSceneProp[];
  /** Поля presentation-профиля visual-novel. */
  speaker?: string;
  portrait?: string;
  expression?: string;
  background?: string;
  /** Синтетический стук сердца в этой сцене. */
  heartbeat?: boolean;
  /** Ускорять сердцебиение до flatline. */
  heartbeatAccelerate?: boolean;
  /** Завершить ускоренное сердцебиение звуком flatline. */
  flatline?: boolean;
  /** Полноценный диалоговый View: фон, портреты и лента реплик. */
  view?: 'classic' | 'dialogue';
  dialogue?: CoreDialogue;
  choices?: readonly CoreChoice[];
  next?: string;
  /** Динамический переход: counter >= min ИЛИ есть item → target, иначе fallback. */
  nextRoute?: CoreSceneNextRoute;
  /** Ветвление по условиям: первое подходящее условие выбирает сцену. */
  nextRoutes?: readonly { if?: CoreCondition; target: string }[];
  roll?: CoreRoll;
  ending?: boolean | CoreEnding;
  /** Процедурный glitch-эффект смерти. */
  deathEffect?: CoreDeathEffect;
  /** Немедленный эффект состояния: газ, удар, сеть, головокружение. */
  stateEffect?: CoreStateEffect;
  onEnter?: readonly CoreEffect[];
  activity?: CoreActivityRef;
};

export type CoreMapLocation = {
  id: string;
  label: string;
  x: number;
  y: number;
  scene?: string;
  detail?: string;
};

export type CoreMapConnection = {
  from: string;
  to: string;
  label?: string;
};

export type CoreMap = {
  title?: string;
  background?: string;
  /** Сцены, в которых карта доступна. */
  activeScenes?: readonly string[];
  locations: readonly CoreMapLocation[];
  connections?: readonly CoreMapConnection[];
};

export type CoreItemDef = {
  title?: string;
  icon?: string;
  damage?: string;
  ammo?: string;
  description?: string;
};

export type CoreBleeding = {
  /** Счётчик оставшихся комнат. */
  counter: string;
  /** Сцена смерти, когда комнаты закончились. */
  deathScene: string;
  /** Предмет, автоматически расходуемый при находке. */
  medkit?: string;
};

export type CoreSoundtrackZone = {
  id?: string;
  src?: string;
  tracks?: readonly string[];
  /** Сцены, в которых играет зона. */
  scenes?: readonly string[];
  /** Типы activity-сцен, в которых играет зона. */
  activities?: readonly string[];
  /** Фазы activity, если зона должна зависеть от состояния активности. */
  phases?: readonly string[];
};

export type CoreSoundtrack = {
  default?: string;
  defaultTracks?: readonly string[];
  zones?: readonly CoreSoundtrackZone[];
};

export type CoreTransitionCost = {
  /** Счётчик, который тратится при переходе в другую сцену. */
  counter: string;
  /** Сколько единиц тратится за переход. */
  amount?: number;
  /** Сцена смерти, если счётчик дошёл до нуля при переходе. */
  deathScene?: string;
  /** Флаг, при котором переходы перестают тратить счётчик. */
  unlessFlag?: string;
  /** Дополнительное условие, при котором правило перехода действует. */
  if?: CoreCondition;
};

export type CoreStory = {
  format: 'story/1';
  id: string;
  title: string;
  author?: string;
  start: string;
  scenes: Record<string, CoreScene>;
  presentation?: string;
  /** Идентификатор темы книги. Оформление подключается из пакета (theme.css). */
  theme?: string;
  revision?: string;
  hiddenCounters?: readonly string[];
  /** Коды-смещения (книга: codes.yaml / learn_code). */
  codes?: Readonly<Record<string, CoreCodeDef>>;
  /** Глобальные переходы по состоянию: проверяются после команд и переходов. */
  globalTransitions?: readonly CoreGlobalTransition[];
  transitionCost?: CoreTransitionCost;
  transitionCosts?: readonly CoreTransitionCost[];
  assets?: Readonly<Record<string, string>>;
  stats?: Readonly<Record<string, CoreStatDef>>;
  effects?: Readonly<Record<string, { title: string; description?: string; icon?: string; value?: number }>>;
  encounters?: Readonly<Record<string, CoreEncounterDef>>;
  map?: CoreMap;
  items?: Record<string, CoreItemDef>;
  bleeding?: CoreBleeding;
  plugins?: Record<string, Record<string, unknown>>;
  soundtrack?: CoreSoundtrack;
  initial?: {
    playerName?: string;
    counters?: Record<string, number>;
    items?: Record<string, number>;
    world?: Record<string, number>;
    flags?: Record<string, CoreFlagValue>;
    clues?: readonly string[];
    time?: Partial<CoreTimeState>;
  };
};

export type CoreEvent =
  | { type: 'entered'; scene: string }
  | { type: 'chose'; choice: string; from: string; to: string }
  | { type: 'advanced'; from: string; to: string }
  | { type: 'triggered'; transition: string; from: string; to: string }
  | { type: 'code.used'; code: string; from: string; to: string }
  | { type: 'code.unavailable'; code: string; reason: string }
  | { type: 'effect'; effect: CoreEffect }
  | { type: 'restarted'; scene: string }
  | { type: 'ended'; status: 'won' | 'lost' }
  | { type: 'rolled'; formula: string; value: number; from: string; to: string }
  | { type: 'activity.started'; pluginId: string; activityId: string }
  | { type: 'activity.event'; pluginId: string; event: string }
  | { type: 'activity.finished'; pluginId: string; status: CoreActivityStatus };

export type CoreCommand =
  | { type: 'choose'; choiceId: string }
  | { type: 'advance' }
  | { type: 'restart' }
  | { type: 'activity.start' }
  | { type: 'activity.event'; event: { type: string; payload?: unknown; actor?: 'host' | 'guest' } }
  | { type: 'dialogue.cursor'; scene: string; line: number; resolved: Record<number, string> }
  | { type: 'runOptions.set'; options: Record<string, string> }
  | { type: 'goto'; scene: string }
  | { type: 'code.use'; code: string }
  | { type: 'roll'; faces?: readonly number[]; total?: number }
  | { type: 'effects'; effects: readonly CoreEffect[] }
  | { type: 'back' };
