# Сохранения и миграции

## 1. Формат

```ts
type CoreSave = {
  format: 'core-save/1';
  version: number;
  storyId: string;
  storyRevision?: string;
  state: unknown;
  seed?: number;
  events?: CoreEvent[];
};
```

`storyRevision` берётся из `game.yaml`:

```yaml
revision: "1"
```

## 2. Загрузка

`restoreSession` проверяет:

- формат;
- `storyId`;
- `storyRevision`, если он есть и в сейве, и в книге;
- наличие текущей сцены.

При несовпадении revision сейв не применяется.

## 3. Activity

Activity state сериализуется вместе с `CoreState`.

`CoreActivityState.logStart` сохраняется, чтобы после загрузки можно было
корректно отрезать лог activity от story-лога.

`CoreActivityState.stateVersion` хранит версию формы activity state.
`PluginManifest.stateVersion` задаёт целевую версию. При загрузке плагин
получает `migrate` при изменении версии плагина или stateVersion.

## 4. Миграции

`lib/core/migrations.ts` отвечает за версию `CoreState`.
Плагины могут реализовать `migrate(state, fromVersion)`.

## 5. Реализованные миграции

- fishing: добавляются `log`, `animation`, `hasNet`;
- combat: добавляются `usableWeaponIds`, `selectedWeaponId`, `damageModifier`, `done`, `animationState`;
- attrition: добавляются `count`, `phase`, `hasItem`, `log`.

## 6. Текущие ограничения

- нет отдельной версии activity state;
- нет автоматической миграции старого `horde` в encounter;
- `roll_counter` теперь получает RNG из `CoreSession`;
- `restoreSession` вызывает `plugin.migrate` при смене `pluginVersion`; если точная старая версия не зарегистрирована, берётся последняя версия плагина.
- старые сейвы без `logStart` могут сохранить activity-лог.

## 6. Следующий шаг

- `storyHash`;
- migration map для конкретных версий плагинов;
- миграция старых activity-логов.
