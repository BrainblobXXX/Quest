---
name: questparser-pipeline
description: Orchestrate the QuestParser book-to-Core pipeline. Use when converting a gamebook/source text into a game/1 + story/1 package, auditing a package, or coordinating the parser skills (source intake, graph, mechanics, integrity, dialogue, assets, soundtrack, release preflight).
---

# QuestParser pipeline

Этот скилл — маршрутизатор этапов. Он не заменяет предметные скиллы, а решает,
какой из них запускать и какие отчёты считать обязательными.

## Когда использовать

- новая книга-игра → `game/1` + `story/1`;
- переразбор существующего пакета после правок источника;
- аудит книги перед `review.md` или релизом;
- нужно понять, какой из парсерных скиллов применить.

## Пайплайн

1. **`quest-book-type-classifier`** — определить `storybook` / `fighting-fantasy` / `rpg` / `hybrid`; при сомнении остановиться и спросить человека.
2. **`quest-source-intake`** — нормализовать источник, зафиксировать хеши, кодировку, карту строк/секций.
3. **`quest-structure-graph`** — проверить граф пакета; для сырого источника использовать `quest-lost-link-detective`.
4. **`quest-mechanics-audit`** — сверить предметы, счётчики, флаги, проверки и эффекты с текстом.
5. **`quest-core-package-builder`** — собрать/обновить `game.yaml`, `story.yaml` и `review.md` по докам QuestParser.
6. **`quest-dialogue-view-adapter`** — если есть `view: dialogue`, проверить cast/эмоции/фоны.
7. **`quest-integrity-audit`** — сравнить текст сцен с источником и выписать расхождения.
8. **`quest-asset-brief`** — проверить ссылки на ассеты и обновить `assets-report.md`/`illustrations*.md`.
9. **`asset-island-cleanup`** / существующие asset-скиллы — если у спрайтов есть мусор, оторванные куски, фон или вотермарка.
10. **`quest-soundtrack-router`** — если настраиваются музыкальные зоны/фазы.
11. **`quest-regression-tests`** — закрепить достижимость, концовки, ассеты и музыку тестами.
12. **`quest-release-preflight`** — финальные проверки; выпуск только после зелёного отчёта.

## Жёсткие правила

- Исходный текст книги не редактируется: только разметка по `docs/conversion.md` и разрешённые исключения с кодом в `review.md`.
- Не добавлять сцены, ветки и механику, которых нет в книге; сомнительное — в `review.md`, не в YAML.
- Каждое решение о механике/ссылке должно иметь доказательство из источника.
- Не запускать `git reset`/массовое переименование файлов без явной просьбы.
- Перед релизом: `core-validate`, тесты, `typecheck`, `lint`, проверка ассетов и сборки.

## Что читать

Минимум: `AGENTS.md`, `docs/conversion.md`, `docs/core-kernel.md`, `docs/activity.md`, `docs/views.md`, `docs/assets.md`, `docs/validation.md`.
Не тащить все docs в контекст — открывать раздел под текущий этап.
