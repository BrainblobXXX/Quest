# QUEST-166 — инструкции для ИИ-агента

## Общее

Проект — движок текстовых квестов Quest-166 и игровые пакеты в `games/`.
Пакет книги состоит из `game.yaml` + `story.yaml` и ассетов внутри
`games/<id>/assets/`. Формат и проверки — в [engine_docs/README.md](engine_docs/README.md),
правила ассетов — в [engine_docs/ASSETS.md](engine_docs/ASSETS.md).

Перед изменениями движка или игр:

1. Прочитай применимые документы из `engine_docs/` и `AGENTS.md` конкретной
   подзадачи, если он есть.
2. Для изменений пакета запусти `npx tsx scripts/core-validate.ts <game-id>`.
3. Для проверки движка запусти `npm run typecheck`, `npm run lint` и
   `npx tsx --test test/*.test.ts`.

## Скиллы агента

Проектные скиллы лежат в `.dsh/skills/<name>/SKILL.md`. Они автоматически
доступны агенту как инструменты предметной области; перед использованием
нужного скилла загрузи его через `skill`.

Каталог и назначение скиллов движка описаны в
[engine_docs/SKILLS.md](engine_docs/SKILLS.md).

### `sprite-sheet-extractor`

Используй, когда нужно нарезать **спрайт-лист с прозрачным фоном** на отдельные
PNG-спрайты: кадры анимаций персонажа, врагов, предметы, UI или другие
ассеты. Это часть инструментария движка, а не одноразовый скрипт.

Быстрый запуск из корня проекта:

```bash
node .dsh/skills/sprite-sheet-extractor/scripts/extract-sprites.mjs \
  --input path/to/sheet.png \
  --out extracted/
```

Опции:

- `--alpha 10` — порог альфы в процентах;
- `--min 30` — минимальный размер спрайта в пикселях;
- `--mode shape` — обрезка по форме (по умолчанию);
- `--mode bounding-box` — прямоугольные спрайты.

Скрипт запускает встроенный браузерный Sprite Extractor через Playwright и
сохраняет `sprite_1.png`, `sprite_2.png`, ... в `--out`. Перед использованием
прочитай полный [SKILL.md](.dsh/skills/sprite-sheet-extractor/SKILL.md).

Важно:

- инструмент рассчитан на прозрачный фон; для непрозрачного листа сначала
  убери фон;
- спрайты должны быть разделены хотя бы одним прозрачным пикселем;
- после нарезки проверь количество и размеры, затем при необходимости
  сконвертируй PNG в WebP для пакета игры;
- исходный лист не удаляй без явной просьбы;
- не подключай внешние CDN-зависимости: в скилле уже есть локальный JSZip и
  офлайн-обёртка.


### `asset-background-removal`

Используй для удаления однотонного/плоского фона и получения прозрачного PNG.
Скрипт работает через Pillow/NumPy (color-key) и опционально через локальный
`rembg`; внешние API не используются. После удаления фона лист можно резать
`sprite-sheet-extractor`.

```bash
python3 .dsh/skills/asset-background-removal/scripts/remove-background.py \
  --input path/to/art.png --out path/to/art-transparent.png
```

Для бумажной виньетки локаций (когда цвет бумаги близок к камню/небу) есть
отдельный режим по эталонной альфа-маске:

```bash
python3 .dsh/skills/asset-background-removal/scripts/remove-paper-vignette.py \
  --input path/to/art.png --out path/to/o-art.png \
  --reference .dsh/skills/asset-background-removal/assets/paper-frame-alpha.png \
  --scale 0.90
```

### `asset-watermark-cleanup`

Используй для удаления вотермарки из указанной области, если у тебя есть права
на изменение изображения. Поддерживаются `crop` и локальный `inpaint` (LaMa,
fallback OpenCV); оригинал не перезаписывается без `--allow-overwrite`.

```bash
# одиночное изображение с Qwen-вотермаркой
python3 .dsh/skills/asset-watermark-cleanup/scripts/remove-watermark.py \
  --input path/to/q-art.png --out path/to/art.png --preset qwen

# пакетная обработка группы q*.png (модель загружается один раз)
python3 .dsh/skills/asset-watermark-cleanup/scripts/remove-watermark.py \
  --input-dir path/to/locations --out-dir path/to/locations \
  --preset qwen --strip-q --skip-existing
```

Полные инструкции — в [SKILL.md](.dsh/skills/asset-watermark-cleanup/SKILL.md) и
[SKILL.md](.dsh/skills/asset-background-removal/SKILL.md).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
