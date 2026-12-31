# JSON Schema

- [game.schema.json](game.schema.json) — `game.yaml`;
- [story.schema.json](story.schema.json) — `story.yaml`;
- [plugins/](plugins/) — схемы конфигов общих (generic) activity; схемы книжных плагинов лежат рядом с ними в `lib/books/<id>/plugins`.

Схемы описывают структуру пакета и используются как контракт для редактора и
внешних инструментов. Семантические проверки (например, обязательные
`characters`/`abilities` в эффективном конфиге `brawl`) выполняет плагин. Runtime-проверка ссылок выполняется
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
- `scenes`: `text`, `image`, `prop`/`props`,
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
- `check.schema.json`;
- `duel.schema.json`;
- `duel-arena.schema.json`;
- `duel-team.schema.json`;
- `fishing.schema.json`;
- `tactical.schema.json`;
- `tir.schema.json`;
- `brawl.schema.json`.

Книжные схемы лежат в `lib/books/<id>/plugins` и регистрируются плагинами через
`configSchema`: `steel-rat-arena`, `duel-competition`, `rybalka-fishing`,
`zombie-combat`, `zombie-attrition`, `arcade-mini-battle`, `taphophobia`.

Отдельной схемы `zombie-prebattle` больше нет.
