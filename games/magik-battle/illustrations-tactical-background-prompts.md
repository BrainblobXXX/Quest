# Magik Battle — промпты для фона тактической арены

## Что нужно нарисовать

Для тактического экрана лучше сделать **два слоя**:

1. **Пол** — большая ортографическая плоскость под гексагональную сетку.
2. **Стена** — задник у верхнего края: склеп, дверь, колонны, ниши.

Третий, необязательный слой — атмосферный туман/пыль.

Не просите модель рисовать гексы: сетка уже рисуется движком. Фон должен быть
тёмным и спокойным в центре, чтобы янтарные гексы и зелёная подсветка хода
читались поверх него.

## Единый стиль

Добавлять в конец каждого промпта:

```text
Style: dark fantasy graphic-novel background, muted watercolor and gouache,
fine cross-hatching, aged stone texture, cinematic chiaroscuro, desaturated
amber and olive palette, deep umber shadows, subtle dust, high detail, no text,
no letters, no UI, no hex grid, no characters, no people, no watermark, no border.
```

## Общий Negative

```text
text, letters, captions, numbers, UI, interface, hex grid, hexagons, grid lines,
people, human figures, characters, monsters, faces, hands, silhouettes, crowd,
bright central light, neon, saturated colors, high contrast center, modern,
sci-fi, glossy 3D, plastic, cartoon, anime, strong perspective, fisheye, tilted
camera, blurry, low resolution, watermark, signature, logo, frame, border,
duplicate architecture, impossible geometry.
```

## 1. Главный фон — «Древняя гробница»

**Назначение:** цельная подложка 16:9 для десктопа.  
**Файл:** `assets/backgrounds/tactical-tomb-scene.webp`  
**Размер:** 2048×1152 или 3840×2160.

```text
Wide interior of an ancient burial chamber beneath a ruined citadel, designed as a
tactical battlefield backdrop. Orthographic three-quarter top-down view, almost flat
floor plane, no strong central perspective. The lower 70 percent is a vast floor of
huge worn flagstones: cracked granite and dark sandstone, dust, sand, small rubble,
faint root tendrils, shallow carved channels, scattered fragments of broken reliefs.
The upper 30 percent is a massive tomb wall with a sealed stone-and-bronze door,
eroded funeral reliefs, broken columns, empty niches, cobwebs and two dead stone
braziers. Cold desaturated olive shadows; restrained amber torchlight only at the
far left and right edges. The central floor area is kept dark, empty and low-contrast
for UI and unit overlay. No characters, no hex grid, no text, no UI, no bright
central glow, atmospheric dusty air, painterly dark fantasy, wide 16:9 composition.
```

**Короткий вариант для Leonardo/Midjourney:**

```text
ancient tomb battlefield backdrop, orthographic top-down floor, huge cracked flagstones, sealed stone door and broken columns at upper edge, empty dark center, amber edge torchlight, desaturated olive shadows, dark fantasy painting, no characters, no hex grid, 16:9
```

## 2. Пол — бесшовная текстура

**Назначение:** отдельный слой пола, если хочется управлять перспективой и светом.  
**Файл:** `assets/backgrounds/tactical-tomb-floor.webp`  
**Размер:** 2048×2048, seamless/tileable.

```text
Seamless tileable texture of an ancient tomb floor, top-down orthographic view.
Large rectangular and irregular stone flagstones, dark weathered granite and
sandstone, fine cracks, chipped edges, dust in the seams, tiny rubble, sparse dry
roots, subtle carved grooves and ritual lines worn almost smooth. Even diffuse
lighting, no strong vignette, no shadows crossing the tile edges, no wall, no
objects, no characters, no hex grid, no text. Dark desaturated olive-brown palette,
very low contrast, rough hand-painted stone, seamless 1:1 texture for a game floor.
```

**Короткий вариант:**

```text
seamless ancient tomb stone floor texture, top-down, cracked dark granite flagstones, dust and rubble, even lighting, tileable, low contrast, no objects, 1:1
```

## 3. Стена — отдельный задник

**Назначение:** верхняя стена для параллакса/композиции.  
**Файл:** `assets/backgrounds/tactical-tomb-wall.webp`  
**Размер:** 2688×1152 (21:9) или 2048×1024.

```text
Isolated back wall of an ancient tomb, front orthographic view, wide horizontal
composition. Massive dark stone blocks, a sealed central door of bronze and stone,
eroded funeral reliefs, two broken columns, empty burial niches, cobwebs, dead
braziers, creeping roots. No floor, no ceiling, no foreground objects, no people,
no hex grid, no text. Background is a flat very dark neutral tone for easy masking.
Cold olive-grey shadows, restrained amber light at the far edges, painterly dark
fantasy, fine stone grain, wide 21:9 asset.
```

**Короткий вариант:**

```text
ancient tomb back wall only, sealed bronze stone door, broken columns, empty niches, cobwebs, dark stone, front view, isolated asset on plain dark background, 21:9
```

## 4. Мобильная версия

**Назначение:** вертикальная подложка для телефона.  
**Файл:** `assets/backgrounds/tactical-tomb-mobile.webp`  
**Размер:** 1152×2048.

```text
Vertical mobile tactical battlefield backdrop, ancient burial chamber. Upper quarter:
massive tomb wall with a sealed stone door, broken columns and empty niches. Lower
three quarters: orthographic flat floor of huge cracked flagstones, dust and rubble,
empty dark center for a hexagonal grid overlay. Cold olive shadows, restrained amber
torchlight at the side edges, no characters, no hex grid, no text, no UI, no bright
central light, painterly dark fantasy, vertical 9:16 composition.
```

## 5. Атмосферный слой

**Назначение:** необязательный полупрозрачный слой пыли/тумана поверх фона.  
**Файл:** `assets/backgrounds/tactical-tomb-dust.webp`  
**Размер:** 2048×1152, PNG/WebP с прозрачностью или режим Screen.

```text
Subtle atmospheric dust and low fog overlay for a dark tomb interior, black
background, soft grey-olive haze, thin drifting dust particles, faint volumetric
light shafts at the extreme edges only, center almost clear and transparent, no
objects, no architecture, no characters, no text, no hex grid, seamless wide 16:9
overlay for compositing in screen or soft-light mode.
```

## 6. Вариант с более выраженной «грязной» фактурой

Если фон должен сочетаться с пиксельной янтарной сеткой:

```text
Ancient tomb tactical arena, rough dark fantasy game background, heavy stone grain,
chipped and uneven flagstones, dust, soot, cracked plaster, oxidized bronze, damp
stains, sparse roots, subdued amber edge light, olive-black shadows, empty center,
orthographic three-quarter view, hand-painted texture with slightly rough edges and
visible brushwork, no clean vector shapes, no hex grid, no characters, no UI, 16:9
```

## Рекомендации по генерации

- Генерируйте **пол и стену отдельно**, затем собирайте сцену в редакторе: так
  проще подогнать линию стыка под гексагональную сетку.
- Для всех вариантов используйте один seed или style reference.
- Центр пола должен оставаться тёмным и пустым: там будут гексы, подсветка хода,
  персонаж и заклинания.
- Не добавляйте на фон яркие факелы в центре, магические круги и надписи.
- Для веба сохраняйте в WebP/AVIF; для параллакса — PNG с прозрачностью.
