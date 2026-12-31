# QuestParser skill pack

Набор скиллов для разбора книг-игр и сборки пакетов QuestParser.

## Основные этапы

| Скилл | Назначение |
|---|---|
| `questparser-pipeline` | маршрутизация всего пайплайна |
| `quest-source-intake` | нормализация источника, карта и отчёт |
| `quest-structure-graph` | граф переходов и аудит структуры |
| `quest-lost-link-detective` | поиск потерянных ссылок |
| `quest-mechanics-audit` | предметы, счётчики, флаги, проверки |
| `quest-book-type-classifier` | тип книги и профиль механик |
| `quest-core-package-builder` | сборка `game.yaml`/`story.yaml` |
| `quest-dialogue-view-adapter` | dialogue View: cast, эмоции, фоны |
| `quest-integrity-audit` | сверка текста с источником |
| `quest-release-preflight` | релизные проверки |
| `quest-visual-qa` | скриншоты и UI-аудит |
| `quest-asset-brief` | ссылки на ассеты и брифы |
| `asset-island-cleanup` | чистка оторванных кусков спрайтов |
| `quest-soundtrack-router` | аудит музыкальных зон и фаз |
| `quest-regression-tests` | тесты-защита от регрессий |
| `quest-asset-webp` | проверка/конвертация WebP |

Канонический набор лежит в `QuestParser/.dsh/skills`; копия для engine-репозитория — в `MVP/.dsh/skills`.
