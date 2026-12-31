---
name: quest-dialogue-view-adapter
description: Audit and adapt prose into Core dialogue Views — cast, actors, emotions, backgrounds and portrait files. Use when a package has view dialogue or when converting long prose to a dialogue presentation.
---

# Dialogue view adapter

Скилл помогает размечать диалоги и проверять их целостность.

## Запуск аудита

```bash
python3 .dsh/skills/quest-dialogue-view-adapter/scripts/dialogue_audit.py \
  --story path/to/story.yaml \
  --root path/to/package \
  --out dialogue-audit
```

## Что проверяется

- `view: dialogue` и наличие `dialogue.lines`;
- каждый `actor` объявлен в `cast`;
- эмоция есть в портретах cast (или портрет скрыт);
- фоны, портреты и изображения объектов существуют;
- счётчики реплик и выборов по сценам.

## Правила разметки

- полный `text` сцены сохраняется; диалог — представление, а не замена текста;
- говорящий/эмоция выбираются по смыслу, сомнительное — в `review.md`;
- не придумывать персонажей и реплики;
- если у персонажа нет портрета — использовать заглушку/`planned`, не выдумывать файл.

Результат: `dialogue-audit.md` и `dialogue-audit.json`.
