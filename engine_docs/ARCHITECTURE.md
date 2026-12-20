# Архитектура Core Kernel

Статус: актуальная реализация `game/1` + `story/1`.

## 1. Назначение

Core Kernel — чистый TypeScript-движок книги-игры:

- читает пакет `game.yaml` + `story.yaml`;
- строит `CoreStory`;
- ведёт `CoreState` и `CoreSession`;
- выполняет выборы, условия, эффекты, броски и переходы;
- запускает activity через plugin host;
- сохраняет и восстанавливает состояние;
- не импортирует React, DOM, localStorage или браузерные API.

UI — отдельный слой: получает `CoreViewModel` и рисует его.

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

### `game.yaml`

- `format: game/1`;
- `id`, `title`, `entry`, `author`;
- `presentation`, `revision`, `theme`;
- `genre`, `type`, `status`, `cover`;
- `initial` (playerName, counters, items, flags);
- `plugins`.

`cover` — путь относительно пакета; его читает API библиотеки. Обложка не входит
в `CoreStory` и не участвует в навигации.

`theme` — необязательный id темы книги. Если рядом с `game.yaml` есть
`theme.css`, движок подключает его при открытии книги и ставит
`data-book-theme` на экран игры. Подробнее: [THEMES.md](THEMES.md).

### `story.yaml`

- `format: story/1`;
- `hiddenCounters`;
- `assets`;
- `stats`;
- `items`;
- `encounters`;
- `map`;
- `scenes`.

Сцена:

- `title`, `text`, `speaker`, `image`, `music`, `musicTracks`;
- `prop` или `props`;
- `dialogue`;
- `choices`, `next`, `nextRoute`, `roll`, `ending`;
- `onEnter`;
- `activity`;
- `deathEffect`, `openedProps`.

`props` — массив объектов `{ id, image, opened?, alt?, label? }`. Дверные
ассеты и остальная мебель используют один и тот же механизм.

## 4. Состояние и команды

`CoreState` содержит:

- `version` (сейчас `2`);
- player/party;
- world counters;
- flags, clues, quests;
- time;
- visited;
- status;
- story log;
- encounters;
- `activity` / `activityQueue`;
- `openedProps`, `initialCounters`, `sceneLogStart`.

`CoreSession` добавляет story, rng, events и registry.

Основные команды `dispatch()`:

```text
choose       — выбрать вариант
advance      — перейти по next / nextRoute
roll         — применить бросок сцены
activity.start / activity.event
effects      — применить готовый список эффектов
goto         — диагностический/сюжетный переход
restart
```

## 5. Activity и плагины

Activity — временная механика, забирающая управление у story mode.

```text
scene.activity → activity.start → active
active → activity.event → active / completed
completed → story scene / goto
```

Встроенные плагины:

| id | назначение |
|---|---|
| `check` | проверка с формулой и сложностью |
| `fishing` | простая мини-игра рыбалки |
| `duel` | legacy-дуэль |
| `duel-arena` | файтинг: раунды, удары, защита |
| `duel-team` | командный файтинг |
| `duel-competition` | соревнование двух сторон; сейчас рыболовный контест |
| `rybalka-fishing` | полноценная рыбалка «Рыбалки» |
| `zombie-combat` | бой и режим `prebattleOnly` |
| `zombie-attrition` | гранатный/браунинг-предбой между сценами |
| `arcade-mini-battle` | аркадное выживание волнами «Крови зомби» |
| `tactical` | тактическая мини-игра |
| `taphophobia` | мини-игры «Тафофобии» (дыхание, телефон, огонь, замки, рулетка и др.) |

`preActions` позволяют выполнить activity перед основной:

```text
zombie-combat (prebattleOnly) → zombie-combat
```

Очередь хранится в `activityQueue` и сохраняется.

Подробнее: [ACTIVITY_API.md](ACTIVITY_API.md).

## 6. Presentation и UI

Плагин объявляет `presentation`; UI-реестр `components/platform/activityRegistry.tsx`
выбирает renderer.

Текущие renderer-профили:

- `combat` → `CombatView`;
- `fishing` → `GenericActivityView`;
- `generic` → `GenericActivityView` (резервный профиль, сейчас нет активного производителя);
- `rybalka-competition` → `RybalkaCompetitionView` (core-соревнование);
- `zombie-arcade` → `ArcadeMiniBattleView` (core-аркада).

У `CoreView` также есть частные узлы `duel-arena` и `duel-team`, которые
рисуют соответствующие боевые view-компоненты.

`CoreView` не импортирует конкретные боевые/рыболовные компоненты.

Сюжетный и standalone UI:

- `CoreGameScreen` — сюжетный режим и хост для standalone-мини-игр;
- `CoreView` — узлы ViewModel;
- `DialogueSceneView` — диалоги;
- `SceneProps`, `SceneImage`, `CoreItemChanges` — ассеты и предметы;
- `useTypewriter` — общий typewriter истории и диалогов.

Standalone-мини-игры (рыболовное соревнование, аркада «Кровь зомби»)
запускаются через `CoreGameScreen` с отдельным `story.id` и synthetic-сценой,
а story-обвязка скрывается CSS-классом. Встроенного отдельного экрана для них
больше нет; `CoreBattleScreen` удалён.

Подробнее: [PRESENTATION.md](PRESENTATION.md), [STORY_UI.md](STORY_UI.md).

## 7. Книги

Актуальные пакеты:

- `games/rybalka` — 8 сцен, рыбалка, лавка, диалоги;
- `games/zombie-blood` — 414 сцен, бой, предбои, двери, диалоги, смерть,
  аркада `arcade-mini-battle`.

Пакеты используют один runtime. Легаси `quest2` в runtime отсутствует.

## 8. Ассеты

- предметы: `assets/items/`;
- мебель и двери: `assets/furniture/`, `assets/furniture/doors/`;
- иллюстрации сцен: `assets/images/`;
- портреты/фоны диалогов: `assets/dialogue/`;
- оружие: `assets/weapons/`;
- звук: `assets/music/`, `assets/sounds/`;
- обложка: `assets/cover.*`.

Правила: [ASSETS.md](ASSETS.md).

## 9. Сохранения

`CoreSave` хранит формат, storyId, revision, state, seed и events.
Ключ: `quest:core:<storyId>`.

При загрузке проверяются формат, storyId, revision и текущая сцена. Плагины
могут реализовать `migrate`.

Подробнее: [SAVE_MIGRATIONS.md](SAVE_MIGRATIONS.md).

## 10. Текущие ограничения

- actions activity остаются строковыми (`attack:...`, `select:...`);
- activity state version хранится, но отдельной общей migration-map нет;
- sandbox-runtime есть, UI-страницы `/dev/studio` и `/dev/sandbox` удалены;
- activity-узел может нести `state?: unknown` для кастомной презентации;
- таймеры ботов/анимаций остаются в React-презентации, а не в core;
- уникальные враги «Крови зомби» пока используют общий спрайт зомби;
- не все сцены имеют иллюстрации — это опциональный слой.
