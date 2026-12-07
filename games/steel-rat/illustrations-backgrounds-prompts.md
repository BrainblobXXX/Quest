# illustrations-backgrounds-prompts.md

Промпты для генерации **всех задников диалогов** `steel-rat`.
24 диалоговые сцены используют **17 разных фонов**. Это финальный набор:
6 фонов сейчас стоят в пакете как временные (reused из ZombieBlood), остальные —
планируемые. Промпты ниже можно использовать и для замены временных файлов.

## Как пользоваться

- **Qwen3 / Qwen-Image:** берите текст из блока `Prompt` целиком; соотношение
  сторон — **16:9** (например, 1664×928). Если модель просит negative prompt —
  добавьте общий `Negative`.
- **Leonardo AI:** `Prompt` + общий `Style` + `Negative`, соотношение **16:9**
  (1536×864 или 1280×720), включите `Alchemy`/`Cinematic` при наличии.
- В каждом промпте уже есть требование «empty stage, no people»: персонажи
  рисуются отдельными портретами и накладываются поверх фона.
- Не просите текст на вывесках и дверях: буквы в генерации почти всегда ломаются.
  В промптах вместо надписей — символы (лев/волк), а подписи добавляются вручную.
- Единый стиль: карандаш/перо, приглушённые цвета, тёмная книжная фактура,
  как у фонов ZombieBlood.

## Общий Style (добавлять в конец промпта)

```text
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

## Общий Negative

```text
people, human figures, faces, hands, silhouettes of people, crowd, text, letters,
captions, watermark, signature, logo, frame, border, UI elements, cartoon, anime,
3D render, plastic look, oversaturated colors, blurry, low resolution, distorted
perspective, duplicate objects, extra limbs.
```

## Карта: сцена → фон

| Сцена | Фон | Статус |
|---|---|---|
| 6 | `castle-gate` | замена временного `castle-corridor` |
| 65 | `forest-road` | временный reused, можно заменить |
| 93 | `dragon-hall` | замена временного `lab` |
| 97 | `forest-crossroads` | новый |
| 99 | `cell` | временный reused, можно заменить |
| 102 | `seydi-room` | замена временного `study` |
| 113 | `jungle-canopy` | новый |
| 121 | `throne-room` | новый |
| 131 | `forest-road` | временный reused |
| 149 | `forest-road` | временный reused |
| 156 | `forest-road` | временный reused |
| 170 | `tavern` | временный reused, можно заменить |
| 187 | `jungle-clearing` | новый |
| 199 | `sky-storm` | новый |
| 239 | `arena-gate` | замена временного `cell` |
| 252 | `castle-gate` | замена временного `castle-corridor` |
| 278 | `jungle-ruby` | новый |
| 280 | `arena-room` | замена временного `cell` |
| 299 | `dragon-hall` | замена временного `lab` |
| 311 | `forest-road` | временный reused |
| 324 | `jungle-lake` | замена временного `forest-road` |
| 330 | `river-bank` | замена временного `forest-road` |
| 334 | `arena-hall` | замена временного `cell` |
| 350 | `dragon-hall` | замена временного `lab` |

---

## 1. tavern — таверна

**Сцены:** 170 · **Файл:** `assets/dialogue/backgrounds/tavern.jpg`

```text
Interior of a medieval fantasy tavern after a short brawl. A long dark oak bar with
pewter mugs and a spilled tankard, a massive stone hearth with dying embers, hanging
dried herbs and iron pots, rows of barrels, overturned chairs and a broken stool,
scattered playing cards, warm amber candlelight mixing with blue night light from a
small window, thick smoke haze in the rafters, deep shadows, worn floorboards,
empty stage, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `wrecked medieval tavern interior, long oak bar, stone hearth, barrels, overturned chairs, spilled mugs, hanging herbs, warm candlelight, smoke haze, dark fantasy pencil and ink, muted colors, empty, 16:9`

---

## 2. forest-road — лесная дорога

**Сцены:** 65, 131, 149, 156, 311 · **Файл:** `assets/dialogue/backgrounds/forest-road.jpg`

