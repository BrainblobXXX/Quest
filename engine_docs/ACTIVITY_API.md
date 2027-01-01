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
  /** JSON Schema конфига; plugin-schemas подхватывает по manifest.id. */
  configSchema?: Record<string, unknown>;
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

`presentation` — id UI-профиля. Ядро его не интерпретирует. Книжные view-профили
подключаются в `activityRegistry` лениво через `next/dynamic`. `manifest.ui`
задаёт generic-подсказки вроде `competition`, `startLabel`, `foundLabel`. Если для presentation
нет явного renderer'а, activity-узел рисует `GenericActivityView`, поэтому новый
плагин с обычным activity-layout не требует правок в `activityRegistry.tsx`.
Схему конфига можно отдать в `plugin.configSchema`; отдельная запись в
`plugin-schemas.ts` тогда не нужна. Книжные плагины регистрируют схемы через
composition root `lib/registry/plugins.ts`.

## 3. Встроенные механики

| id | presentation | Режим |
|---|---|---|
| `check` | — | проверка |
| `fishing` | `generic`/`fishing` | простая рыбалка |
| `duel` | — | проверка/дуэль (legacy) |
| `duel-arena` | `duel-arena` | файтинг: раунды, удары, защита |
| `duel-team` | `duel-team` | командный файтинг |
| `tir` | `tir` | общий тир: натяжение лука, дуга, мишени, solo/duel, счёт |
| `tactical` | `tactical` | тактическая арена: гексы, заклинания, HP героя, атака врага, стихии/сопротивления |
| `brawl` | `brawl` (fallback → `generic`) | пошаговая потасовка: настраиваемые проверки, HP, намерения врага, оружие и предметы |

### Книжные механики

| id | presentation | Где | Режим |
|---|---|---|---|
| `steel-rat-arena` | `steel-rat-arena` | `lib/books/steelRat/arena` | волны, боссы и лавка Steel Rat |
| `duel-competition` | `rybalka-competition` | `lib/books/rybalka/plugins/duel-competition` | соревнование двух сторон (рыбалка) |
| `rybalka-fishing` | `fishing` | `lib/books/rybalka/plugins` | полноценная рыбалка |
| `zombie-combat` | `combat` | `lib/books/zombie/plugins` | бой; `prebattleOnly` — предбой |
| `zombie-attrition` | `combat` | `lib/books/zombie/plugins` | гранатный/браунинг-предбой |
| `arcade-mini-battle` | `zombie-arcade` | `lib/books/zombie/plugins` | аркадное выживание волнами |
| `taphophobia` | `taphophobia` | `lib/books/taphophobia/plugins` | мини-игры «Тафофобии» |

Книжные механики не входят в общий `lib/mechanics`: adapter/book attaches them to
`LoadedCoreGame.runtimePlugins`, а общий `lib/registry` знает их для тестов, серверной валидации и сборки;
сетевые экраны используют generic-механики + плагины своей книги. Плагины `duel-competition`,
`arcade-mini-battle` и `tir` — самостоятельные механики: они хранят собственную
state-machine, а вложенный бой/раунды делегируют существующим механикам
(`zombie-combat`, `brawl`, общим правилам рыбалки).

`check`, `fishing`, `duel` возвращают обычные узлы ViewModel, а не activity-layout.

### Check

`check` поддерживает два режима:

- `rollOver` (по умолчанию, обратная совместимость): `бросок + stat >= difficulty`,
  `difficulty` — число;
- `rollUnder`: `d100 <= target`, `stat` — счётчик навыка, `difficulty` —
  `regular`, `hard` (`floor(stat/2)`) или `extreme` (`floor(stat/5)`). Строковый
  уровень требует `stat`; без `stat` можно задать только числовую абсолютную
  цель; `formula` по умолчанию `1d100`.
- `bonusDice` / `penaltyDice` (только `rollUnder`) добавляют десятки d100 и
  выбирают лучшую/худшую десятку;
- `opposed` сравнивает `бросок + stat` с `бросок + opponentStat`; ничья по
  умолчанию — провал (`tie: success` меняет правило).

