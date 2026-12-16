# Magik Battle — промпты для Qwen 3.0

Набор для генерации фона и объектов тактической арены «Древняя гробница».

## Как пользоваться

1. Генерируйте **пол и стену первыми** — они задают палитру.
2. Для остальных ассетов используйте один из них как style reference.
3. Держите один seed для всей партии, если Qwen 3.0 это позволяет.
4. Не включайте «улучшение промпта», если оно меняет стиль или добавляет текст.
5. Всегда добавляйте общий `STYLE` в конец промпта.
6. Не просите рисовать гексы, UI, персонажей и надписи.

## Общий STYLE

```text
Style: dark fantasy tactical RPG asset for an ancient tomb arena, weathered
sandstone and dark granite, muted amber and olive palette, soft cinematic
chiaroscuro, hand-painted stone texture, fine grain, slightly rough edges,
game-ready, high detail but low contrast in the center, no text, no letters,
no UI, no hex grid, no hexagons, no characters, no people, no logo,
no watermark, no frame, no border.
```

## Общий NEGATIVE

```text
text, letters, numbers, captions, UI, interface, HUD, hex grid, hexagons,
grid lines, people, human figures, characters, monsters, faces, hands,
silhouettes, crowd, bright central light, neon, saturated colors, high contrast,
modern, sci-fi, glossy 3D, plastic, cartoon, anime, strong perspective, fisheye,
crooked architecture, blurry, low resolution, watermark, signature, logo,
frame, border, duplicate objects, extra objects, drop shadow on background.
```

## Формат фонов

- Главная сцена: **16:9**, 2048×1152 или 3840×2160.
- Пол: **1:1**, 2048×2048.
- Стена: **21:9**, 2688×1152 или 2048×1024.
- Мобильный вариант: **9:16**, 1152×2048.

## 1. Пол

### 1.1. Основной бесшовный пол

**Файл:** `assets/tactical/tomb/floor_base.webp`  
**Размер:** 2048×2048, seamless.

```text
Seamless tileable ancient tomb floor texture, perfectly top-down orthographic
view, large irregular stone flagstones of dark weathered granite and sandstone,
fine cracks, chipped edges, dust in the seams, tiny rubble, faint dry roots,
subtle ritual grooves worn almost smooth. Even diffuse lighting, no vignette,
no shadows crossing the tile edges, no wall, no objects, no characters.
Dark desaturated olive-brown palette, very low contrast, rough hand-painted
stone, seamless 1:1 texture for a tactical game floor.
[STYLE]
```

### 1.2. Трещины

**Файл:** `decals/crack_01.webp` … `crack_04.webp`  
**Размер:** 1024×1024. Генерировать на **белом фоне**, затем использовать Multiply.

```text
A single isolated crack in an ancient stone floor, top-down view, branching
hairline fracture with chipped edges and a little dark dust, no surrounding
floor texture, no shadow, isolated on a perfectly flat pure white background,
high contrast dark crack, game decal, centered, no text, no frame.
[STYLE]
```

### 1.3. Обломки и мелкие камни

**Файл:** `decals/rubble_01.webp` … `rubble_03.webp`  
**Размер:** 1024×1024. Белый фон для Multiply или прозрачный, если модель умеет.

```text
A small isolated pile of broken stone rubble from an ancient tomb floor,
top-down three-quarter view, a few angular grey-brown fragments, dust, no floor
underneath, no cast shadow, isolated object, centered, game asset, no text,
no frame.
[STYLE]
```

### 1.4. Пыль и песок

**Файл:** `decals/dust_01.webp`, `dust_02.webp`  
**Размер:** 1024×512. Чёрный фон для Screen.

```text
Subtle isolated patch of ancient tomb dust and fine sand, top-down view, soft
irregular translucent edges, grey-brown powder, no floor texture underneath,
isolated on a perfectly flat pure black background, screen-blend decal, centered,
no text, no objects, no shadow.
[STYLE]
```

### 1.5. Мох и влажные пятна

