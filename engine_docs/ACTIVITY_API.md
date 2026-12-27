# Activity API

Статус: актуально для Core Kernel (`game/1` + `story/1`).

## 1. Назначение

Activity — механика, которая временно забирает управление у story mode:
бой, рыбалка, проверка, предбой. Activity не рисует DOM и не импортирует React.
Она возвращает `CoreViewModel`, а UI выбирает renderer по `presentation`.

## 2. Контракт

```ts
type MechanicPlugin<TState, TConfig> = {
  manifest: PluginManifest;
  validate?: (config: TConfig) => string[];
  createState?: (config: TConfig, ctx: PluginContext) => TState;
  reduce: (
    state: TState,
    event: PluginEvent,
    ctx: PluginContext,
  ) => PluginResult<TState>;
  view?: (state: TState) => CoreViewModel;
  migrate?: (state: unknown, fromVersion: string) => TState;
};
```

`PluginManifest`:

```ts
type PluginManifest = {
  id: string;
  version: string;
  stateVersion: number;
  apiVersion: string;
  kind: 'mechanic' | 'presentation';
  presentation?: string;
  configSchema?: string;
  capabilities?: readonly ('assets' | 'audio' | 'network' | 'storage')[];
};
```

`presentation` — id UI-профиля. Ядро его не интерпретирует.

## 3. Встроенные механики

| id | presentation | Режим |
|---|---|---|
| `check` | — | проверка |
| `fishing` | `generic`/`fishing` | простая рыбалка |
| `duel` | — | проверка/дуэль (legacy) |
| `duel-arena` | `duel-arena` | файтинг: раунды, удары, защита |
| `duel-team` | `duel-team` | командный файтинг |
| `duel-competition` | `rybalka-competition` | соревнование двух сторон (рыбалка) |
| `rybalka-fishing` | `fishing` | полноценная рыбалка |
| `zombie-combat` | `combat` | бой; `prebattleOnly` — предбой |
| `zombie-attrition` | `combat` | гранатный/браунинг-предбой |
| `arcade-mini-battle` | `zombie-arcade` | аркадное выживание волнами |
| `tactical` | `tactical` | тактическая арена: гексы, заклинания, HP героя, атака врага, стихии/сопротивления |
| `taphophobia` | `taphophobia` | мини-игры «Тафофобии» |
| `brawl` | `brawl` | потасовка «Стальной крысы»: ДОСП, HP, намерения врага, оружие и предметы |

Плагины `duel-competition` и `arcade-mini-battle` — составные мини-игры:
они хранят собственную state-machine, а вложенный бой/раунды делегируют
существующим механикам (`zombie-combat`, общим правилам рыбалки).

`check`, `fishing`, `duel` возвращают обычные узлы ViewModel, а не activity-layout.

### Brawl

`brawl` — пошаговая «настольная потасовка» для книги «Стань стальной крысой!».
Случайность — только монетка ДОСП; базовые удары и защита детерминированы.
Конфиг задаёт врага (HP, намерения, особенности, спрайт), оружие героя,
`allowItems`, `itemIds`, `grenadeOutcomes`, `winScene`/`loseScene`, опциональные
`heroHp`, `anger`, `playerSprite`. Если `allowItems: true`, плагин читает из
`PluginContext` `smoke_grenade`, `sleep_grenade`, `medkit` и `belt_charges` и
расходует их через effects. Гранаты — действия игрока без броска ДОСП: исход
`win`/`lose`/`scene`/`stun`/`fail` задаётся `grenadeOutcomes` или значениями по
умолчанию (сонная усыпляет обычного врага, но не `traits.gasImmune`; дымовая
срывает ход). View показывает enemy как primary и игрока как secondary;
анимации берутся из JSON (`passive`/`attack`/`block`/`death`).

### Tactical

`tactical` — гексовая арена с движением, заклинаниями и пошаговым боем.
Помимо исходных полей (`width`, `height`, `start`, `movesPerTurn`, `spells`,
`enemy`, `exitScene`) поддерживаются:

- `hero` — `hp`/`maxHp`, `hpCounter` (текущее здоровье в счётчике story),
  `armor` или `armorCounters` по стихиям `fire/water/air/earth`;
- `enemy.attack`, `enemy.attackRange`, `enemy.element` — ответная атака врага
  в конце хода; урон уменьшается бронёй героя от той же стихии;
- `enemy.resistances` — множители урона заклинаний по стихиям (`1` — полный,
  `0.5` — половина, `0` — иммунитет);
- `spells[].element` — стихия заклинания;
- `spellEndsTurn` — после каста ход сразу переходит врагу (для боевых книг;
  в тренировочной «Магической битве» по умолчанию выключено);
