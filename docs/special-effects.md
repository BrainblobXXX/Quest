# Спецэффекты книги

## Полноэкранные эффекты состояний

Тип `stateEffect` в сценах. Реализация: `components/platform/StateEffect.tsx`, стили `.state-*`.

| Эффект | Что показывает | Сцены SteelRat |
|---|---|---|
| `gas` | зелёная дымка, размытие, волны газа | 10, 99, 231, 300 |
| `knockout` | чёрная виньетка, сужение кадра | 35, 81, 153, 218, 237, 258, 262, 283, 310, 320, 345 |
| `stun` | жёлтая вспышка и расходящееся затемнение | 116 |
| `net` | верёвочная сетка и затемнение | 71, 164 |
| `dizzy` | головокружение, вращение и затемнение | пока не используется |

## Эффекты смерти

Тип `deathEffect`. Реализация: `components/platform/DeathEffect.tsx`, стили `.death-*`.

| Эффект | Сцены «Крови зомби» |
|---|---|
| `infection` | 10, 67, 101, 104, 128, 165, 243, 266, 299, 353, 374, 392 |
| `gunshot` | 134, 154, 174, 205, 211, 219, 254, 289 |
| `explosion` | 196, 228, 241, 286, 292, 307, 383 |
| `fall` | 65, 87, 163, 216, 315, 389 |
| `beast` | 39, 186 |
| `vehicle` | 11, 390 |
| `poison` | 376 |
| `bleed` | 218_death, __death |

## Боевые и интерфейсные эффекты

- зелёная вспышка лечения (`combat-heal-flash`);
- красная вспышка урона (`combat-hit-flash`, `core-lamp-hit`);
- отдача оружия и вспышка выстрела;
- рывок, попадание и смерть зомби;
- кадры гранаты и пулемёта Браунинга;
- появление предметов «НАШЁЛ / ПОТЕРЯЛ»;
- переход между сценами;
- анимация броска костей и монеты;
- анимации стадий рыбалки;
- колесо вероятностного исхода (`resolution-wheel`).

## Примечание по мобильному

Эффекты состояний теперь позиционируются относительно `.core-lamp-screen`, а не всего viewport. Поэтому маска оглушения совпадает с рамкой игрового экрана и не смещается из-за адресной строки мобильного браузера.

## Аудит position: fixed

| Элемент | Позиция | Решение |
|---|---|---|
| `.state-effect` | была `fixed`, теперь `absolute` | привязан к `.core-lamp-screen` |
| `.death-effect` | была `fixed`, теперь `absolute` | привязан к игровому экрану |
| `.core-scene-transition` | была `fixed`, теперь `absolute` | привязан к игровому экрану |
| `.scene-roll-overlay` | `absolute` | уже корректно |
| `.core-roll-toast` | `fixed`, но не fullscreen | оставлен как всплывающая подсказка |
| `.lightbox`, `.rules-modal`, `.map-modal`, `.lib-cover-modal` | `fixed` | это модальные окна, а не эффекты; оставлены на viewport |

Игровой контейнер `.core-lamp-screen` теперь имеет `position: relative` и `overflow: hidden`, поэтому маски не выходят за рамку экрана.

## Звуки эффектов

| Эффект | Звук |
|---|---|
| `infection` | `assets/sounds/effects/infection.mp3` |
| `poison` | `assets/sounds/effects/infection.mp3` |
| `bleed` | `assets/sounds/effects/infection.mp3` |
| `explosion` | `assets/sounds/effects/explosion.mp3` |
| `fall` | `assets/sounds/effects/fall.mp3` |
| `beast` | `assets/sounds/enemies/dog.mp3` |
| `vehicle` | `assets/sounds/effects/head_bunp.mp3` |
| `gunshot` | `assets/sounds/weapons/pistol.mp3` |
| `gas` (SteelRat) | `assets/sounds/effects/gas.mp3` |
| `knockout` | `assets/sounds/effects/head_bunp.mp3` |
| `stun` | `assets/sounds/effects/head_bunp.mp3` |

Звук запускается в момент появления эффекта. Для `net` и `dizzy` отдельные звуки пока не заданы.