**Файл:** `decals/moss_01.webp`, `moss_02.webp`  
**Размер:** 1024×1024. Белый фон для Multiply.

```text
Small isolated patch of dark olive moss and a damp stain on ancient stone,
top-down view, irregular organic edge, subtle moisture, no stone slab visible,
isolated on a perfectly flat pure white background, multiply-blend decal, centered,
no text, no shadow.
[STYLE]
```

### 1.6. Едва заметные руны

**Файл:** `decals/rune_01.webp`, `rune_02.webp`  
**Размер:** 1024×1024. Чёрный фон для Screen.

```text
Faint ancient ritual rune carved into a tomb floor, top-down view, almost worn
away, thin amber-gold lines, no readable letters or symbols from any real
alphabet, isolated on a perfectly flat pure black background, screen-blend decal,
very low brightness, centered, no text.
[STYLE]
```

### 1.7. Края и сколы плит

**Файл:** `decals/edge_01.webp` … `edge_04.webp`  
**Размер:** 512×512. Белый или прозрачный фон.

```text
A single chipped edge fragment of an ancient stone floor slab, top-down view,
broken corner with dust and small cracks, no full floor, no shadow, isolated
object, game-edge decal, centered, no text, no frame.
[STYLE]
```

## 2. Стена и окружение

### 2.1. Задняя стена гробницы

**Файл:** `assets/tactical/tomb/wall_strip.webp`  
**Размер:** 2688×1152 или 2048×1024.

```text
Wide back wall of an ancient burial chamber, front orthographic view, massive
dark stone blocks, a sealed central door of bronze and stone, eroded funeral
reliefs, two broken columns, empty burial niches, cobwebs, dead stone braziers,
creeping roots. No floor, no ceiling, no foreground objects, no people, no hex
grid, no text. Flat very dark neutral background for easy masking. Cold olive-grey
shadows, restrained amber light at the far left and right edges, painterly dark
fantasy, wide 21:9 asset.
[STYLE]
```

### 2.2. Дверь

**Файл:** `props/door.webp`  
**Размер:** 768×1024, изолированный объект на сером фоне.

```text
Massive sealed door of an ancient tomb, front view, dark bronze plates over
weathered stone, corroded rivets, faint reliefs, no readable runes or letters,
no surrounding wall, isolated on a perfectly flat neutral gray background,
centered, game prop, no shadow, no text.
[STYLE]
```

### 2.3. Колонны

**Файл:** `props/column_01.webp`, `column_broken_01.webp`  
**Размер:** 512×1024, серый фон.

```text
A single ancient stone column from a tomb, front view, carved capital, cracks,
chipped edges, dust in the flutes, isolated object on a perfectly flat neutral
gray background, no floor, no shadow, centered, game prop, no text.
[STYLE]
```

### 2.4. Чаша с огнём

**Файл:** `props/brazier.webp`  
**Размер:** 512×768, серый фон.

```text
An ancient stone brazier with a shallow bowl and dark metal fittings, front view,
cold empty bowl, cracked stone, dust and soot, isolated object on a perfectly flat
neutral gray background, no floor, no flame, no shadow, centered, game prop.
[STYLE]
```

### 2.5. Паутина

**Файл:** `decals/cobweb_01.webp`  
**Размер:** 1024×1024, чёрный фон для Screen.

```text
Delicate old cobweb in a corner, top-down view, fine grey strands, dust, broken
threads, isolated on a perfectly flat pure black background, screen-blend decal,
no wall, no text, no shadow.
[STYLE]
```

## 3. Препятствия и декор

Для всех объектов: **1024×1024**, изолированный объект на ровном сером фоне,
без пола и без резкой тени.

### 3.1. Саркофаг

**Файл:** `props/sarcophagus.webp`

```text
Ancient stone sarcophagus, top-down three-quarter view, heavy carved lid with
eroded funeral reliefs, chipped corners, dust and a few bones, dark granite,
isolated object on a perfectly flat neutral gray background, no floor, no shadow,
centered, game prop, no readable text.
[STYLE]
```

