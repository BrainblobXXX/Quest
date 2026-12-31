# Скиллы движка

Скиллы — переиспользуемые инструкции и инструменты для типовых задач над
движком и игровыми пакетами. Проектные скиллы лежат в
`.dsh/skills/<name>/SKILL.md` и автоматически попадают в каталог агента.

## Каталог

| Скилл | Когда использовать | Где лежит |
|---|---|---|
| `sprite-sheet-extractor` | Нарезка спрайт-листов с прозрачным фоном на отдельные PNG-спрайты | [`.dsh/skills/sprite-sheet-extractor/SKILL.md`](../.dsh/skills/sprite-sheet-extractor/SKILL.md) |
| `asset-background-removal` | Удаление однотонного/плоского фона, получение PNG с альфой | [`.dsh/skills/asset-background-removal/SKILL.md`](../.dsh/skills/asset-background-removal/SKILL.md) |
| `asset-watermark-cleanup` | Удаление вотермарки в разрешённом случае: crop или локальный inpaint | [`.dsh/skills/asset-watermark-cleanup/SKILL.md`](../.dsh/skills/asset-watermark-cleanup/SKILL.md) |

## `sprite-sheet-extractor`

Назначение — быстро и воспроизводимо разрезать лист ассетов с прозрачным фоном
на отдельные спрайты. Используется для кадров анимаций, врагов, предметов, UI и
других ассетов, которые потом кладутся в `games/<id>/assets/`.

Инструмент — встроенный браузерный **Sprite Extractor**, запускаемый без
ручного браузера через Playwright.

### Запуск

Из корня проекта:

```bash
node .dsh/skills/sprite-sheet-extractor/scripts/extract-sprites.mjs \
  --input path/to/sheet.png \
  --out extracted/
```

Параметры:

| Параметр | По умолчанию | Назначение |
|---|---:|---|
| `--input` | — | Исходный спрайт-лист с прозрачным фоном |
| `--out` | `./sprites` | Каталог для PNG-спрайтов |
| `--alpha` | `10` | Порог альфы, проценты |
| `--min` | `30` | Минимальный размер спрайта в пикселях |
| `--mode` | `shape` | `shape` — по форме; `bounding-box` — прямоугольные спрайты |

Скрипт печатает JSON-отчёт и сохраняет `sprite_1.png`, `sprite_2.png`, ... .
Если спрайты не найдены, скрипт завершается с ошибкой.

### Порядок работы

1. Подготовь лист с прозрачным фоном; спрайты должны быть разделены хотя бы
   одним прозрачным пикселем.
2. Запусти извлечение с нужными `--alpha`, `--min`, `--mode`.
3. Проверь количество и размеры спрайтов, нет ли склеенных или обрезанных
   фрагментов.
4. Переименуй файлы под соглашение пакета.
5. Если пакету нужен WebP, сконвертируй итоговые PNG после нарезки.
6. Исходный лист сохраняй, пока пользователь не попросит удалить.

### Ограничения

- Инструмент предназначен для листов с прозрачным фоном. Для непрозрачных
  изображений есть color-key режим, но он менее надёжен.
- Это сегментация по связным компонентам, а не нарезка по сетке. Листы с
  соприкасающимися спрайтами или жёсткой сеткой без зазоров нужно делить
  отдельно.
- Внешние CDN-запросы в обёртке отключены; локальный JSZip и минимальный CSS
  входят в скилл, поэтому нарезка работает офлайн.

### Файлы

- [SKILL.md](../.dsh/skills/sprite-sheet-extractor/SKILL.md) — полная инструкция агенту.
- [extract-sprites.mjs](../.dsh/skills/sprite-sheet-extractor/scripts/extract-sprites.mjs) — Playwright-обёртка.
- [sprite-extractor.html](../.dsh/skills/sprite-sheet-extractor/assets/sprite-extractor.html) — встроенный браузерный инструмент.
- [jszip.min.js](../.dsh/skills/sprite-sheet-extractor/assets/jszip.min.js) — локальная зависимость.


## `asset-background-removal`

Удаляет плоский фон цветовым ключом по пикселям, связанным с краем изображения.
Сохраняет прозрачность, если она уже есть. Для сложных фонов поддерживается
опциональный локальный `rembg` (без внешнего API).

