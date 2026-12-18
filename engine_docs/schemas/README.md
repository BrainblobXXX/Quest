# JSON Schema

- [game.schema.json](game.schema.json) — `game.yaml`;
- [story.schema.json](story.schema.json) — `story.yaml`;
- [plugins/](plugins/) — схемы конфигов встроенных activity.

Схемы описывают структуру пакета и используются как контракт для редактора и
внешних инструментов. Runtime-проверка ссылок выполняется
`parsePackageYaml` / `validateStory`; схемы её не заменяют.

Проверить JSON:

```bash
python3 -m json.tool engine_docs/schemas/game.schema.json >/dev/null
python3 -m json.tool engine_docs/schemas/story.schema.json >/dev/null
```

## Текущие поля `game.yaml`

- `format`, `id`, `title`, `entry`;
- `author`, `revision`, `presentation`;
- `genre`, `type`, `status`;
- `cover`;
- `initial`;
- `plugins`.

## Текущие поля `story.yaml`

- `format`, `id`, `title`, `start`;
- `hiddenCounters`, `assets`, `stats`, `items`, `encounters`, `map`, `plugins`;
- `initial`;
- `scenes`: `text`, `image`, `music`, `musicTracks`, `prop`/`props`,
  `dialogue`, `choices`, `next`, `nextRoute`, `roll`, `ending`, `onEnter`,
  `activity`, `deathEffect`.

`props`:

```yaml
props:
  - id: door-white
    image: assets/furniture/doors/white-door-closed.png
    opened: assets/furniture/doors/white-door-open.png
    alt: Белая дверь
    label: Дверь
```

## Plugin schemas

- `check.schema.json`;
- `duel.schema.json`;
- `duel-competition.schema.json`;
- `arcade-mini-battle.schema.json`;
- `fishing.schema.json`;
- `rybalka-fishing.schema.json`;
- `zombie-combat.schema.json` (включая `prebattleOnly`);
- `zombie-attrition.schema.json`.

Отдельной схемы `zombie-prebattle` больше нет.
