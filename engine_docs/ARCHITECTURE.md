# Архитектура Core Kernel

Статус: актуальная реализация `game/1` + `story/1`.

## 1. Назначение

Core Kernel — чистый TypeScript-движок книги-игры:

- читает пакет `game.yaml` + `story.yaml`;
- строит `CoreStory`;
- ведёт `CoreState`;
- применяет выборы, условия, эффекты и броски;
- запускает activity через plugin host;
- сохраняет состояние;
- не импортирует React, DOM или localStorage.

UI — отдельный слой. Он получает `CoreViewModel` и рисует его.

## 2. Слои

```text
games/<id>/
  game.yaml
  story.yaml
  assets/
        ↓
loadCoreGame() + parsePackageYaml()
        ↓
CoreStory
        ↓
CoreSession / dispatch()
        ↓
Plugin Host + MechanicPlugin
        ↓
CoreViewModel
        ↓
CoreGameScreen / CoreView / ActivityPresentation
        ↓
localStorage (quest:core:<id>)
```

## 3. Пакет

`game.yaml`:

- `format: game/1`;
- `id`, `title`, `entry`, `author`;
- `presentation`;
- `revision`;
- `initial` (playerName, counters, items, flags);
- `plugins`.

`story.yaml`:

- `format: story/1`;
- `hiddenCounters`;
- `assets`;
- `stats`;
- `items`;
- `encounters`;
- `map`;
- `scenes`.

Сцена:

- `text`, `title`, `image`, `music`, `prop`;
- `choices`, `next`, `roll`, `ending`;
- `onEnter`;
- `activity`.

## 4. Состояние

`CoreState` содержит:

- player/party;
- world counters;
- flags;
- clues;
- quests;
- time;
- visited;
- status;
- story log;
- pluginState;
- active activity.

`CoreSession` добавляет story, seed, rng, events и registry.

## 5. Activity

Activity — временная механика:

```text
scene.activity → activity.start → active
active → activity.event → active / completed
```

Плагин получает `PluginContext`:

- counters;
- items;
- flags;
- rng;
- getAssetUrl.

Плагин возвращает:

- новое state;
- `CoreEffect[]`;
- статус;
- outcome.

`logStart` отделяет activity-лог от story-лога.

## 6. Presentation

Плагин объявляет `presentation`:

- `combat`;
- `fishing`;
- `generic`.

UI-реестр `components/platform/activityRegistry.tsx` выбирает renderer.
`CoreView` не импортирует конкретные боевые/рыболовные компоненты.

`fishing` уже использует семантический `activity` layout.
`combat` пока остаётся специализированным ViewModel-узлом, но его actions типизированы.

## 7. Книги

Актуальные пакеты:

- `games/rybalka` — fishing activity, 5 сцен;
- `games/zombie-blood` — 411 сцен, combat, attrition, rolls, shop, stats.

«Кровь зомби» — legacy-конвертация, «Рыбалка» — ручной пакет.
Обе используют один runtime.

## 8. UI

- `/` — ламповый интерфейс и story mode;
- `CoreGameScreen` — story mode;
- `CoreView` — generic nodes;
- `ActivityPresentation` — presentation-профили;
- `CombatView` — бой;
- `FishingView` — рыбалка;
- `/dev/studio` — Studio;
- `/dev/sandbox` — sandbox.

## 9. Сохранения

`CoreSave` хранит:

- format/version;
- storyId;
- storyRevision;
- state;
- seed;
- events.

Подробнее: [SAVE_MIGRATIONS.md](SAVE_MIGRATIONS.md).

## 10. Ограничения

- combat actions пока строковые;
- encounter уже хранится в `CoreState.encounters`, но `horde` пока остаётся совместимым fallback;
- prebattle живёт в combat-плагине;
- нет asset manifest;
- нет activity state migrations;
- `roll_counter` использует не seed-контекст.

Планы: [ROADMAP.md](ROADMAP.md), [PLATFORM_PLAN.md](PLATFORM_PLAN.md).
