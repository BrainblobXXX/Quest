# Activity API

Статус: актуально для Core Kernel (`game/1` + `story/1`).

## 1. Назначение

Activity — это механика, которая временно забирает управление у story mode:
бой, рыбалка, проверка, столкновение. Activity не рисует DOM и не импортирует
React. Она возвращает `CoreViewModel`, а UI выбирает renderer.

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
  apiVersion: string;
  kind: 'mechanic' | 'presentation';
  presentation?: string;
  configSchema?: string;
  capabilities?: readonly ('assets' | 'audio' | 'network' | 'storage')[];
};
```

`presentation` — id UI-профиля. Ядро его не интерпретирует.

## 2.1. Pre-actions

`CoreActivityRef.preActions` — декларативный список преддействий:

```yaml
activity:
  type: zombie-combat
  preActions:
    - type: grenade
      optional: true
```

Pre-actions выполняются последовательно перед основной activity:

```text
zombie-combat (prebattleOnly) → zombie-combat
```

Очередь хранится в `CoreState.activityQueue` и сохраняется в сейве.
Предбой «Крови зомби» теперь режим `prebattleOnly` внутри `zombie-combat`.

## 3. Жизненный цикл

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
activity её служебный лог обрезается, чтобы боевые строки не оставались в
story mode.

## 4. ViewModel

Сейчас UI поддерживает:

- `activity` — семантический layout, уже используется рыбалкой;
- `actions` с `shortcut`;
- `text`;
- `meter`;
- `button`;
- `sprite`;
- `sound`;
- `dice`;
- `resolution`;
- `combat`;
- `fishing`;
- `auto`;
- `versus`;
- `column` / `row`.

`CoreViewModel.presentation` указывает, какой renderer использовать.
UI-реестр находится в `components/platform/activityRegistry.tsx`; core не
импортирует `CombatView`/`FishingView`.

`activity`-узел содержит `status`, `log`, `stage`, `actions` и не требует нового
`case` в `CoreView`. `combat` пока остаётся специализированным профилем.

## 5. Логи

- story log — только повествование;
- activity log — только текущая механика;
- плагин не должен писать боевые строки в `CoreState.log`;
- для собственного лога activity использует поле `state.log` и возвращает его
  в ViewModel.

## 6. Текущие ограничения

- fishing уже использует generic `activity`, actions имеют shortcut;
- combat пока использует специализированный `combat`-узел;
- encounters уже в CoreState, но pre-actions ещё нет;
- actions пока остаются строковыми (`attack:...`, `bait:...`);
- нет общей схемы action descriptors;
- `combat` и `fishing` пока остаются специализированными ViewModel-узлами;
- presentation registry уже отделяет UI от ядра, но новые семантические layout
  nodes ещё не введены.

## 7. Следующий шаг

1. `CoreActivityLayout` (`status`, `log`, `stage`, `actions`, `chance`).
2. `CoreActivityAction` с `shortcut`, `tone`, `disabled`.
3. Generic `activity` node вместо частных `combat`/`fishing`.
4. Renderer profiles: `generic`, `combat`, `fishing`, `map`.
