/**
 * Декларативный ViewModel для host-rendered плагинов.
 * Ядро не знает про React; UI-слой преобразует это дерево в компоненты.
 */
export type CoreActivityStatusItem = {
  label: string;
  value: number;
  max?: number;
  tone?: 'normal' | 'muted' | 'danger' | 'success';
};

export type CoreActivityStageSprite = {
  asset?: string;
  frames?: readonly string[];
  state?: 'passive' | 'attack' | 'hurt' | 'death' | 'static' | 'block';
  loop?: boolean;
  fps?: number;
  animationKey?: string | number;
  label?: string;
  hp?: number;
  maxHp?: number;
  crossfadeMs?: number;
  desync?: boolean;
  loopPauseMs?: number;
  /** Временная анимация действия из actionPack (оружие/предмет). */
  actionAsset?: string;
  actionState?: string;
  actionSound?: string;
  actionFps?: number;
  mirror?: boolean;
};

export type CoreActivityStage = {
  /** Показывать ли основную сцену/анимацию. */
  showPrimary?: boolean;
  kind: string;
  title: string;
  detail?: string;
  /** Символ-заглушка, если у stage нет ассета (например, иконка темы). */
  glyph?: string;
  asset?: string;
  frames?: readonly string[];
  state?: 'passive' | 'attack' | 'hurt' | 'death' | 'static' | 'block';
  loop?: boolean;
  hit?: boolean;
  animate?: boolean;
  durationMs?: number;
  fps?: number;
  /** Ключ перезапуска анимации при том же state. */
  animationKey?: string | number;
  /** Звук, который запускается вместе с началом анимации. */
  sound?: string;
  flight?: boolean;
  label?: string;
  count?: number;
  /** Отразить спрайт по горизонтали (например, противника справа лицом к центру). */
  mirror?: boolean;
  /** Длительность crossfade между кадрами, мс. */
  crossfadeMs?: number;
  /** Разнести фазу одинаковых loop-анимаций между экземплярами. */
  desync?: boolean;
  /** Пауза перед следующим проходом loop-анимации, мс. */
  loopPauseMs?: number;
  secondary?: { asset?: string; frames?: readonly string[]; state?: 'passive' | 'attack' | 'hurt' | 'death' | 'static' | 'block'; loop?: boolean; fps?: number; animationKey?: string | number; label?: string; count?: number; mirror?: boolean; crossfadeMs?: number };
  /** Отрядные бойцы: слева party, справа enemies. */
  team?: { party?: readonly CoreActivityStageSprite[]; enemies?: readonly CoreActivityStageSprite[] };
};

export type CoreActivityAction = {
  id: string;
  label: string;
  action?: string;
  shortcut?: string;
  tone?: 'primary' | 'secondary' | 'danger';
  icon?: string;
  /** Дополнительная строка под подписью (например, номер контакта). */
  detail?: string;
  /** Куда направлено действие (для двухэтапного выбора цели в brawl). */
  targetId?: string;
  targetName?: string;
  targetHp?: number;
  targetMaxHp?: number;
  disabled?: boolean;
};

export type CoreActivityLayout = {
  status: readonly CoreActivityStatusItem[];
  log: readonly string[];
  dice?: {
    faces: readonly number[];
    total?: number;
    formula?: string;
    label?: string;
    actor?: 'player' | 'enemy' | 'ally';
    /** Имя бойца для карточки броска (союзник/противник). */
    name?: string;
  };
  stage?: CoreActivityStage;
  actions: readonly CoreActivityAction[];
  chance?: {
    label: string;
    chance: number;
    result?: 'success' | 'failure';
    showOdds?: boolean;
  };
  /** Телефон: экран и контакты для отрисовки поверх ассета. */
  phone?: {
    asset: string;
    screen: 'pin' | 'contacts';
    entered: string;
    pinLength: number;
    /** Видимые подсказки-воспоминания на экране PIN. */
    hints?: string[];
    hintTotal?: number;
  };
  /** Рана: удержание и натяжение жгута. */
  wound?: {
    safeMin: number;
    safeMax: number;
    speed: number;
    misses: number;
    maxMisses: number;
    bandageAssets: readonly string[];
  };
  /** Русская рулетка: ход игрока (метка) или распорядителя (шанс). */
  roulette?: {
    turn: 'player' | 'host';
    chambers: number;
    bullets: number;
    safeDegrees: number;
    guard: boolean;
    double: boolean;
    pistolAsset: string;
  };
  /** Гвозди в крышке гроба: 4 гвоздя, у каждого до двух вытягиваний. */
  nails?: {
    items: readonly {
      asset: string;
      state: number;
      selected: boolean;
      greenDegrees: number;
      greenCenter: number;
      speed: number;
    }[];
    selected: number | null;
  };
  /** Отмычка: положение отмычки и штифты замка. */
  pick?: {
    position: number;
    progress: number;
    total: number;
    target: number;
    tolerance: number;
    pins: readonly {
      position: number;
      state: 'locked' | 'active' | 'idle';
    }[];
    lockAsset: string;
    pickAsset: string;
  };
  /** Интерактивная шкала: игрок останавливает маркер в зелёной зоне. */
  stopChance?: {
    action: string;
    chance: number;
    label: string;
    hint?: string;
    speed?: number;
    unstable?: boolean;
    fatigued?: boolean;
    intoxication?: number;
    maxIntoxication?: number;
    fatigue?: number;
    maxFatigue?: number;
    tutorial?: boolean;
  };
};