```bash
python3 .dsh/skills/asset-background-removal/scripts/remove-background.py \
  --input art.png --out art-transparent.png
```

Параметры: `--mode auto|color-key|rembg`, `--color '#rrggbb'`,
`--tolerance 24`. Исходник не перезаписывается.

Для бумажной виньетки локаций используется `scripts/remove-paper-vignette.py`
с эталонной альфа-маской `assets/paper-frame-alpha.png`; параметр `--scale`
управляет глубиной обрезки рамки. Это не цветовой ключ: бежевый камень и
бумага могут быть почти одного цвета, поэтому форма рамки берётся из эталона.

## `asset-watermark-cleanup`

Удаляет вотермарку из области `--rect X,Y,W,H`, по маске `--mask` или по
встроенному пресету `--preset qwen`. Qwen-пресет автоматически берёт
нижний-правый прямоугольник (≈87.5% ширины, 91% высоты, 12% × 7.5%) и подходит
для листов 1024/2720/2752 px. Режим `crop` обрезает изображение, режим
`inpaint` использует локальную модель LaMa (предпочтительно) или OpenCV.
Оригинал не перезаписывается без `--allow-overwrite`.

```bash
python3 .dsh/skills/asset-watermark-cleanup/scripts/remove-watermark.py \
  --input q-art.png --out art.png --preset qwen
```

Для группы `q*.png` используй пакетный режим: модель загружается один раз,
`--strip-q` убирает префикс из имён результата, `--skip-existing` пропускает
уже очищенные файлы.

```bash
python3 .dsh/skills/asset-watermark-cleanup/scripts/remove-watermark.py \
  --input-dir locations --out-dir locations \
  --preset qwen --strip-q --skip-existing
```

Локальные зависимости можно держать в `.venv-lama/site-packages`,
`.venv-opencv/site-packages`, модель LaMa — в `.torch-cache`; эти каталоги
игнорируются git. Удаляй вотермарки только при наличии прав/лицензии.

Полные инструкции — в [asset-watermark-cleanup/SKILL.md](../.dsh/skills/asset-watermark-cleanup/SKILL.md)
и [asset-background-removal/SKILL.md](../.dsh/skills/asset-background-removal/SKILL.md).

## Набор QuestParser-скиллов

В `.dsh/skills/` также лежит перенесённый из QuestParser набор скиллов для разбора книг и приёмки пакетов. Канонический источник — `QuestParser/QuestParser/.dsh/skills`; после изменений синхронизируйте набор в оба репозитория.

| Скилл | Когда использовать |
|---|---|
| `questparser-pipeline` | маршрутизация этапов разбора книги |
| `quest-book-type-classifier` | определение типа книги и профиля механик |
| `quest-source-intake` | нормализация источника, хеши и карта строк |
| `quest-structure-graph` | граф переходов, сироты, тупики, циклы |
| `quest-lost-link-detective` | гипотезы потерянных ссылок с доказательствами |
| `quest-mechanics-audit` | аудит предметов, счётчиков, флагов и проверок |
| `quest-core-package-builder` | сборка/обновление `game.yaml` и `story.yaml` |
| `quest-dialogue-view-adapter` | разметка и проверка `view: dialogue` |
| `quest-integrity-audit` | сверка текста сцен с источником |
| `quest-asset-brief` | проверка ссылок на ассеты и брифы |
| `asset-island-cleanup` | чистка оторванных кусков спрайтов |
| `quest-asset-webp` | проверка/конвертация WebP |
| `quest-soundtrack-router` | аудит музыкальных зон и фаз |
| `quest-regression-tests` | тесты-защита от регрессий |
| `quest-release-preflight` | `typecheck`/`lint`/валидатор/тесты/сборка |
| `quest-visual-qa` | desktop/mobile скриншоты и UI-аудит |

Быстрый пример:

```bash
python3 .dsh/skills/quest-structure-graph/scripts/story_graph.py \
  --story games/steel-rat/story.yaml \
  --out story-graph-report
```

Полные инструкции и команды — в `SKILL.md` каждого скилла; карта — в [QuestParser docs/skills.md](../../QuestParser/QuestParser/docs/skills.md).
