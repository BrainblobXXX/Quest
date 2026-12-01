# План платформы: микроядро и плагины

Статус: этапы 0–6 в основном работают. Актуальное ядро: `lib/core` (`game/1` + `story/1`), два игровых пакета, activity-плагины, presentation registry, Studio и sandbox. Следующие приоритеты — activity layout/actions, encounters/pre-actions, asset manifest, миграции activity и документация QuestParser.
Формат: `story/1` + плагины; текущий UI — ламповый story mode и presentation-профили activity.

## 1. Целевая схема

```text
Game Package
  manifest / story / rules / plugin configs / assets
        ↓
Core Kernel
  состояние, команды, события, условия, эффекты,
  RNG, время, инвентарь, сохранения
        ↓
Plugin Host
  встроенные механики + декларативные мини-игры
        ↓
Presentation Profiles
  classic storybook / combat VS / visual novel / map
```

## 2. Границы MVP

Входит:

- чистое ядро без React/DOM;
- story graph: сцены, выборы, условия, эффекты;
- generic counters/items/flags/clues/party/time;
- детерминированный RNG;
- сохранение и загрузка состояния;
- package `game.yaml` + `story.yaml` + assets;
- встроенные плагины: check, combat, простой minigame;
- authoring SDK: validate/preview/simulate;
- presentation profiles: classic и visual novel.

Не входит в первую версию:

- сторонний исполняемый код;
- Worker/iframe/WASM sandbox;
- marketplace;
- мультиплеер;
- сложный тактический/карточный бой;
- обязательная миграция старых `quest/2`-пакетов.

## 3. Архитектурные решения

### ADR-001. Микроядро

- ядро — чистый TypeScript;
- никаких React/DOM/localStorage в `lib/core`;
- состояние immutable, изменения через команды;
- детерминированный replay;
- ядро можно запускать в CLI.

### ADR-002. Формат Game Package

```text
games/<id>/
  game.yaml
  story.yaml
  assets/
```

`game.yaml` — метаданные, entry, presentation, plugins, initial state.
`story.yaml` — сцены, выборы, условия и эффекты.

### ADR-003. Плагины

- `MechanicPlugin` содержит состояние и правила;
- `PresentationProfile` отвечает за отображение;
- плагин возвращает типизированные `WorldEffect`, а не мутирует мир;
- plugin state сериализуем и версионируется;
- в MVP — только встроенные плагины и декларативные конфиги;
- sandboxed-плагины — отдельный этап.

### ADR-004. Визуальная новелла

VN — встроенный presentation profile, а не мини-игровой плагин.
Dialogue — отдельная activity, которая может отображаться по-разному.

### ADR-005. Безопасность и экосистема

- пользовательский код не исполняется в main thread;
- внешние плагины — Worker (реализовано), iframe/WASM (позже);
- capability-модель: assets/audio/network/storage;
- версии плагинов и контракта обязательны;
- marketplace и подпись — после MVP.

## 4. Этапы

### Этап 0 — решения и границы

- [x] выбрать вариант E;
- [x] зафиксировать ADR;
- [x] определить `lib/core` как чистый слой;
- [x] определить границы плагинов и presentation;
- [ ] заменить legacy-тесты на фикстуры нового формата.

### Этап 1 — Core Kernel

- [x] `CoreState`, `CoreStory`, `CoreCondition`, `CoreEffect`;
- [x] story session: start, choices, advance, restart;
- [x] детерминированный RNG;
- [x] headless-тесты;
- [x] сохранение/восстановление сессии;
- [x] CLI-прохождение (`scripts/core-demo.ts`);
- [x] package loader `game.yaml` + `story.yaml`;
- [x] CLI validate/simulate для пакета;
- [x] пример `examples/core-demo`;
- [x] JSON Schema пакета;
- [x] миграции состояния (`CORE_STATE_VERSION = 2`).

### Этап 2 — Package и parser