```text
Dark fantasy forest road at dusk. Ancient gnarled trees arch over a muddy road with
deep wheel ruts, ferns, roots and fallen leaves, low mist curling between trunks,
a distant castle silhouette on a hill under a thin band of sunset, cold blue-grey
shadows with a warm horizon, empty road, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `dark fantasy forest road, ancient gnarled trees, muddy ruts, low mist, distant castle on hill, dusk, cold blue grey light, warm horizon, pencil and ink, muted colors, empty, 16:9`

---

## 3. forest-crossroads — лесной перекрёсток

**Сцены:** 97 · **Файл:** `assets/dialogue/backgrounds/forest-crossroads.jpg`

```text
Forest crossroads at dusk. Four dirt roads diverge among ancient trees, a weathered
wooden signpost with blank arrow boards, no readable text, moss-covered stones,
ferns, low mist, a faint cold lantern glow, deep green-brown palette, empty stage,
no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `forest crossroads at dusk, four dirt roads, weathered wooden signpost with blank arrows, mossy stones, ferns, mist, faint lantern, dark fantasy pencil and ink, muted green brown, empty, 16:9`

---

## 4. cell — тюремная камера

**Сцены:** 99 · **Файл:** `assets/dialogue/backgrounds/cell.png`

```text
Grim stone prison cell. Rough wet masonry, iron rings and heavy chains bolted to the
wall, a straw pallet, a narrow grated door with torchlight beyond, puddles on the
floor, scratches and old stains, cold grey-green light with a single warm torch
accent, claustrophobic, empty, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `grim stone prison cell, wet masonry, iron rings and chains, straw pallet, grated door, torchlight beyond, puddles, scratches, cold grey green light, dark fantasy pencil and ink, empty, 16:9`

---

## 5. castle-gate — ворота замка

**Сцены:** 6, 252 · **Файл:** `assets/dialogue/backgrounds/castle-gate.jpg`

```text
Massive fantasy castle gate at night. Iron-bound oak doors, a raised portcullis,
a stone arch with gargoyles, burning torches in iron sconces, wet cobblestones,
heavy shadows, a wooden club leaning against the wall, cold blue night with warm
firelight, empty gateway, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `fantasy castle gate at night, iron bound oak doors, raised portcullis, stone arch with gargoyles, torches, wet cobblestones, wooden club, cold blue and warm firelight, dark fantasy pencil and ink, empty, 16:9`

---

## 6. dragon-hall — зал дракона

**Сцены:** 93, 299, 350 · **Файл:** `assets/dialogue/backgrounds/dragon-hall.jpg`

```text
Vast underground dragon lair fused with a mad scientist's laboratory. A giant iron
cage on the left, a coal bunker glowing orange, a long stone table with two plates
of cake, an old CRT television and a stereo on a pile of gold and bones, hanging
chains, volcanic glow and sickly green alchemical light, huge vaulted cavern,
empty stage, no dragon, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `vast dragon lair, giant iron cage, glowing coal bunker, stone table with two cakes, retro CRT TV and stereo on gold and bones, chains, orange and green light, dark fantasy pencil and ink, empty, 16:9`

---

## 7. seydi-room — комната Сейди

**Сцены:** 102 · **Файл:** `assets/dialogue/backgrounds/seydi-room.jpg`

```text
Bright elegant room in a fortress. A round table with a large bowl overflowing with
fruit, a comfortable upholstered armchair, a half-open heavy door, clean stone walls
with faded tapestries, sunlit dust motes, warm daylight, a subtle dark edge in the
shadows, empty, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `bright fortress room, round table with bowl of fruit, upholstered armchair, half open heavy door, faded tapestries, sunlit dust, warm daylight, dark fantasy pencil and ink, empty, 16:9`

---

## 8. jungle-canopy — крона джунглей

**Сцены:** 113 · **Файл:** `assets/dialogue/backgrounds/jungle-canopy.jpg`

