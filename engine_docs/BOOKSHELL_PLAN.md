# План BookShell — data-driven оболочка книг (UI-5)

Статус: **реализовано** (B-1…B-6). Дополняет `STABILIZATION_PLAN.md` (этап 4,
UI-5), не отменяет его. Цель — убрать per-book экранные машины и заменить их
одной декларативной оболочкой, чтобы **новые книги добавлялись данными, а не
кодом**.

> Реализация: `components/platform/BookShell.tsx`, `lib/books/*`
> (`types`, `registry`, `adapter`, `adapters`, адаптеры `duel`/`rybalka`/`zombie`/
> `taphophobia`/`simple`). Дополнительно к плану добавлены `BookAdapter.customMenu`
> (кастомное меню книги — у «Тафофобии» это могила/ворон/музыка) и
> `BookConfig.authorsScene` (экран «Об авторах»). `magik-battle` — заморожена и
> в `BOOKS` не входит. Старые `*BookScreen.tsx` и `lib/duel/commentator.ts`
> удалены; внутренняя `TaphophobiaMenu`-ветка из `CoreGameScreen` тоже удалена
> (меню полностью в `customMenu`).

---

## 1. Проблема

Сейчас для каждой «особой» книги существует отдельный React-компонент-оболочка
со своей копией машины меню, навигации, аудио и входа в сеть:

| Файл | Книга | Экранные состояния |
|---|---|---|
| `components/duel/DuelBookScreen.tsx` | duel-fight | `menu`/`single`/`story-save`/`story-select`/`bot-select`/`network`/`options`/`game` |
| `components/rybalka/RybalkaBookScreen.tsx` | rybalka | `menu`/`single`/`story-save`/`network`/`competition`/`options`/`game` |
| `components/zombie/ZombieBookScreen.tsx` | zombie-blood | `menu`/`single`/`story-save`/`arcade`/`options`/`game` |

Дублируются:
- разметка `duel-screen duel-select duel-menu` + `duel-menu-item`;
- обработка клавиатуры (стрелки / Enter / Esc / цифры);
- инъекция темы (уже частично вынесена в `lib/useBookTheme.ts`);
- переключение музыки меню;
- логика «ПРОДОЛЖИТЬ / НАЧАТЬ ЗАНОВО» (`story-save`);
- вход в сеть / standalone-режим.

Кроме того, общий код всё ещё знает конкретные игры:

- `app/page.tsx#L196-L220` — `if (id === 'duel-fight')` → отдельный экран
  (`duel`/`zombie`/`rybalka`/`game`), 4 состояния вместо одного;
- (уже исправлено) `CoreGameScreen` проверял `core.story.id === 'taphophobia'` —
  вынесено в `menuOnStart`.

Всё это мешает добавлять новую книгу «с оболочкой» без правки общего кода.

---

## 2. Цель и границы

**Цель:** один компонент `BookShell`, рендерящий меню/опции/выбор персонажа/сеть
по декларативному `BookConfig`; `page.tsx` становится единой точкой входа
(данные → экран), без per-book веток.

**Что входит:**
- декларативный `BookConfig` + тип;
- `BookShell` (меню, клавиатура, аудио, тема, делегирование в `CoreGameScreen`
  и сетевые экраны);
- реестр конфигов в одном месте (не разбросан по файлам);
- миграция на конфиг **всех не-замороженных книг** — включая `steel-rat` и
  `taphophobia`, у которых оболочки сейчас нет (им добавляется стандартное меню);
- регрессия: все книги по-прежнему проходятся.

**Что НЕ входит (явно вне объёма):**
- изменение самого `CoreGameScreen`/`CoreView`/activity-плагинов;
- перенос `DuelNetworkScreen`/`RybalkaNetworkScreen` на новую сеть;
- замороженная `magik-battle` (остаётся как есть);
- правка контента книг.

> Решение (уточнено заказчиком): BookShell — **стандартная часть движка**, а не
> только «оболочка трёх режимных книг». Книга без оболочки получает минимальное
> меню: ПРОДОЛЖИТЬ / НАЧАТЬ ЗАНОВО (если есть сейв), ОПЦИИ (если есть), НАЗАД.

---

## 3. Текущая фактура (что переносим)

По каждой книге нужно сохранить поведение:

### duel-fight
- Меню: Одиночная / Сеть.
- Одиночная: Режим истории (выбор героини) / Битва с ботом (выбор персонажей) / Опции / Назад.
- Опции: сложность `easy|normal|hard` (глобальный localStorage +
  `runOptions.duelDifficulty` в сейве, восстановление при «ПРОДОЛЖИТЬ»).
- Сеть: `DuelNetworkScreen` (host/guest, персонажи, реконнект).
- `story-save`: ПРОДОЛЖИТЬ / НАЧАТЬ ЗАНОВО / НАЗАД.

### rybalka
- Меню: Одиночная / Сеть.
- Одиночная: Режим истории / Соревнование с ботом (`rybalka-competition`,
  standalone, `saveProgress=false`) / Опции / Назад.
