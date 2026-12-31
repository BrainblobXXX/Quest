---
name: quest-asset-brief
description: Collect asset references from a Core package, find missing files and unused assets, and support updating assets-report.md and illustration briefs. Use before release or when planning illustrations/music.
---

# Asset brief / audit

## Аудит ссылок

```bash
python3 .dsh/skills/quest-asset-brief/scripts/asset_audit.py \
  --story path/to/story.yaml \
  --game path/to/game.yaml \
  --root path/to/package \
  --out asset-audit
```

Скрипт собирает ссылки из `image`, `icon`, `background`, `portrait`, `asset`, `cover`, `src`, `opened`, сравнивает с файлами в `assets/` и показывает:
- отсутствующие файлы;
- файлы без ссылок;
- количество ссылок и уникальных путей.

## Брифинг

1. Пройти по сценам и выделить локации, персонажей, предметы, врагов.
2. Разделить: `existing`, `reused`, `planned`, `missing`.
3. Обновить `assets-report.md` и `illustrations*.md` по `docs/assets.md`.
4. Не выдавать prompt/план за готовый ассет.
5. Для нарезки, чистки фона и вотермарки использовать существующие asset-скиллы.

Результат аудита: `asset-audit.md` и `asset-audit.json`.