export type CoreViewNode =
  | { type: 'text'; text: string; tone?: 'normal' | 'muted' | 'success' | 'danger' }
  | { type: 'meter'; label: string; value: number; max: number }
  | { type: 'button'; label: string; action: string; disabled?: boolean; icon?: string }
  | {
      type: 'resolution';
      id: string;
      label: string;
      chance: number;
      result: 'success' | 'failure';
      style?: 'wheel' | 'asset';
      skin?: string;
      clip?: string;
      showOdds?: boolean;
    }
  | {
      type: 'sprite';
      asset?: string;
      frames?: readonly string[];
      state?: 'passive' | 'attack' | 'death' | 'static';
      label?: string;
      fps?: number;
    }
  | {
      type: 'sound';
      id?: string;
      src: string;
      volume?: number;
      delayMs?: number;
    }
  | {
      type: 'activity';
      presentation: string;
      layout: CoreActivityLayout;
      /** Presentation-specific view state (not used by GenericActivityView). */
      state?: unknown;
    }
  | {
      type: 'auto';
      action: string;
      delayMs?: number;
    }
  | {
      type: 'combat';
      id: string;
      phase: 'loadout' | 'fight' | 'rolling' | 'enemy' | 'dying' | 'victory' | 'defeat';
      round: number;
      stamina: number;
      maxStamina: number;
      enemy: { name: string; count: number; initialCount: number; health?: number; armor?: number; boss?: boolean };
      nextEnemyCount?: number;
      nextEnemyHealth?: number;
      playerEnemyCount?: number;
      playerEnemyHealth?: number;
      weapons: readonly { id: string; title: string; damage: string; icon?: string; sound?: string }[];
      playerWeapon?: string;
      selectedWeaponId?: string;
      notes?: readonly string[];
      threshold?: number;
      bonusDamage?: number;
      allies?: readonly { id?: string; name: string; damage: string; weapon?: string; weaponTitle?: string; weaponIcon?: string; active?: boolean }[];
      allyRolls?: readonly { name: string; faces: readonly number[]; total: number; formula?: string; weapon?: string; weaponIcon?: string }[];
      log: readonly string[];
      canMedkit?: boolean;
      enemyAsset?: string;
      /** Кадры предбоевого эффекта (граната/Браунинг). */
      effectFrames?: readonly string[];
      effectLabel?: string;
      /** Предбоевой эффект: без служебного слота игрока и VS. */
      prebattle?: boolean;
      lastRoll?: { faces: readonly number[]; total: number; label: string; formula?: string };
      lastEnemyRoll?: { faces: readonly number[]; total: number; label: string; formula?: string };
      playerSound?: { id: string; src: string };
      enemySound?: { id: string; src: string };
      /** файл звука врага для предзагрузки (без пути assets/sounds/enemies) */
      enemySoundFile?: string;
      enemyAttack?: boolean;
      autoAction?: string;
      autoDelay?: number;
      actions?: readonly CoreActivityAction[];
    }
  | {
      type: 'tactical';
      id: string;
      title?: string;
      width: number;
      height: number;
      phase: 'move' | 'select-spell' | 'select-target' | 'casting' | 'spell-flying';
      unit: {
        id: string;
        name: string;
        q: number;
        r: number;
        facing?: 'left' | 'right';
        art?: string;
        frames?: { idle?: readonly string[]; walk?: readonly string[]; cast?: readonly string[] };
      };
      reachable: readonly { q: number; r: number }[];
      targetable: readonly { q: number; r: number }[];
      background?: string;
      headerArt?: string;
      floorArt?: string;
      spells: readonly {
        id: string;
        title: string;
        range: number;
        icon?: string;
        projectile?: string;
        visual?: 'projectile' | 'wall' | 'shield';
        target?: 'self' | 'cell';
        turns?: number;
        damage?: number;
        element?: string;
      }[];
      selectedSpellId?: string;
      activeSpellId?: string;
      castTarget?: { q: number; r: number };
      castKey?: number;
      walls: readonly { q: number; r: number; asset?: string }[];
      enemy?: {
        id: string;
        name: string;
        q: number;
        r: number;
        hp: number;
        maxHp: number;
        art?: string;
        facing?: 'left' | 'right';
        attack?: number;
        attackRange?: number;
        element?: string;
        resistances?: Partial<Record<string, number>>;
      };
      heroHp?: number;
      heroMaxHp?: number;
      corpses?: readonly { q: number; r: number }[];
      shield?: { title: string; asset?: string; turnsLeft: number };
      movesLeft: number;
      movesPerTurn: number;
      turn: number;
      log: readonly string[];
      actions: readonly CoreActivityAction[];
    }
  | {
      type: 'dice';
      faces: readonly number[];
      total?: number;
      label?: string;
    }
  | {
      type: 'versus';
      title?: string;
      left: { label: string; value: number; max: number; detail?: string };
      right: { label: string; value: number; max: number; detail?: string };
    }
  | {
      type: 'duel-arena';
      state: import('./plugins/duel-arena/types').DuelArenaViewState;
    }
  | {
      type: 'duel-team';
      state: import('./plugins/duel-team/types').DuelTeamViewState;
    }
  | { type: 'column'; children: readonly CoreViewNode[] }
  | { type: 'row'; children: readonly CoreViewNode[] };

export type CoreResolutionNode = Extract<CoreViewNode, { type: 'resolution' }>;
export type CoreCombatNode = Extract<CoreViewNode, { type: 'combat' }>;
export type CoreActivityNode = Extract<CoreViewNode, { type: 'activity' }>;
export type CoreTacticalNode = Extract<CoreViewNode, { type: 'tactical' }>;

export type CoreViewModel = {
  /** presentation profile id для UI-registry. */
  presentation?: string;
  title?: string;
  body: readonly CoreViewNode[];
};
