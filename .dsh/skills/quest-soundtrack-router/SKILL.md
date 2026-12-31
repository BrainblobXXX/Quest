---
name: quest-soundtrack-router
description: Audit game.yaml soundtrack zones — verify tracks exist, zones cover scenes/activities/phases, and default playlist routes are explicit. Use after adding music or when activity phases need different tracks.
---

# Soundtrack router

## Запуск

```bash
python3 .dsh/skills/quest-soundtrack-router/scripts/soundtrack_audit.py \
  --game path/to/game.yaml \
  --story path/to/story.yaml \
  --root path/to/package \
  --out soundtrack-audit
```

Проверяется:
- существование `default`, `defaultTracks`, `zones[].src/tracks`;
- условия зон: `scenes`, `activities`, `phases`;
- активности из story, у которых нет явной зоны;
- отсутствующие файлы.

## Правила

- Сцена/активность должна иметь одну понятную зону; порядок зон важен.
- Для фазовой музыки (например, арена: `battle` / `shop`) использовать `phases`.
- Обновлять `soundtrack.md` и проверять, что трек реально лежит в `assets/sounds/music/`.