### 3.2. Обломки колонны

**Файл:** `props/broken_column.webp`

```text
A broken ancient stone column lying on the ground, top-down three-quarter view,
several cylindrical fragments, carved flutes, dust and rubble, isolated object
on a perfectly flat neutral gray background, no floor, no shadow, centered,
game prop.
[STYLE]
```

### 3.3. Кости

**Файл:** `props/bones_01.webp` … `bones_03.webp`

```text
A small pile of old human bones and a cracked skull, top-down three-quarter view,
weathered ivory-grey bone, dust, no flesh, no blood, isolated object on a
perfectly flat neutral gray background, no floor, no shadow, centered, game prop.
[STYLE]
```

### 3.4. Урны

**Файл:** `props/urn_01.webp`, `urn_02.webp`

```text
An ancient clay burial urn, top-down three-quarter view, chipped rim, faded
geometric ornament, dust, isolated object on a perfectly flat neutral gray
background, no floor, no shadow, centered, game prop, no text.
[STYLE]
```

### 3.5. Кучи обломков

**Файл:** `props/rubble_pile_01.webp`, `rubble_pile_02.webp`

```text
A compact pile of broken stone blocks and rubble from a collapsed tomb wall,
top-down three-quarter view, jagged fragments, dust, isolated object on a
perfectly flat neutral gray background, no floor, no shadow, centered, game prop.
[STYLE]
```

### 3.6. Голова статуи

**Файл:** `props/statue_head.webp`

```text
A weathered stone head of an ancient funeral statue, top-down three-quarter view,
eroded face, chipped nose, dark granite, dust, isolated object on a perfectly flat
neutral gray background, no floor, no shadow, centered, game prop.
[STYLE]
```

### 3.7. Цепи

**Файл:** `props/chains.webp`

```text
A short length of heavy corroded iron chain, top-down view, dark rust and dust,
isolated object on a perfectly flat neutral gray background, no floor, no shadow,
centered, game prop.
[STYLE]
```

### 3.8. Корни

**Файл:** `props/roots.webp`

```text
A tangle of dry ancient roots creeping across a tomb floor, top-down view,
dark brown wood, dust, isolated object on a perfectly flat neutral gray background,
no floor, no shadow, centered, game decal/prop.
[STYLE]
```

### 3.9. Плита-ловушка

**Файл:** `props/trap_plate.webp`

```text
A square ancient stone pressure plate with a faint carved circular mechanism,
top-down view, cracked edges, dust, no readable symbols, isolated object on a
perfectly flat neutral gray background, no floor, no shadow, centered, game prop.
[STYLE]
```

## 4. Свет и атмосфера

### 4.1. Тёплый свет бра

**Файл:** `lights/torch_glow.webp`  
**Размер:** 1024×1024, чёрный фон для Screen.

```text
Soft warm amber light glow from a torch, isolated radial falloff, no torch object,
no flame, no background texture, pure black background, screen-blend light overlay,
very smooth edges, low intensity, centered.
[STYLE]
```

### 4.2. Холодный свет из двери

**Файл:** `lights/cold_door_glow.webp`  
**Размер:** 1024×1024, чёрный фон.

```text
Cold desaturated blue-green light spill from a distant doorway, soft vertical
beam, no door visible, no objects, pure black background, screen-blend overlay,
subtle, centered.
[STYLE]
```

### 4.3. Виньетка

**Файл:** `overlays/vignette.webp`  
**Размер:** 2048×1152, прозрачный/чёрный.

```text
Soft cinematic vignette for a dark tomb battlefield, transparent center, dark
edges, subtle dust in the corners, no objects, no architecture, no text,
black background with alpha, wide 16:9 overlay.
[STYLE]
```

### 4.4. Низкий туман

**Файл:** `overlays/fog.webp`  
**Размер:** 2048×1152, чёрный фон для Screen.