- `winScene` / `loseScene` — переходы после победы/поражения.

## 4. Pre-actions

`CoreActivityRef.preActions` — декларативный список преддействий:

```yaml
activity:
  type: zombie-combat
  preActions:
    - type: zombie-combat
      config:
        prebattleOnly: true
```

Выполнение:

```text
preAction → ... → main activity
```

Очередь хранится в `CoreState.activityQueue` и сохраняется в сейве.
Предбой «Крови зомби» — режим `prebattleOnly` внутри `zombie-combat`;
отдельного плагина `zombie-prebattle` больше нет.

## 5. Жизненный цикл

```text
story scene
  ↓ activity.start
active activity
  ↓ activity.event ... (сколько нужно)
active activity
  ↓ activity.finished
scene / goto
```

`CoreActivityState` хранит:

- `id`;
- `pluginId`;
- `pluginVersion`;
- `stateVersion`;
- `config`;
- `state`;
- `status`;
- `logStart`.

`logStart` фиксирует длину story-лога на старте activity. При завершении
activity служебный лог обрезается, чтобы боевые строки не оставались в story mode.

## 6. PluginContext

Плагин получает:

- counters;
- items;
- flags;
- encounters;
- rng;
- getAssetUrl/assetBase (где применимо).

`reduce` возвращает `PluginResult`:

```ts
{
  state: TState;
  effects: CoreEffect[];
  status: 'active' | 'completed' | 'cancelled';
  outcome?: unknown;
}
```

Эффекты применяются plugin host к `CoreState`; плагин не мутирует мир напрямую.

## 7. ViewModel

Activity возвращает `CoreViewModel`:

```ts
{
  title: string;
  presentation?: string;
  body: CoreViewNode[];
}
```

Поддерживаемые узлы:

- `activity` — layout со `status`, `log`, `stage`, `actions`, `chance`, `stopChance`, `dice`;
  - необязательное поле `state?: unknown` — презентационное состояние для
    кастомного renderer (используется `rybalka-competition` и `zombie-arcade`);
- `text`, `meter`, `button`;
- `sprite`, `sound`;
- `dice`, `resolution`;
- `combat`;
- `auto`;
- `versus`;
- `column` / `row`.

`activity`-узел используется рыбалкой, соревнованиями и аркадой. `combat` —
специализированный узел `CombatView`. Новый renderer выбирается по
`presentation` в `components/platform/activityRegistry.tsx`.

Кастомный renderer получает `node`, `onAction(action, payload?)`, `assetBase`
и `onExit`. `state` внутри `activity`-узла — непрозрачные данные для конкретной
презентации; ядро их не интерпретирует.

## 8. Логи

- story log — только повествование;
- activity log — только текущая механика;
- плагин не должен писать боевые строки в `CoreState.log`;
- собственный лог activity хранится в `state.log` и возвращается во ViewModel.

## 9. Sandbox-runtime

`AsyncActivityRuntime` (`lib/core/async-activity.ts`) и `lib/sandbox/*` позволяют
исполнять activity в Worker. UI-страницы `/dev/studio` и `/dev/sandbox` удалены;
sandbox остаётся библиотечным слоем для будущих инструментов.

## 10. Составные мини-игры

### `duel-competition`

- общий shell соревнования: стороны `host`/`guest`, раунды, счёт, синхронизация;
- конкретный конкурс хранится в `contestState` (`rybalka`);
- события: `start-round`, `stop-chance`, `guest-advance`, `drink-beer`,
  `next-round`, `restart`;
- `mode: 'bot' | 'pvp'`; в PvP стороны `host`/`guest` действуют независимо,
  события несут `payload.side`, а `guest-advance` не используется;
- презентация получает шансы и стадии через view state и не хранит правила.

### `arcade-mini-battle`

- фазы `intro` / `battle` / `shop` / `victory` / `defeat`;
- хранит волну, деньги, оружие, патроны, аптечки, выносливость и лут;
- `config.difficulty` (`easy` / `normal` / `hard`) задаёт стартовую выносливость
  30 / 20 / 10 соответственно;
- бой ведётся через вложенный `zombie-combat`: боевые события приходят в
  `arcade-mini-battle` как `battle`-payload и делегируются в его reducer;
- таймеры/анимации остаются в презентации, переходы фаз — в плагине.

## 11. Ограничения

- actions activity остаются строковыми (`attack`, `select:...`, `bait:...`);
- общей migration-map для activity state нет;
- `zombie-combat` и `rybalka-fishing` используют специализированные ViewModel-узлы;
- `CoreActivityNode.state` — непрозрачное поле, его формат не проверяется схемой;
- presentation `generic` есть в реестре, но активного производителя сейчас нет.
