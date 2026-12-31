---
name: quest-mechanics-audit
description: Audit items, counters, flags, checks and effects in a Core story.yaml against declarations, with a scene index and review checklist. Use before finalizing mechanics or when prose may mention untracked items/counters.
---

# Mechanics audit

Скилл собирает механические сущности из `story.yaml` и проверяет ссылки.

## Запуск

```bash
python3 .dsh/skills/quest-mechanics-audit/scripts/mechanics_audit.py \
  --story path/to/story.yaml \
  --out mechanics-audit
```

## Результат

- `mechanics-audit.md` — таблицы предметов, счётчиков, флагов, эффектов и проверок;
- `mechanics-audit.json` — индекс по сценам и все ссылки.

Скрипт ловит ссылки на необъявленные предметы/счётчики, считает использование, но не решает, является ли механика авторской.

## Ручная проверка

- механика упомянута только в прозе и не отражена в `effects`/`conditions`;
- предмет/счётчик выдаётся, но нигде не проверяется;
- проверка/бросок не имеет доказательства в тексте;
- количество предметов или денег не следует из книги.

Сомнительное — в `review.md`, не менять YAML «для полноты».
