# Ассеты пакета

## 1. Корень

Все пути в `game.yaml`/`story.yaml` относительны каталога книги:

```text
games/<id>/
  game.yaml
  story.yaml
  assets/
```

API отдаёт файлы по `/api/games/<id>/<asset-path>`.

## 2. Каталоги

```text
assets/
  cover.webp               обложка книги
  images/                  иллюстрации сцен
  items/                   иконки предметов
  furniture/               мебель, контейнеры, двери
    doors/                 дверные ассеты
  dialogue/
    backgrounds/           фоны диалогов
    objects/               объекты на фоне диалога
    seller/ и др.          портреты персонажей
  weapons/                 иконки оружия
  zombies/                 спрайты зомби и zombies.json
  dogs/, rats/             отдельные спрайты врагов
  effects/                 кадры гранаты/Браунинга
  music/                   музыкальные треки
  sounds/                  SFX (weapons, enemies, effects, sfx)
```

## 2.1. Нарезка спрайт-листов

Для нарезки спрайт-листа с прозрачным фоном используется проектный скилл
`sprite-sheet-extractor` (инструмент входит в движок как часть агентского
инструментария). Полное описание — в [SKILLS.md](SKILLS.md).

Кратко, из корня проекта:

```bash
node .dsh/skills/sprite-sheet-extractor/scripts/extract-sprites.mjs \
  --input path/to/sheet.png \
  --out extracted/
```

Скрипт запускает встроенный Sprite Extractor через Playwright и сохраняет
отдельные PNG-спрайты. Лист должен иметь прозрачный фон; спрайты должны быть
разделены прозрачными пикселями. После нарезки проверь результат и при
необходимости сконвертируй PNG в WebP для пакета игры. Подробности, параметры и
ограничения — в [SKILLS.md](SKILLS.md).

## 3. Обложка

В `game.yaml`:

```yaml
cover: assets/cover.webp
```

Поле читает API библиотеки, но в текущем UI библиотеки обложки не отображаются
(миниатюры и просмотр удалены). `CoreStory` его не использует.
Схема `game/1` допускает `cover`.

## 3.1. Форматы

- растровые изображения — WebP;
- аудио — MP3;
- векторные SVG используются для иконок/эффектов заклинаний и отдельных предметов
  (например, `magik-battle/assets/vector/fireball.svg`);
- исходные PNG/JPG вне пакетов игр не считаются runtime-ассетами.

## 4. Предметы

```yaml
items:
  medkit:
    title: Аптечка
    icon: assets/items/medkit.webp
```

Правила:

- у каждого предмета, который показывается в инвентаре, должна быть иконка;
- растровые изображения храним в WebP (прозрачность сохраняется);
- путь уникален в пределах пакета.

Сейчас в «Крови зомби» 33 предмета, у всех есть иконки.

## 5. Пропсы и мебель

Сцена может иметь один `prop` или массив `props`:

```yaml
props:
  - id: wardrobe
    image: assets/furniture/closets/wardrobe-open.webp
    alt: Открытый шкаф
    label: Шкаф
  - id: metal-box
    image: assets/furniture/containers/metal-box-closed.webp
    opened: assets/furniture/containers/metal-box-open.webp
    alt: Металлическая коробка
    label: Коробка
```

Правила:

- `id` уникален в сцене;
- `image` — базовое состояние;
- `opened` — открытое состояние, если у пропса есть механика открытия;
- `label`/`alt` используются для показа по тексту и доступности;
- для одного `prop` допустимы `image` и `alt`; `label` лучше задавать через
  массив `props`.

### Наследование открытого состояния

- мебель с `id`: если этот `id` уже открыт в `openedProps`, пропс показывается
  сразу;
- двери (`door-*`) **не наследуют** открытое состояние: состояние берётся только
  из текущей сцены;
- одиночный `prop` с `id: prop` не наследует открытость между сценами.

## 6. Двери

Каталог: `assets/furniture/doors/`.

Именование:

```text
<family>-door-<state>.webp
```

Состояния:

```text
closed
open
locked
breakin
```

Семейства:

```text
white
metal
black-metal
wooden
double
lift
fire-exit
gate
garage
hatch
glass
cage
secret
sliding-wooden
generic (использует wooden)
```

Дополнительно:

```text
plastic-door-meat-lab.webp
plastic-door-meat-old.webp
narrow-passage-<state>.webp
```

Пропс двери:

```yaml
props:
  - id: door-white
    image: assets/furniture/doors/white-door-closed.webp
    alt: Белая дверь (закрыта)
    label: Дверь
```

Правила:

- состояние двери должно соответствовать тексту сцены;
- открытая дверь показывается только там, где текст прямо описывает открытие;
- после прохода через дверь не нужно показывать её открытой;
- `generic`-сцены используют деревянную дверь;
- `secret` использует `secret-door-*`;
- `hatch` для `breakin` использует `open`;
- `garage locked` и `hatch locked` пока используют `closed`.

Карта сцен: [DOOR_ILLUSTRATION_TRANSITIONS.md](DOOR_ILLUSTRATION_TRANSITIONS.md).

## 7. Иллюстрации сцен

```yaml
image: assets/images/13-1.webp
```

- иллюстрация необязательна;
- показывается после загрузки;
- клик открывает lightbox;
- появление анимируется, если не включён reduced motion.

Актуальное покрытие и остаток: [remaining-assets.md](../docs/remaining-assets.md).

## 8. Диалоги

```yaml
dialogue:
  background: assets/dialogue/backgrounds/fishing-shop.webp
  cast:
    seller:
      name: ГАЛЯ
      portraits:
        neutral: assets/dialogue/seller/idle.webp
  lines: ...
```

Правила:

- `background` — фон диалога;
- `cast.<actor>.portraits.<emotion>` — портреты;
- `objectImages` — объекты поверх фона;
- отсутствующий портрет не должен ломать диалог: UI показывает силуэт/заглушку.

## 9. Оружие и враги

- оружие: `assets/weapons/*`;
- враги: `assets/zombies/zombies.json` со состояниями `passive`, `attack`,
  `death`;
- уникальные враги могут иметь отдельные каталоги (`dogs/`, `rats/`).

Все иконки оружия в текущих конфигах существуют.

## 10. Звук

- музыка: `assets/music/`;
- SFX: `assets/sounds/weapons`, `enemies`, `effects`, `sfx`;
- ссылки в `game.yaml` — `plugins.soundtrack.default`, `plugins.soundtrack.defaultTracks`, `plugins.soundtrack.zones`;
- SFX плагинов подключаются в коде (`WEAPON_SOUNDS`, `assets/sounds/effects/...`).

## 11. Проверка

```bash
npm run core:validate -- zombie-blood
npm run core:validate -- rybalka
```

Валидатор проверяет структуру и ссылки сцен, но не проверяет существование
каждого файла. Полный аудит ассетов — отдельный скрипт/отчёт.