```text
Vast jungle canopy at dizzying height. A massive tree branch wide as a highway,
giant steps cut into the trunk, an enormous nest of branches and vines, sunbeams
piercing green gloom, a sea of treetops far below, humid haze, empty nest,
no giant bird, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `vast jungle canopy, giant tree branch like a highway, steps in trunk, enormous nest of vines, sunbeams, sea of treetops below, humid haze, dark fantasy pencil and ink, empty nest, 16:9`

---

## 9. throne-room — тронный зал

**Сцены:** 121 · **Файл:** `assets/dialogue/backgrounds/throne-room.jpg`

```text
Cannibal king's throne room. A throne built from human bones and skulls, dark stone
columns, tattered red banners, iron braziers, fur rugs, bones and trophies, a long
feasting table, smoky orange light, oppressive shadows, empty, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `cannibal king throne room, throne of human bones and skulls, dark stone columns, tattered red banners, iron braziers, fur rugs, long feasting table, smoky orange light, dark fantasy pencil and ink, empty, 16:9`

---

## 10. jungle-clearing — лесная поляна

**Сцены:** 187 · **Файл:** `assets/dialogue/backgrounds/jungle-clearing.jpg`

```text
Jungle clearing after a storm. Fallen trees and broken branches, churned mud,
huge hoofprints, ferns and hanging vines, humid green light, low mist, a wall of
dense jungle, empty stage, no boar, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `jungle clearing after storm, fallen trees, broken branches, churned mud, huge hoofprints, ferns, vines, humid green light, mist, wall of jungle, dark fantasy pencil and ink, empty, 16:9`

---

## 11. sky-storm — гроза в небе

**Сцены:** 199 · **Файл:** `assets/dialogue/backgrounds/sky-storm.jpg`

```text
View from the back of a giant flying bird during a storm. Black towering clouds,
forked lightning, rain streaks, wind-torn feathers at the edges of the frame, two
ancient stone towers rising above a jungle far below, cold blue-white light,
dramatic, empty sky, no bird, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `storm sky from flying bird, black towering clouds, forked lightning, rain streaks, feathers at frame edges, two stone towers above jungle below, cold blue white light, dark fantasy pencil and ink, empty sky, 16:9`

---

## 12. arena-gate — комната перед ареной

**Сцены:** 239 · **Файл:** `assets/dialogue/backgrounds/arena-gate.jpg`

```text
Stone antechamber under a fantasy arena. Two heavy iron doors, one carved with a
lion, the other with a wolf, no text, torches in iron sconces, sand on the floor,
chains, a wooden bench, warm light under the doors hinting at a crowd, empty,
no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `stone arena antechamber, two heavy iron doors carved with lion and wolf, torches, sand floor, chains, wooden bench, warm light under doors, crowd hinted, dark fantasy pencil and ink, empty, 16:9`

---

## 13. arena-room — комната арены

**Сцены:** 280 · **Файл:** `assets/dialogue/backgrounds/arena-room.jpg`

```text
Windowless stone arena cell. Rough walls, sand-covered floor, a weapon rack with a
round shield, a short sword, a net and a trident, a single torch, old bloodstains
and scratches, low ceiling, claustrophobic, empty, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `windowless stone arena cell, rough walls, sand floor, weapon rack with round shield, short sword, net and trident, single torch, bloodstains, scratches, low ceiling, dark fantasy pencil and ink, empty, 16:9`

---

## 14. jungle-ruby — рубин в джунглях

**Сцены:** 278 · **Файл:** `assets/dialogue/backgrounds/jungle-ruby.jpg`

```text
Dense jungle at late afternoon. Tangled vines, giant ferns, a broken net and a
discarded trident on the ground, a glowing red ruby half-buried in the mud, shafts
of golden light through the canopy, humid haze, empty, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `dense jungle late afternoon, tangled vines, giant ferns, broken net and trident, glowing red ruby in mud, golden light shafts, humid haze, dark fantasy pencil and ink, empty, 16:9`

---

## 15. jungle-lake — лесное озеро

**Сцены:** 324 · **Файл:** `assets/dialogue/backgrounds/jungle-lake.jpg`

```text
Shore of a dark jungle lake. Still black water, reeds, a thick jungle wall, rusty
robot footprints and oil stains in the mud, broken chains, a primitive wooden pier,
overcast green light, mist, empty, no people, no robots.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `dark jungle lake shore, still black water, reeds, thick jungle wall, rusty robot footprints and oil stains, broken chains, primitive wooden pier, overcast green light, mist, dark fantasy pencil and ink, empty, 16:9`

