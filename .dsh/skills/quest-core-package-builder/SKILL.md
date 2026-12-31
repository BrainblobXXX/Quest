---
name: quest-core-package-builder
description: Build or update a Core game/1 + story/1 package from a normalized source and audit reports, preserving author text and recording uncertain decisions in review.md. Use for the assembly step of QuestParser.
---

# Core package builder

Скилл отвечает за сборку пакета, а не за переписывание книги.

## Вход

- `source.normalized.txt` + `source-map.json`;
- структура книги (главы/секции/ссылки);
- отчёт `quest-mechanics-audit`;
- подтверждённый тип книги;
- результаты `quest-lost-link-detective` (если есть).

## Что делать

1. Прочитать `docs/conversion.md` и `docs/core-kernel.md`; не тащить legacy-форматы без причины.
2. Сгенерировать `story.yaml`:
   - сцены с исходным текстом;
   - `next` / `choices` / `roll` / `nextRoute`;
   - `onEnter`-эффекты и условия только по доказательствам;
   - dialogue-сцены — через `quest-dialogue-view-adapter`.
3. Сгенерировать `game.yaml`: метаданные, entry, initial, items, stats, plugins.
4. Все сомнительные места — в `review.md` с кодом из `docs/review.md`; не замалчивать.
5. Запустить `core-validate` и `quest-structure-graph`; при ошибках — исправлять до отчёта.
6. Не менять `quest2.yaml`/legacy-файлы без отдельной задачи.

## Проверки

- текст сцены не содержит слов, которых нет в источнике, кроме разрешённых адресных правок;
- нет выдуманных сцен, предметов, счётчиков и проверок;
- все id стабильны и читаемы;
- пакет проходит `core-validate`.
