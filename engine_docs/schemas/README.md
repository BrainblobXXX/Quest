# JSON Schema

- [game.schema.json](game.schema.json) — `game.yaml`;
- [story.schema.json](story.schema.json) — `story.yaml`.

Схемы описывают структуру пакета и используются как контракт для редактора и
внешних инструментов. Runtime-проверка ссылок по-прежнему выполняется
`parsePackageYaml` / `validateStory`; схемы не заменяют её.

Проверить JSON:

```bash
python3 -m json.tool engine_docs/schemas/game.schema.json >/dev/null
python3 -m json.tool engine_docs/schemas/story.schema.json >/dev/null
```


## Core Kernel

Актуальные схемы описывают `game/1` и `story/1`. Runtime-проверка связей
выполняется в `lib/core/package.ts`; схемы дополняют её, но не заменяют.

Новые поля, добавленные в Core Kernel:

- `game.yaml.revision`;
- `story.yaml.stats`;
- `story.yaml.hiddenCounters`;
- `story.yaml.items[].category` (планируется);
- `story.yaml.assets` — реестр ассетов;
- `story.yaml.encounters` (планируется).
