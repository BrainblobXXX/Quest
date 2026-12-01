# Presentation profiles

## 1. Принцип

Ядро не знает, как выглядит activity. Оно возвращает данные и `presentation`
id. UI выбирает renderer.

```text
plugin.view(state)
  → CoreViewModel { presentation, title, body }
  → UI activityRegistry
  → CombatView / FishingView / GenericActivityView
```

## 2. Текущий реестр

`components/platform/activityRegistry.tsx`:

- `combat` → `CombatView`;
- `fishing` → `GenericActivityView`;
- `generic` → `GenericActivityView`.

`CoreView` не импортирует эти компоненты. Он передаёт узел в
`ActivityPresentation`.

## 3. Presentation id

Задаётся в `PluginManifest.presentation`:

```ts
manifest: {
  id: 'rybalka-fishing',
  presentation: 'fishing',
}
```

и может дублироваться в `CoreViewModel.presentation`.

## 4. Профили

- `classic` — story mode без activity;
- `combat` — двухколоночный бой;
- `fishing` — двухколоночная рыбалка;
- `visual-novel` — диалоговый профиль;
- `map` — карта.

## 5. Ограничение

Сейчас новые профили всё ещё требуют нового `CoreViewNode` типа. Следующий шаг:
семантический `activity` layout и registry по `presentation`, без добавления
`case` в `CoreView`.


## Стандартные тайминги activity

`lib/core/timing.ts` задаёт единые значения для UI-слоя:

- `CORE_TIMING.roll` — бросок кубиков;
- `rollTick` — смена граней;
- `shot` / `enemyHit` — визуальные фазы;
- `resolve` / `enemy` / `victory` — авто-переходы плагина.

`CombatView` использует `useCombatAnimation`, а не собственные таймеры.
`DiceView` использует те же значения. Это позволяет другим мини-играм
(рыбалка, проверки, будущие Fighting Fantasy) применять одинаковый ритм.


## CombatStage

`components/platform/combat/CombatStage.tsx` — общая визуальная арена боя:

- игрок;
- выбранное оружие;
- союзники;
- противник;
- кадры `passive/attack/death`;
- `is-shooting` / `is-hit`.

`CombatView` уже использует `CombatStage`. Следующий этап — подключить
его в legacy `CombatPanel` как presentation-слой, не перенося боевые правила.
