---
name: quest-structure-graph
description: Audit a Core story graph from story.yaml, extracting next/choice/route/roll/activity/goto transitions, reporting unreachable scenes, missing targets, dead ends and cycles, and writing storyGraph.md.
---

# Story graph

Скилл строит граф переходов из готового `story.yaml` и ищет проблемы структуры.

## Запуск

```bash
python3 .dsh/skills/quest-structure-graph/scripts/story_graph.py \
  --story path/to/story.yaml \
  --out story-graph-report
```

Параметры: `--start` — переопределить стартовую сцену; по умолчанию берётся `story.start`, а если его нет — `entry` из соседнего `game.yaml` (можно указать `--game`).

## Что проверяется

- `next`, `choices[].to`, `nextRoute`, `nextRoutes`, `roll.outcomes`;
- `goto` в `onEnter` и эффектах выборов;
- `winScene` / `loseScene` у activity;
- недостижимые сцены, битые цели, тупики без концовки, сцены без входов/выходов;
- циклы (SCC > 1) и самопереходы.

## Результат

- `storyGraph.md` — отчёт для человека;
- `story-graph.json` — сцены, рёбра, списки проблем.

## Правила

- Скрипт только диагностирует, не правит YAML.
- Потерянные ссылки искать через `quest-lost-link-detective`; не добавлять переходы без доказательства.
- Для пакетов с activity граф может быть неполным там, где сцена зависит от состояния плагина; такие места проверить вручную.
