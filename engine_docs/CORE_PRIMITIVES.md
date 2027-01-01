# Общие примитивы Core

## Roll-under и opposed check

`check` поддерживает `mode: rollOver` (по умолчанию), `mode: rollUnder` и
`mode: opposed`.

- `rollUnder`: `d100 <= target`; `stat` — счётчик навыка, `difficulty` —
  `regular` / `hard` (`floor(stat/2)`) / `extreme` (`floor(stat/5)`); числовая
  `difficulty` без `stat` задаёт абсолютную цель; `bonusDice`/`penaltyDice`
  выбирают лучшую/худшую десятку d100.
- `opposed`: `stat` и `opponentStat` — счётчики сторон, обе стороны бросают
  `formula` (по умолчанию `2d6`), сравниваются `бросок + stat`; ничья по
  умолчанию — провал, `tie: success` меняет правило.

## Коды-смещения и запоминание сцены

Книга может объявить `codes` в `game.yaml` или `story.yaml`:

```yaml
codes:
  new_reno:
    title: Нью-Рено
    offset: -142
  shop_games:
    title: Подпольные игры
    base: "197"
    offset: 360
```

`offset` — целое не ноль; `base` — сцена, от которой считается смещение;
без `base` база — текущая сцена. Сцена может иметь `code: N`; если его нет,
используется numeric `id`.

- эффект `learn_code` с `id` добавляет код в `state.knownCodes`;
- команда `code.use` / панель «КОДЫ» применяет код:
  `(base ?? current) + offset`;
- если текущая сцена не numeric или цели нет, переход не происходит;
- коды сохраняются в сейве и многоразовы.

Для нестандартных динамических переходов также поддержаны target-строки:
`"+490"` / `"-44"` (от numeric кода текущей сцены), `"@slot"` (из
`state.memory`), эффект `remember_scene` с `id` и `state.memory`. Это
эквивалент для случаев, когда книга не использует `codes`.

## Глобальные переходы по счётчику

```yaml
globalTransitions:
  - id: righteous_zero
    if:
      counter: { id: righteous, op: "<=", value: 0 }
    to: "400"
    once: true
```

Проверяются после команд, эффектов и переходов; `once` требует `id`.
Условие — обычный `CoreCondition`; `to` поддерживает те же динамические
target-строки. Переходы применяются к активной сцене; во время активной
activity не срабатывают.

## Стартовые броски и roll сцены

`stats[].roll` и `CoreInitialRoll` уважают `formula` (включая `1d100`, бонус
формулы и стороны кубика). У сцены `roll` есть необязательный `stat`:
счётчик прибавляется до выбора диапазона `outcomes`; `SceneRoll` показывает
итог с модификатором. `roll_counter` поддерживает `mode: subtract`.

## Лист персонажа

Значения листа (характеристики и навыки) хранятся как обычные счётчики
`stats`/`initial.counters`; d100-проверки используют их через `check`.
Импорт внешнего листа CoC и его редактируемый UI — продуктовое решение и в
ядро не входят.