- [x] `game.yaml` + `story.yaml`;
- [x] сборка `CoreStory` и проверка ссылок;
- [x] валидатор-команда (`npm run core:validate`);
- [x] симулятор (`npm run core:simulate`);
- [x] JSON Schema (`engine_docs/schemas`).

### Этап 3 — Plugin API и Host

- [x] `MechanicPlugin`;
- [x] plugin registry;
- [x] declarative ViewModel;
- [x] встроенные check/combat/minigame;
- [x] версии плагинов и выбор версии;
- [x] activity state с `pluginVersion`.

### Этап 4 — Authoring SDK

- [x] браузерный редактор `game.yaml` + `story.yaml`;
- [x] проверка пакета в браузере;
- [x] запуск CoreSession без старого GameScreen;
- [x] первый вертикальный срез `check` + `fishing`;
- [x] импорт/экспорт `game.yaml` + `story.yaml` из Studio;
- [x] conformance kit (`runPluginConformance`).
- [x] JSON Schema и runtime-валидация пакета;
- [x] JSON Schema конфигов встроенных плагинов.

### Этап 5 — Presentation Profiles

- [x] classic storybook;
- [x] visual novel;
- [x] переключение профиля без изменения данных истории;
- [x] портрет/спикер/выражение/фон в CoreScene;
- [x] боевой `duel`-плагин (headless);
- [x] combat VS-профиль;
- [x] map-профиль;
- [x] первый пакет на новом формате (`games/rybalka`);
- [x] пошаговая мини-игра `rybalka-fishing`;
- [x] загрузка сцен/портретов/фонов/карт через `assetBase`.
- [x] `resolution` ViewModel: нейтральная шкала + накопительный лог;
- [x] sprite-skin `resolution-animation/1` + fallback на шкалу;
- [ ] реальный спрайт-лист поплавка (сейчас намеренно отсутствует для проверки fallback).

### Этап 6.5 — Интеграция с ламповым интерфейсом

- [x] `/` остаётся основным интерфейсом Monoblock;
- [x] новый пакет загружается через `loadCoreGame`;
- [x] `CoreGameScreen` внутри lamp UI;
- [x] «Рыбалка» запускается из библиотеки `/`;
- [x] Studio вынесена в `/dev/studio`;
- [x] sandbox вынесен в `/dev/sandbox`;
- [ ] сейвы нового формата в lamp UI;
- [ ] sandbox-activity внутри lamp UI.

### Этап 6 — Sandbox и экосистема

- [x] Worker-sandbox (`/dev/sandbox`);
- [x] permissions: network/storage/audio;
- [x] версионированный registry;
- [x] runtime JSON Schema;
- [ ] iframe/WASM sandbox;
- [x] async Activity Host для sandbox-плагинов;
- [x] HMAC-подпись пакета и `SignedPluginRegistry` (прототип);
- [ ] marketplace.

## 5. Критерий готовности MVP

Игрок может:

1. запустить пакет;
2. пройти сцены с выборами и условиями;
3. использовать статы/инвентарь/флаги;
4. пройти проверку и бой;
5. пройти декларативную мини-игру;
6. сохраниться в середине мини-игры;
7. увидеть диалог в classic и VN-профиле;
8. автор может добавить новую механику как плагин, не меняя ядро.


## 7. Текущая реализация Core Kernel

Реализовано:

- `CoreStory` / `CoreState` / `CoreSession`;
- `game/1` + `story/1`;
- conditions/effects, roll, shop, activities;
- `zombie-combat`, `zombie-attrition`, `rybalka-fishing`, `check`, `duel`;
- presentation registry (`combat`, `fishing`);
- activity log boundary;
- story stats (`max`, `vital`);
- story revision в save;
- единый `createBuiltinRegistry()`.

Следующие задачи:

1. semantic `CoreActivityLayout`;
2. action descriptors;
3. encounters/pre-actions;
4. asset manifest;
5. activity state migrations;
6. seeded RNG для effects;
7. документация QuestParser.
