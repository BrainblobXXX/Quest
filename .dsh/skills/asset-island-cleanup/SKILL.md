---
name: asset-island-cleanup
description: Inspect disconnected alpha islands in a sprite frame, report their bbox/area, and explicitly remove only chosen stray fragments or crop boxes. Use for detached tentacles, specks and leftover fragments in animation frames.
---

# Alpha island cleanup

Скилл ищет оторванные куски спрайта и позволяет точечно их убрать, не задевая намеренные капли и частицы.

## Осмотр

```bash
python3 .dsh/skills/asset-island-cleanup/scripts/clean_islands.py \
  --input frame.webp \
  --min-area 48
```

Скрипт считает связные компоненты альфы: самый большой — основной спрайт, остальные выводятся с `bbox` и площадью. Ничего не записывается.

## Удаление

```bash
python3 .dsh/skills/asset-island-cleanup/scripts/clean_islands.py \
  --input frame.webp \
  --out frame-clean.webp \
  --remove-index 1 \
  --apply
```

или по области:

```bash
--remove-bbox 40,190,100,250
```

`--remove-index` нумерует **острова** (1 = первый после основного), сортировка по площади.

## Правила

- Сначала посмотреть отчёт и увеличенный crop; капли/частицы могут быть частью анимации.
- Не удалять основной компонент.
- Сохранять исходник; результат писать в отдельный файл.
- После чистки перепроверить кадр и, если он кэшируется, сменить имя файла или версию ассетов.
