# Сохранения и миграции

## 1. Формат

```ts
type CoreSave = {
  format: 'core-save/1';
  version: number;          // CORE_SAVE_VERSION = 2
  storyId: string;
  storyRevision?: string;
  state: unknown;
  seed?: number;
  events?: CoreEvent[];
};
```

Ключ в `localStorage`: `quest:core:<storyId>`.

`events` — кольцевой буфер: `createSave` хранит только последние
`MAX_SAVE_EVENTS = 200` событий. При переполнении `localStorage`
(`QuotaExceededError`) `saveCoreSession` повторяет запись с `events: []`.

`storyRevision` берётся из `game.yaml`:

```yaml
revision: "1"
```

## 2. Загрузка

`restoreSession` проверяет:

- формат `core-save/1`;
- `storyId`;
- `storyRevision`, если он есть и в сейве, и в книге;
- наличие текущей сцены.

При несовпадении revision сейв не применяется; UI переходит к безопасному
восстановлению/новой игре.

## 3. Версии состояния

- `CORE_SAVE_VERSION = 2`;
- `CORE_STATE_VERSION = 2`;
- `CoreActivityState.stateVersion` хранит версию формы activity state;
- `PluginManifest.stateVersion` задаёт целевую версию.

`migrateState` приводит старое/частичное состояние к текущей версии. Если
версия состояния выше текущей, выбрасывается `E_STATE_VERSION_FUTURE`.

Дополнительные поля `CoreState`, входящие в сейв (не обязательны для старых
сохранений — восстанавливаются как `undefined`):

- `runOptions` — run-параметры (`duelDifficulty` и др.), пишутся при новой игре
  и восстанавливаются при «ПРОДОЛЖИТЬ»;
- `dialogueCursor` — прогресс диалога сцены (`scene`/`line`/`resolved`), чтобы
  эффекты реплик не применялись повторно после перезагрузки.

## 4. Activity

Activity state сериализуется вместе с `CoreState`.

`CoreActivityState.logStart` сохраняется, чтобы после загрузки корректно
отрезать activity-лог от story-лога.

При восстановлении:

1. плагин ищется по `pluginId` и `pluginVersion`;
2. если версия изменилась или `stateVersion` старее — вызывается `plugin.migrate`;
3. обновляются `pluginVersion` и `stateVersion`.

## 5. Реализованные миграции

- **combat**: `usableWeaponIds`, `selectedWeaponId`, `damageModifier`, `done`,
  `animationState`, `restoreStamina`, зависшие `rolling/enemy` без `pending`
  переводятся в `fight`;
- **rybalka-fishing**: `log`, `animation`, `hasNet`, `netUses`, consumable
  counters, intoxication/time/money/inventoryFish;
- **attrition**: `count`, `phase`, `hasItem`, `grenades`, `log`, `result`;
- **duel-competition**: версия состояния `1`, состояние соревнования
  (`host/guest`, раунд, счёт, лог, `contestState`) сохраняется как activity
  state; отдельной миграции пока нет;
- **arcade-mini-battle**: версия состояния `1`, состояние аркады (фаза, волна,
  деньги, оружие, патроны, аптечки, выносливость, вложенный бой) сохраняется
  как activity state; отдельной миграции пока нет.

Standalone-мини-игры используют отдельные `storyId`, чтобы не пересекаться с
сюжетными сейвами:

- рыболовное соревнование — `rybalka-competition`;
- аркада «Кровь зомби» — `zombie-arcade`.

При входе в такую мини-игру её сейв очищается и создаётся новая core-сессия;
внутри сессии состояние activity сохраняется обычным механизмом. Таймеры и
анимации в сейв не попадают — они восстанавливаются презентацией.

## 6. Ограничения standalone-механик

- `CoreActivityNode.state` (presentation-специфичное состояние) входит в сейв,
  но его формат не валидируется общей схемой;
- таймеры ботов и анимации не сериализуются: после восстановления презентация
  должна заново запустить текущую фазу;
- состояние вложенного боя аркады хранится внутри `arcade-mini-battle`, поэтому
  миграции `zombie-combat` и аркады должны быть согласованы;
- старые сейвы standalone-дуэли не существуют и не переносятся.

## 7. Общие ограничения

- нет общей migration-map по всем старым версиям плагинов;
- если точная старая версия плагина не зарегистрирована, берётся текущая;
- старые сейвы без `logStart` могут сохранить activity-лог;
- `openedProps` и счётчики, добавленные новыми сценами, не пересчитываются
  задним числом.

## 8. Диагностика

- `E_SAVE_FORMAT` — неизвестный формат;
- `E_SAVE_STORY` — сейв от другой книги;
- `E_SAVE_REVISION` — изменилась revision книги;
- `E_SAVE_SCENE` — сцены из сейва больше нет;
- `E_STATE_VERSION_FUTURE` — сейв новее движка.

Для сброса проблемного сейва используется кнопка сброса прогресса или очистка
`quest:core:<storyId>`.
