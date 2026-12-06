# Presentation profiles

## 1. Принцип

Ядро не знает, как выглядит activity. Оно возвращает `CoreViewModel` и
`presentation`-id. UI выбирает renderer через `ActivityPresentation`.

```text
plugin.view(state)
  → CoreViewModel { presentation, title, body }
  → components/platform/activityRegistry.tsx
  → CombatView / GenericActivityView
```

## 2. Текущий реестр

`components/platform/activityRegistry.tsx`:

| presentation | Renderer | Кто использует |
|---|---|---|
| `combat` | `CombatView` | `zombie-combat`, `zombie-attrition` |
| `fishing` | `GenericActivityView` | `rybalka-fishing` |
| `generic` | `GenericActivityView` | резерв; активного производителя нет |

`CoreView` не импортирует конкретные экраны.

## 3. Presentation id

Задаётся в `PluginManifest.presentation`:

```ts
manifest: {
  id: 'rybalka-fishing',
  presentation: 'fishing',
}
```

и/или в `CoreViewModel.presentation`.

Если renderer не найден, activity не рисуется. Это ошибка конфигурации, а не
повод добавлять ветку в `CoreView`.

## 4. `CombatView`

`CombatView` используется:

- обычным боем `zombie-combat`;
- предбоем `zombie-combat` с `prebattleOnly`;
- предбоем `zombie-attrition`;
- боевым тренажёром `CoreBattleScreen`.

Возможности:

- `CombatStage`: игрок, союзники, противник;
- спрайты `passive/attack/death`;
- оружие, патроны, броня/HP;
- лог, кубики, союзные броски;
- `effectFrames` для гранаты/Браунинга;
- предбоевой режим без слота игрока и VS;
- плашки `× count`, `♥ health`, `БР armor`, скрывающиеся при смерти;
- автоскролл лога после раскрытия строк союзника/суммы/брони.

`lib/core/timing.ts` задаёт общие тайминги `CombatView` и `DiceView`.
Предбоевые эффекты используют собственные задержки в `CombatView`.

## 5. `GenericActivityView`

Универсальный layout activity:

- `status`;
- `log`;
- `chance` / `stopChance`;
- `stage` с кадрами или одиночным спрайтом;
- `actions`.

Используется рыбалкой. `generic`-id оставлен как совместимый резерв.

## 6. Story mode

Сюжетный режим — не presentation activity:

- `CoreGameScreen` рисует сцены, выборы, props, изображения, инвентарь;
- `DialogueSceneView` рисует диалоги;
- `CoreView` рисует не-activity узлы ViewModel;
- `CoreBattleScreen` запускает бой как отдельный режим.

Typewriter и появление ассетов относятся к story UI, а не к presentation registry.
Подробнее: [STORY_UI.md](STORY_UI.md).

## 7. Как добавить профиль

1. Задать новый `presentation` id в манифесте плагина.
2. Вернуть `CoreViewModel` с этим id.
3. Добавить renderer в `activityRegistry.tsx`.
4. Не добавлять новый `case` в `CoreView`.
5. Описать используется ли профиль в story mode или только в activity.

## 8. Ограничения

- `generic` не используется активными плагинами;
- renderer-профили не подгружаются лениво;
- у `CoreViewNode` пока есть частные узлы `combat` и `activity`;
- `/dev/studio` и `/dev/sandbox` удалены.
