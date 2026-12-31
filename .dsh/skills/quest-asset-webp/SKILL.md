---
name: quest-asset-webp
description: Convert and validate QuestParser/Quest asset images as WebP while preserving alpha, dimensions and naming. Use when adding PNG art or before packaging.
---

# Asset WebP

## Когда использовать

- новые PNG/JPEG-ассеты нужно перевести в WebP;
- проверить, что у спрайтов сохранилась альфа;
- перед упаковкой/релизом проверить размеры и вес.

## Порядок

1. Сохранить оригинал.
2. Конвертировать в WebP с сохранением альфы (`quality 85–92`, для спрайтов — без потери резкости).
3. Проверить размеры, режим `RGBA`, прозрачность углов и отсутствие обрезанных краёв.
4. Обновить пути в `game.yaml` / `story.yaml` / `assets-report.md`.
5. Не переименовывать старые файлы без необходимости; для кэша использовать версию ассетов или новое имя.

В engine-репозитории для массовой конвертации есть `scripts/convert-assets-webp.py`; скилл описывает проверки вокруг него, а не дублирует конвертер.
