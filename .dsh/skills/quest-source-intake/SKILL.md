---
name: quest-source-intake
description: Normalize a book source (TXT/MD/HTML/PDF), detect encoding, preserve hashes, build a source map and report candidate section markers. Use before parsing a new book or rechecking source completeness.
---

# Source intake

Скилл готовит источник для QuestParser, не изменяя оригинал.

## Запуск

```bash
python3 .dsh/skills/quest-source-intake/scripts/source_intake.py \
  --input path/to/book.txt \
  --out source-intake/book
```

Параметры:

- `--encoding auto|utf-8|cp1251|...` — иначе определяется автоматически;
- `--title` — название для отчёта;
- `--out` — каталог результатов.

Поддерживаются TXT/MD/HTML и PDF (через локальный `pdftotext`). OCR не выполняется.

## Результат

- `source.normalized.txt` — текст с `\n`, без BOM и хвостовых пробелов;
- `source-map.json` — хеши, статистика, кандидаты секций, строка/смещение;
- `source-report.md` — краткий отчёт.

## Дальше

1. Проверить кандидаты секций глазами: автошаблоны могут ловить нумерованные абзацы.
2. Запустить `quest-structure-graph` для готового пакета или `quest-lost-link-detective` для сырого источника.
3. Сохранить `source.normalized.txt` и `source-map.json` рядом с пакетом/в рабочем каталоге.