У сцены `roll` появился необязательный `stat`: значение счётчика прибавляется к
результату броска перед выбором диапазона `outcomes`. `roll_counter` умеет
`mode: subtract` — вычесть результат кубика из счётчика. Стартовые броски
(`stats[].roll`) и `CoreInitialRoll` уважают `formula`, включая `1d100`.

Коды-смещения (`codes`, `learn_code`, `code.use`), глобальные переходы
`globalTransitions` и динамические target-строки описаны в
[CORE_PRIMITIVES.md](CORE_PRIMITIVES.md).

### Brawl

JSON-схема `brawl` проверяет структуру полей; `characters`, `abilities` и другие
семантические требования проверяет `brawlPlugin.validate` на эффективном
конфиге (с дефолтами из `game.yaml`).

`brawl` — пошаговая потасовка отрядов 1–4 на 1–4. Необязательный `background` задаёт фон сцены (локацию боя) для team-stage. HP задаётся в `characters`;
у бойца две способности и до четырёх дебаффов (`bleed`, `stun`, `weak`,
`vulnerable`); `debuff` у способности необязателен. Порядок хода в начале раунда:
меньший HP раньше, равенство решает монетка; порядок фиксируется на раунд.
Атака проверяется монетами `coins` / `need` способности; по умолчанию 3 монеты /
2 орла. Предметы есть только у игрока: один бесплатный предмет за ход, не
заканчивающий ход. Враги выбирают способность монеткой и бьют живого
противника с минимальным HP. Оружие из инвентаря через `equipmentAbilities`
добавляет игроку приёмы; при наличии кольчуги и шлема выбирается вариант
`player_armour`. Имена управляемого/броневого персонажа и предметов брони
настраиваются (`playerCharacterId`, `armoredPlayerCharacterId`,
`playerArmorItemIds`). Анимация предмета (`animation`) может ставить паузу `item`
с событием `item:done`.

Общий конфиг `plugins.brawl` в `game.yaml`:

- `characters` — `name`, `hp`, `sprite`, `abilities` (ровно две ссылки);
- `playerCharacterId` / `armoredPlayerCharacterId` / `playerArmorItemIds` —
  переопределение управляемого персонажа и предметов, включающих броню
  (по умолчанию `player`, `player_armour`, `chainmail` + `helmet`);
- `abilities` — `title`, `damage`, необязательные `debuff`, `coins`, `need`,
  `animation`, `sound`, `area` (один бросок по монете на каждого противника);
- `debuffs` — названия статусов;
- `items` — роли предметов: `id`, `itemId` и/или `counterId`, `title`,
  `shortTitle`, `kind` (`smoke`/`sleep`/`belt`/`heal`), `heal`, `useText`,
  `fullHeal`, `keepInventory`, `chargesPerBattle`, `animation`;
- `equipmentAbilities` — предмет инвентаря → дополнительные способности игрока;
- `actionPack` — JSON-пакет анимаций оружия/предметов;
- `itemDelayMs` — пауза на анимацию использования предмета;
- `text` — локализованные подписи и шаблоны сообщений;
- `idleFps` / `actionFps` / `reactionFps` / `animationFps` — частота idle, attack, block/hurt и death;
- `actionDelayMs` — пауза после атаки/блока перед следующим ходом;
- `finishDelayMs` — пауза перед переходом после победы/поражения.

Сцена задаёт `party` (по умолчанию `[playerCharacterId ?? 'player']`), `enemies` (1–4 id),
`allowItems`, `availableItems`, `outcomes`, `winScene`, `loseScene`.
События activity: `ability|<abilityId>|<participantId>`, `item|<role>`,
`item|<role>|<participantId>`, `item:done` (после паузы анимации предмета) и
`finish` (после паузы).

При победе/поражении плагин оставляет death-анимацию активной и через
`finishDelayMs` (в «Стальной крысе» 1000 мс = 0.48 с анимации + 0.52 с после)
автоматически завершает activity переходом `goto`. View показывает
участников, их HP и дебаффы, текущий ход, лог и доступные способности/предметы;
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