- Опции: булев флаг «подсказка в мини-игре».
- Сеть: `RybalkaNetworkScreen`.

### zombie-blood
- Меню: Одиночная.
- Одиночная: Режим истории / Аркада (`zombie-arcade`, standalone) / Опции / Назад.
- Опции: сложность, «расходовать патроны», «автомедитация» (три глобальных
  localStorage-настройки).

### steel-rat (сейчас без оболочки)
- Только сюжетная история через `CoreGameScreen`.
- Нужно минимальное меню: ПРОДОЛЖИТЬ / НАЧАТЬ ЗАНОВО (по наличию сейва) / НАЗАД.
- Опций/сети/standalone нет.

### taphophobia (сейчас без оболочки, `menuOnStart: true`)
- Сюжетная история + внутреннее меню (авторы/правила).
- Нужно стандартное меню: ПРОДОЛЖИТЬ / НАЧАТЬ ЗАНОВО / НАЗАД.
- Внутреннее `menuOnStart`-меню сохраняется (это внутри `CoreGameScreen`, не оболочка).

---

## 4. Предлагаемая модель `BookConfig`

Декларативное описание, без JSX. Псевдотип:

```ts
type BookSingleMode =
  | { id: string; label: string; kind: 'story' }
  | { id: string; label: string; kind: 'competition'; storyId: string; startScene: string }
  | { id: string; label: string; kind: 'arcade'; storyId: string; startScene: string }
  | { id: string; label: string; kind: 'bot-battle'; startScene: string; flags: Record<string, string> };

type BookOption =
  | { id: string; label: (value: string) => string; kind: 'select'; values: string[] }
  | { id: string; label: (value: boolean) => string; kind: 'toggle' };

type BookNetwork =
  | { present: false }
  | { present: true; screen: 'duel' | 'rybalka' };

type BookConfig = {
  id: string;
  title: string;
  kicker: string;
  logo: string;                  // путь ассета логотипа
  menuBackground: string;        // путь фона меню
  menuMusic: string;             // плейлист/трек меню
  singleLabel: string;           // «ОДИНОЧНАЯ ИГРА»
  singleModes: BookSingleMode[]; // без «НАЗАД» — его добавляет оболочка
  network: BookNetwork;
  networkLabel?: string;         // «ИГРА ПО СЕТИ»
  options: BookOption[];
  storySave: { continueLabel: string; restartLabel: string };
  characterSelect?: { id: string; kind: 'story' | 'bot'; ... };
};
```

Опции ссылаются на уже существующие хранилища:
- duel: `lib/duel/difficulty.ts`;
- zombie: `lib/zombieDifficulty.ts` / `lib/zombieStoryAmmo.ts` /
  `lib/zombieStoryAutoMedkit.ts`;
- rybalka: `lib/fishingSettings.ts`.

### Принципы конфига
1. **Без игровой логики в конфиге.** Только id/строки/флаги; поведение
   (`applyDuelDifficultyToStory`, `preloadDuelStoryAssets`, сборка
   `competitionCore`/`arcadeCore`) остаётся в маленьких адаптерах, которые
   оболочка вызывает по `kind`.
2. **Строки локализуемы.** Все label — строки (или функции от текущего значения
   опции), без хардкода в разметке.
3. **Конфиги лежат рядом с кодом книги** (например `lib/books/duel.ts`), а не
   в общем `page.tsx`.

---

## 5. Новая структура

```
lib/books/
  types.ts          # BookConfig, BookSingleMode, BookOption, BookNetwork
  registry.ts       # BOOKS: Record<id, BookConfig> (единственный реестр)
  duel.ts           # конфиг duel-fight + адаптер сложности/выбора героини
  rybalka.ts        # конфиг rybalka + адаптер competition
  zombie.ts         # конфиг zombie-blood + адаптер arcade/опций
components/platform/
  BookShell.tsx     # универсальная оболочка (меню/клавиатура/аудио/тема)
  BookMenu.tsx      # (опционально) вынести пункт меню + навигацию
  BookOptions.tsx   # рендер опций по BookOption[]
```

`app/page.tsx` упрощается до:

```tsx
// псевдокод
const config = BOOKS[id];
if (config) setBook(config);   // один state, одно состояние 'book'
else { core = await loadCoreGame(id); setCoreGame(core); setScreen('game'); }
```

Т.е. остаётся ровно один путь: `BookShell` по `BookConfig` из реестра. Веток
по id больше нет; `CoreGameScreen` вызывается только внутри `BookShell`.

---

## 6. Этапы

### Этап B-1 — типы и реестр (без изменения поведения)
- Ввести `lib/books/types.ts` и `lib/books/registry.ts`.
- Зарегистрировать **все пять** книг (duel-fight, rybalka, zombie-blood,
  steel-rat, taphophobia) с минимальным конфигом, который пока **не**
  используется в рендере (только компилируется и типизируется).
