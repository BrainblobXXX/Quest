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
games/<id>/                         # только контент и ассеты
  game.yaml
  story.yaml
  assets/
        ↓
lib/books/<id>/                     # BookConfig, BookAdapter, книжные plugins
lib/registry/                       # composition root: общие + книжные механики
        ↓
loadCoreGame() + parsePackageYaml()
        ↓
lib/core/                           # формальная машина, без книжных импортов
CoreStory
        ↓
CoreSession / dispatch()
        ↓
Plugin Host + MechanicPlugin (lib/mechanics для общих правил)
        ↓
CoreViewModel
        ↓
CoreGameScreen / CoreView / ActivityPresentation
        ↓
BookShell (меню книги по BookConfig + BookAdapter)
        ↓
localStorage (quest:core:<id>)
```

Оболочка книги (`components/platform/BookShell.tsx`) — стандартный слой для всех
книг: рендерит меню, опции, выбор персонажа и вход в сеть по декларативному
`BookConfig` из `lib/books/registry.ts`. Исключение — замороженная `magik-battle`:
она не зарегистрирована в `BOOKS` и открывается напрямую через `CoreGameScreen`.
`app/page.tsx` больше не содержит per-book веток.

## 3. Пакет

### `game.yaml`

- `format: game/1`;
- `id`, `title`, `entry`, `author`;
- `presentation`, `revision`, `theme`;
- `menuOnStart` — легаси-поле: меню книги теперь задаёт `BookAdapter.customMenu`
  (например, у «Тафофобии»), поле читается пакетом для совместимости;
- `features` — книго-специфичные фичи отображения (`duelStory`, `fishing`, …)
  вместо id-веток в общих компонентах;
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

- `title`, `text`, `speaker`, `image`;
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

Общие механики (`lib/mechanics`):

| id | назначение |
|---|---|
| `check` | проверка с формулой и сложностью |
| `fishing` | простая мини-игра рыбалки |
| `duel` | legacy-дуэль |
| `duel-arena` | файтинг: раунды, удары, защита |
| `duel-team` | командный файтинг |
| `tir` | общий тир: натяжение, дуга, мишени, solo/duel |
| `tactical` | тактическая арена: гексы, движение, заклинания, HP/атака врага, стихии |
| `brawl` | пошаговая потасовка отрядов 1–4: способности, дебаффы, предметы |

Общие механики лежат в `lib/mechanics`, книжные — в `lib/books/<id>/plugins` и подключаются книгой через `LoadedCoreGame.runtimePlugins`. Ядро не импортирует ни один из этих слоёв; общий composition root `lib/registry` нужен для серверной валидации, тестов и сборки; сетевые экраны собирают generic-механики + плагины своей книги. Story-пакет при этом остаётся data-only.

`preActions` позволяют выполнить activity перед основной:

```text
zombie-combat (prebattleOnly) → zombie-combat
```

Очередь хранится в `activityQueue` и сохраняется.

JSON Schema конфига плагин может экспортировать сам (`plugin.configSchema`):
`lib/registry/plugins.ts` и `lib/mechanics/index.ts` регистрируют такие схемы автоматически.

Подробнее: [ACTIVITY_API.md](ACTIVITY_API.md).

## 6. Presentation и UI

Плагин объявляет `presentation`; UI-реестр `components/platform/activityRegistry.tsx`
выбирает renderer. Книжные и тяжёлые view-профили подключаются через
`next/dynamic`, чтобы не попадать в eager-граф generic-экрана.

Текущие renderer-профили:

- `combat` → `CombatView`;
- `fishing` → `GenericActivityView`;
- `brawl` → `BrawlActivityView`;
- `taphophobia` → `TaphophobiaActivityView`;
- `generic` → `GenericActivityView` (резервный профиль);

Любой activity-плагин с незарегистрированным presentation автоматически получает
`GenericActivityView`; книжные и специальные профили регистрируются в
`activityRegistry.tsx` явно.
- `rybalka-competition` → `RybalkaCompetitionView`;
- `zombie-arcade` → `ArcadeMiniBattleView`;
- `steel-rat-arena` → `SteelRatArenaView`;

У `CoreView` также есть частные узлы `duel-arena` и `duel-team`, которые
рисуют соответствующие боевые view-компоненты.

`CoreView` отвечает только за диспетчеризацию узлов ViewModel; `GenericActivityView`
не знает про книжные presentation.

Оболочка книги — `components/platform/BookShell.tsx`: меню, опции, выбор
персонажа, «ПРОДОЛЖИТЬ/НАЧАТЬ ЗАНОВО» и вход в сеть по `BookConfig` +
`BookAdapter`. Описание книг — `lib/books/registry.ts`, ленивые загрузчики адаптеров — `lib/books/loadAdapter.ts` (`id → loader`). Книжные правила и иконки оружия приходят из адаптера/книжного конфига, а не из generic-экранов.
Composition root — `lib/registry/plugins.ts`: он знает общие и книжные механики, а `lib/core` — только контракты и runtime. Валидация и runtime используют каталог конкретной книги (`pluginsForBook(bookId)` / `genericPlugins + runtimePlugins`), а не глобальный список.
Книги без оболочки получают минимальное меню автоматически.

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

Актуальные пакеты (все через `BookShell`, кроме замороженной `magik-battle`):

- `games/duel-fight` — 23 сцены, пошаговый файтинг, сеть, выбор героини/бойца;
- `games/rybalka` — 8 сцен, рыбалка, лавка, диалоги, соревнование, сеть;
- `games/zombie-blood` — 414 сцен, бой, предбои, двери, диалоги, смерть,
  аркада `arcade-mini-battle`;
- `games/steel-rat` — 357 сцен, сюжетная книга с аркадой, activity `brawl`;
- `games/taphophobia` — 378 сцен, хоррор с мини-играми (минимальное меню);
- `games/magik-battle` — 3 сцены, **замороженная демка** тактики.

Пакеты используют один runtime. Легаси `quest2` в runtime отсутствует; старый
`lib/engine.ts` / `lib/parse.ts` / `lib/combat.ts` /
`components/screens/GameScreen.tsx` удалены; `lib/mechanics/*` — текущий слой общих механик.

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