```text
Low ground fog for an ancient tomb floor, soft grey-olive haze, thin drifting
tendrils, no objects, no architecture, transparent center, pure black background,
screen-blend overlay, 16:9.
[STYLE]
```

### 4.5. Пылинки

**Файл:** `overlays/dust_motes.webp`  
**Размер:** 1024×1024, чёрный фон.

```text
A sparse field of tiny floating dust motes in a dark tomb, soft pale specks,
no objects, no architecture, pure black background, screen-blend overlay,
subtle, 1:1.
[STYLE]
```

## 5. Эффекты заклинаний

### 5.1. Свечение каста

**Файл:** `fx/cast_glow.webp`  
**Размер:** 1024×1024, чёрный фон для Screen.

```text
A soft amber magical cast glow around a mage, circular energy halo, subtle
rune-like sparks, no character, no hands, no background, pure black background,
screen-blend effect, centered, low brightness.
[STYLE]
```

### 5.2. Пыль от шагов

**Файл:** `fx/footstep_dust.webp`  
**Размер:** 512×512, чёрный фон.

```text
A small puff of dust from a footstep on ancient stone, top-down view, soft grey
particles, no foot, no character, pure black background, screen-blend effect,
centered.
[STYLE]
```

### 5.3. Обломки стены

**Файл:** `fx/wall_break.webp`  
**Размер:** 1024×1024, чёрный фон.

```text
A burst of stone fragments and dust from a destroyed wall, top-down view, sharp
angular pieces, no wall, no character, pure black background, screen-blend effect,
centered, dynamic but readable.
[STYLE]
```

### 5.4. Вспышка щита

**Файл:** `fx/shield_break.webp`  
**Размер:** 1024×1024, чёрный фон.

```text
A brief magical shield collapse flash, thin expanding ring and fading sparks,
no character, no background, pure black background, screen-blend effect,
centered, subtle.
[STYLE]
```

### 5.5. Спрайт-лист пламени

**Файл:** `fx/torch_flame_sheet.png`  
**Размер:** 8 кадров, 256×256 каждый, чёрный фон.

```text
A small looping torch flame sprite sheet, 8 frames in one horizontal strip,
isolated on pure black background, warm amber and orange flame, dark smoke,
no torch bowl, no wall, no character, consistent frame size, game VFX.
[STYLE]
```

## 6. Оверлеи игрового интерфейса

Эти элементы лучше оставить векторными, но если нужны растровые:

### 6.1. Доступный ход

**Файл:** `overlays/range_move.webp`  
**Размер:** 256×256, прозрачный.

```text
A soft green translucent hex-cell highlight for a tactical game, no hex outline,
just a subtle inner glow and faint edge, transparent background, centered,
no text, no UI.
```

### 6.2. Цель заклинания

```text
A soft burnt-orange translucent hex-cell highlight for a tactical spell target,
subtle inner glow, transparent background, centered, no text, no UI.
```

### 6.3. Курсор

```text
A minimal angular tactical cursor, pale warm white outline, transparent center,
no text, no UI, centered, game asset.
```

## 7. Что генерировать в первую очередь

```text
1. floor_base
2. wall_strip
3. crack_01…04
4. rubble_01…03
5. dust_01
6. moss_01
7. brazier
8. torch_glow
9. vignette
```

Дальше:

```text
sarcophagus
broken_column
bones_01
urn_01
trap_plate
footstep_dust
```

## 8. Технические советы

- Для **dark decals** (трещины, мох, грязь) генерируйте на белом фоне и
  используйте режим Multiply.
- Для **light/FX** генерируйте на чёрном фоне и используйте Screen/Add.
- Для **props** используйте ровный серый фон и вырезайте объект; не позволяйте
  модели рисовать пол и тени.
- Проверяйте бесшовность пола: соберите 2×2 тайла и посмотрите стыки.
- Не давайте Qwen одновременно рисовать объект и фон: фон почти всегда
  приходится удалять вручную.
- Для всех ассетов используйте один style reference и одну палитру.