- Критерий: `typecheck` + `lint` зелёные, поведение не меняется.

### Этап B-2 — BookShell для zombie-blood (самая простая режимная книга)
- `BookShell.tsx`: меню → single → (story-save | arcade | options) → game.
- Мигрировать `ZombieBookScreen` на `BookShell` (меню/клавиатура/аудио/опции).
- Оставить `ZombieBookScreen` тонкой обёрткой над `BookShell` до полной
  проверки, затем удалить дубликат.
- Критерий: zombie-blood в браузере идентичен текущему (меню, аркада, история,
  опции, «ПРОДОЛЖИТЬ»).

### Этап B-3 — rybalka (плюс network и competition)
- Добавить в `BookShell` поддержку `network.present` и `competition`-режима.
- Мигрировать `RybalkaBookScreen`.
- Критерий: история + соревнование + сеть (host/guest) работают.

### Этап B-4 — duel-fight (плюс character-select и bot-battle)
- Добавить `characterSelect` (героиня/бот) и `bot-battle`-режим.
- Мигрировать `DuelBookScreen`.
- Критерий: история (выбор героини), битва с ботом, сеть, сложность +
  восстановление сложности из сейва работают.

### Этап B-5 — «голые» книги получают минимальное меню
- Подключить `steel-rat` и `taphophobia` через `BookShell` с минимальным
  меню (ПРОДОЛЖИТЬ / НАЧАТЬ ЗАНОВО по наличию сейва, НАЗАД).
- Внутреннее `menuOnStart`-меню тафофобии остаётся внутри `CoreGameScreen`.
- Критерий: обе книги открываются через стандартное меню и проходятся.

### Этап B-6 — единый вход в `page.tsx` и удаление дубликатов
- `page.tsx` использует реестр, убирает per-id ветки и отдельные state-поля
  (`duelBook`/`zombieBook`/`rybalkaBook`/`coreGame` → один `book`/`game`).
- Удалить старые `*BookScreen.tsx` после миграции (или оставить как тонкие
  обёртки, если нужен переходный период).
- Критерий: библиотека открывает все книги, нет упоминаний `core.story.id`
  в общих экранах.

---

## 7. Риски и защита

1. **Регресс трёх рабочих книг** — самый большой риск.
   Защита: миграция по одной книге (B-2 → B-3 → B-4), после каждой — живое
   ревью в браузере (`npm start`, `curl :3100`) и проверка всех переходов меню.
2. **Клавиатурная навигация** легко ломается при переносе.
   Защита: `BookMenu`/навигация выносится один раз и покрывается smoke-тестами
   (см. OPS-6) на уровне конфига (набор экранов/пунктов).
3. **Опции и сложность** завязаны на разные localStorage-ключи.
   Защита: `BookOption` декларирует только id/значения; загрузка/сохранение
   остаётся в существующих модулях (`lib/duel/difficulty.ts` и др.), не
   переписывается.
4. **Сетевые экраны** (`DuelNetworkScreen`/`RybalkaNetworkScreen`) уникальны.
   Защита: `BookNetwork.screen` указывает на существующий компонент; сетевую
   логику не трогаем.
5. **Standalone-режимы** (`competition`/`arcade`) имеют собственные `storyId`
   и `saveProgress=false`.
   Защита: `BookSingleMode.kind` покрывает их, флаг `saveProgress` передаётся
   из конфига, а не хардкодится.

---

## 8. Критерий готовности (Definition of Done)

- `page.tsx` не содержит `if (id === ...)` для книг; один реестр `BOOKS`.
- Ни один общий компонент (`CoreGameScreen`, `page.tsx`, `BookShell`) не
  содержит `core.story.id` и игровых импортов.
- Все пять не-замороженных книг (`duel-fight`, `rybalka`, `zombie-blood`,
  `steel-rat`, `taphophobia`) полностью проходятся в браузере: меню →
  single-режимы (где есть) → сеть (где есть) → «ПРОДОЛЖИТЬ» → «НАЧАТЬ ЗАНОВО»
  → выход.
- `typecheck`, `lint`, тесты, `build`, `core:validate` всех пакетов — зелёные.
- Старые `*BookScreen.tsx` удалены или сведены к тонким обёрткам (решение
  фиксируется в этом документе).

---

## 9. Открытые вопросы (решить до/в начале реализации)

1. Хранить конфиги в `lib/books/*.ts` (код) или в `game.yaml`-манифесте
   (данные пакета)? **Рекомендация:** сначала `lib/books/*.ts` (быстрее,
   без схемы), позже — опционально в манифест, если понадобится
   контент-редактирование оболочек.
2. Нужен ли `BookShell` для `magik-battle` (заморожена)? **Рекомендация:** нет,
   не входит в объём.
3. Оставлять ли тонкие `*BookScreen.tsx`-обёртки на переходный период?
   **Рекомендация:** да, до B-6, затем удалить.
