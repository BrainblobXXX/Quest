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
| `taphophobia` | `GenericActivityView` | `taphophobia` (все мини-игры «Тафофобии») |
| `generic` | `GenericActivityView` | резерв; активного производителя нет |
| `rybalka-competition` | `RybalkaCompetitionView` | `duel-competition` (contest `rybalka`) |
| `zombie-arcade` | `ArcadeMiniBattleView` | `arcade-mini-battle` |
| `steel-rat-arena` | `SteelRatArenaView` | `steel-rat-arena` |
| `tir` | `TirView` | `tir` |
| `tactical` | `TacticalView` | `tactical` |

Дополнительно `CoreView` имеет частные узлы `duel-arena` и `duel-team` с
renderer'ами `DuelArenaView` / `DuelTeamView`; это не activity-presentation, а
отдельные типы ViewModel-узлов.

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

Renderer получает:

```ts
{
  node: CoreViewNode;
  onAction: (action: string, payload?: unknown) => void;
  assetBase: string;
  onExit?: () => void;
}
```

`activity`-узел может содержать `state?: unknown` — непрозрачные данные для
конкретного renderer'а. Именно так передают своё состояние
`RybalkaCompetitionView` и `ArcadeMiniBattleView`.

## 4. `CombatView`

`CombatView` используется:

- обычным боем `zombie-combat`;
- предбоем `zombie-combat` с `prebattleOnly`;
- предбоем `zombie-attrition`;
- вложенным боем в `ArcadeMiniBattleView` (аркада передаёт `battleView` из
  `zombie-combat`).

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

## 6. Story mode и standalone-мини-игры

Сюжетный режим — не presentation activity:

- `CoreGameScreen` рисует сцены, выборы, props, изображения, инвентарь;
- `DialogueSceneView` рисует диалоги;
- `CoreView` рисует не-activity узлы ViewModel.

Standalone-мини-игры используют тот же `CoreGameScreen`/`CoreView`:

- рыболовное соревнование — story id `rybalka-competition`, activity
  `duel-competition`, presentation `rybalka-competition`;
- аркада «Кровь зомби» — story id `zombie-arcade`, activity
  `arcade-mini-battle`, presentation `zombie-arcade`;
- story-обвязка (`core-lamp-title`, поля книги) скрывается CSS-классом
  `is-competition`; состояние и переходы фаз принадлежат core;
- клавиатура и анимации остаются в React-презентации.

Отдельного `CoreBattleScreen` больше нет: standalone-бой и аркада
организованы через core-механику и presentation registry.

Оболочка книги (`BookShell`) — не presentation-профиль, а слой меню над
`CoreGameScreen`: рендерит меню, опции, выбор персонажа и сеть по `BookConfig`.
Подробнее: [BOOKSHELL_PLAN.md](BOOKSHELL_PLAN.md).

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


## 9. Темы книг

Книга может иметь собственное оформление: `theme` в `game.yaml`, файл
`theme.css` рядом с манифестом и `data-book-theme` на экране игры.
Подробнее: [THEMES.md](THEMES.md).