---

## 16. river-bank — берег реки

**Сцены:** 330 · **Файл:** `assets/dialogue/backgrounds/river-bank.jpg`

```text
River bank at dusk. Wide slow river, a wooden boat pulled onto the shore, reeds,
muddy bank, a distant castle on a hill, cold blue dusk with a warm horizon, mist
over the water, empty, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `river bank at dusk, wide slow river, wooden boat on shore, reeds, muddy bank, distant castle on hill, cold blue dusk, warm horizon, mist over water, dark fantasy pencil and ink, empty, 16:9`

---

## 17. arena-hall — зал арены

**Сцены:** 334 · **Файл:** `assets/dialogue/backgrounds/arena-hall.jpg`

```text
Dark arena holding hall. Low stone ceiling, thick columns, burning torches, an empty
wooden barrel in the center, chains and manacles, racks of swords, sand and straw on
the floor, heavy shadows, claustrophobic, empty, no people.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette, deep shadows, atmospheric haze, high detail, wide 16:9
composition, empty stage for dialogue, no characters, no text, no logos,
no watermark, no border, no frame.
```

**Leonardo short:** `dark arena holding hall, low stone ceiling, thick columns, burning torches, empty wooden barrel center, chains, manacles, sword racks, sand and straw, heavy shadows, dark fantasy pencil and ink, empty, 16:9`

---

## Проверка после генерации

- [ ] все 17 файлов лежат в `assets/dialogue/backgrounds/`;
- [ ] имена совпадают с таблицей (`.jpg`/`.png`);
- [ ] соотношение 16:9, без текста, логотипов и водяных знаков;
- [ ] на фоне нет людей и персонажей — они накладываются портретами;
- [ ] после замены временного фона обновить `story.yaml`:
  `dialogue.background` у сцен из таблицы;
- [ ] добавить новые `bg.*` в `story.yaml.assets`;
- [ ] прогнать `core:validate`.

---

## 18. roof — крыша замка

**Сцены:** 255 (погоня за профессором; также подходит для 231) · **Файл:** `assets/dialogue/backgrounds/roof.jpg`

**Описание.** Ночь или холодный рассвет над крышей древнего замка. Широкий
пустой скат из тёмной влажной черепицы уходит в глубину кадра; справа и слева —
каменные парапеты с выщербленными зубцами. На крыше стоят высокие дымоходы,
погнутая железная антенна и флюгер, между ними натянуты провода. Слева открыт
люк с тёплым жёлтым светом изнутри — оттуда только что выбрались. Вдалеке, за
парапетом, — мрачная пустошь планеты-тюрьмы, скалы и низкие облака; в небе
холодный синий сумрак с янтарной полосой у горизонта. Ветер гонит пыль и
обрывки ткани по черепице. На переднем плане — пустое место для героев.
Композиция: широкая, с сильной перспективой, много свободного неба и крыши.
Без персонажей, без текста, без оружия и без крови.

```text
Wide empty rooftop of an ancient alien castle at cold dusk, dark wet clay tiles
stretching into depth, weathered stone parapets with broken merlons, tall brick
chimneys, bent iron antenna, weather vane and taut wires, an open trapdoor on the
left spilling warm amber light from below, distant prison-planet wasteland beyond
the parapet, jagged rocks and low clouds, cold blue sky with a thin amber horizon,
wind-blown dust and torn cloth, strong perspective, cinematic atmospheric haze,
empty stage in the foreground for characters.
Style: dark fantasy graphic-novel background, pencil and ink with muted watercolor
washes, fine cross-hatching, aged paper texture, cinematic volumetric lighting,
desaturated earthy palette with cold blue shadows and warm amber window light, high
detail, wide 16:9 composition, empty stage for dialogue, no characters, no people,
no text, no logos, no watermark, no border, no frame.
```

**Leonardo short:** `ancient castle rooftop at cold dusk, wet dark tiles, broken stone parapets, chimneys, bent antenna and weather vane, wires, open trapdoor with warm amber light, distant prison wasteland, low clouds, cold blue sky with amber horizon, wind, empty foreground, dark fantasy pencil and ink, 16:9`
