#!/usr/bin/env python3
"""Готовит анимации бойцов «Стальной крысы» из pic_v2/steelrat/fighting.

Кадры исходников плотно обрезаны по персонажу и имеют разный размер, поэтому
для каждой группы используется один общий масштаб, общий низ (пол) и
центрирование по силуэту. На выходе — WebP-кадры 512×512 и JSON для SpriteView.
"""
from __future__ import annotations

import json
from pathlib import Path
from statistics import median

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = Path('/home/vlad/DeepSeekHome2/pic_v2/steelrat/fighting')
OUT_ROOT = ROOT / 'games/steel-rat/assets/enemies'

CANVAS = 512
BASELINE = 496
MARGIN = 12
TARGET_IDLE_HEIGHT = 420
ALPHA_THRESHOLD = 16

# Исходные папки → id персонажей в пакете.
CHARACTERS = [
    ('player', 'player'),
    ('betsy', 'betsy'),
    ('guard', 'guard'),
    ('harry', 'harry'),
    ('robot', 'robot'),
    ('sly', 'sly'),
    # «Детина-орангутан» / громила-конвоир в сюжете называется grunt.
    ('orang', 'grunt'),
    # «Амбал» — это Верзила из сюжета.
    ('ambal', 'bruiser'),
    # «Арбулонг» — это Арбутнот.
    ('arbulong', 'arbutnot'),
]


def frame_number(path: Path) -> int:
    return int(path.stem.split('_')[1])


def clean_frame(source: str, number: int, image: Image.Image) -> Image.Image:
    """Убирает известный артефакт: в harry/sprite_19 два тела рядом."""
    if source == 'harry' and number == 19:
        return image.crop((0, 0, image.width // 2, image.height))
    return image


def content_box(image: Image.Image) -> tuple[int, int, int, int] | None:
    alpha = np.asarray(image.getchannel('A'))
    ys, xs = np.where(alpha > ALPHA_THRESHOLD)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def states_for(source: str) -> dict[str, list[int]]:
    all_frames = sorted(frame_number(path) for path in (SRC / source).glob('sprite_*.png'))
    if source == 'harry':
        # У Гарри смерть заканчивается на 19-м кадре, а 20-й уже начало блока.
        death = [n for n in all_frames if 11 <= n <= 19]
        block = [n for n in all_frames if 20 <= n <= 25]
    else:
        death = [n for n in all_frames if 11 <= n <= 20]
        block = [n for n in all_frames if 21 <= n <= 25]
    return {
        'passive': [n for n in all_frames if 1 <= n <= 6],
        'attack': [n for n in all_frames if 7 <= n <= 10],
        'death': death,
        'block': block,
    }


def build_character(source: str, target_id: str) -> None:
    source_dir = SRC / source
    paths = sorted(source_dir.glob('sprite_*.png'), key=frame_number)
    if not paths:
        raise SystemExit(f'no frames: {source_dir}')

    frames: dict[int, Image.Image] = {}
    boxes: dict[int, tuple[int, int, int, int]] = {}
    for path in paths:
        number = frame_number(path)
        image = Image.open(path).convert('RGBA')
        image = clean_frame(source, number, image)
        box = content_box(image)
        if box is None:
            raise SystemExit(f'empty frame: {path}')
        frames[number] = image
        boxes[number] = box

    state_numbers = states_for(source)
    all_numbers = sorted(frames)
    idle_numbers = state_numbers['passive']
    idle_heights = [boxes[n][3] - boxes[n][1] for n in idle_numbers]
    max_width = max(box[2] - box[0] for box in boxes.values())
    max_height = max(box[3] - box[1] for box in boxes.values())

    scale = min(
        TARGET_IDLE_HEIGHT / max(1.0, median(idle_heights)),
        (CANVAS - 2 * MARGIN) / max(1, max_width),
        (BASELINE - MARGIN) / max(1, max_height),
    )

    out_dir = OUT_ROOT / target_id
    out_dir.mkdir(parents=True, exist_ok=True)
    animations: dict[str, list[str]] = {}
    for state, numbers in state_numbers.items():
        files: list[str] = []
        for index, number in enumerate(numbers, 1):
            image = frames[number]
            if abs(scale - 1.0) > 0.001:
                image = image.resize(
                    (max(1, round(image.width * scale)), max(1, round(image.height * scale))),
                    Image.Resampling.LANCZOS,
                )
            box = content_box(image)
            if box is None:
                continue
            left, top, right, bottom = box
            canvas = Image.new('RGBA', (CANVAS, CANVAS), (0, 0, 0, 0))
            x = round(CANVAS / 2 - (left + right) / 2)
            y = BASELINE - bottom
            canvas.alpha_composite(image, (x, y))
            filename = f'{state}_{index}.webp'
            canvas.save(out_dir / filename, 'WEBP', quality=84, method=4, alpha_quality=100)
            files.append(filename)
        animations[state] = files

    # Статичный кадр для портретов/превью и для состояния static.
    animations['static'] = [animations['passive'][0]]

    manifest = {
        'source': f'pic_v2/steelrat/fighting/{source}',
        'canvas': [CANVAS, CANVAS],
        'animations': animations,
    }
    (out_dir / f'{target_id}.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    print(
        f'{source:9} -> {target_id:8} frames={len(all_numbers):2} '
        f'scale={scale:.3f} height={round(median(idle_heights) * scale)}px '
        f'states={",".join(f"{k}:{len(v)}" for k, v in animations.items() if k != "static")}'
    )


def main() -> None:
    for source, target_id in CHARACTERS:
        build_character(source, target_id)


if __name__ == '__main__':
    main()
