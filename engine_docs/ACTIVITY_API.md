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
| `duel` | — | дуэль |
| `rybalka-fishing` | `fishing` | полноценная рыбалка |
| `zombie-combat` | `combat` | бой; `prebattleOnly` — предбой |
| `zombie-attrition` | `combat` | гранатный/браунинг-предбой |

`check`, `fishing`, `duel` возвращают обычные узлы ViewModel, а не activity-layout.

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
- `text`, `meter`, `button`;
- `sprite`, `sound`;
- `dice`, `resolution`;
- `combat`;
- `auto`;
- `versus`;
- `column` / `row`.

`activity`-узел используется рыбалкой. `combat` — специализированный узел
`CombatView`. Новый renderer выбирается по `presentation` в
`components/platform/activityRegistry.tsx`.

## 8. Логи

- story log — только повествование;
- activity log — только текущая механика;
- плагин не должен писать боевые строки в `CoreState.log`;
- собственный лог activity хранится в `state.log` и возвращается во ViewModel.

## 9. Sandbox-runtime

`AsyncActivityRuntime` (`lib/core/async-activity.ts`) и `lib/sandbox/*` позволяют
исполнять activity в Worker. UI-страницы `/dev/studio` и `/dev/sandbox` удалены;
sandbox остаётся библиотечным слоем для будущих инструментов.

## 10. Ограничения

- actions activity остаются строковыми (`attack`, `select:...`, `bait:...`);
- общей migration-map для activity state нет;
- `zombie-combat` и `rybalka-fishing` используют специализированные ViewModel-узлы;
- presentation `generic` есть в реестре, но активного производителя сейчас нет.
