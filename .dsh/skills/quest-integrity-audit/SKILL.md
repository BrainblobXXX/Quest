---
name: quest-integrity-audit
description: Compare prose in story.yaml with numbered source sections and report missing or extra words per scene. Use as a text-fidelity check after package assembly.
---

# Integrity audit

Скилл делает эвристическую сверку текста сцен с исходником.

## Запуск

```bash
python3 .dsh/skills/quest-integrity-audit/scripts/integrity_audit.py \
  --story path/to/story.yaml \
  --source path/to/book.txt \
  --out integrity-audit
```

Поддерживаются источники с отдельными строками-номерами секций (`12`), как в SteelRat.

## Результат

- `integrity-audit.md` — сцены с наибольшими расхождениями, секции без сцены, сцены без номера;
- `integrity-audit.json` — счётчики слов и примеры расхождений.

## Ограничения

Это не точный diff: адресные ссылки, склейки, пересказы и диалоговая разметка дают ложные срабатывания. Проверять каждую строку человеком; скилл нужен, чтобы не потерять ранние сигналы.

Не «улучшать» текст по результатам — только фиксировать расхождения и решения в `review.md`.
