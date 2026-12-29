#!/usr/bin/env python3
"""Готовит анимации бойцов «Стальной крысы» из pic_v2/steelrat/fighting.

Исходные кадры плотно обрезаны по персонажу и имеют разный размер. Для всех
бойцов используется один общий масштаб (чтобы сохранить их относительные
размеры), общий низ (пол) и центрирование по силуэту. Отдельные кадры, которые
смотрят в противоположную сторону, зеркалятся явным списком HFLIP_FRAMES.
На выходе — WebP-кадры 512×512 и JSON для SpriteView.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from statistics import median

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = Path('/home/vlad/DeepSeekHome2/pic_v2/steelrat/fighting')
OUT_ROOT = ROOT / 'games/steel-rat/assets/enemies'
WEAPON_SRC = Path('/home/vlad/DeepSeekHome2/pic_v2/steelrat/weapons')
WEAPON_OUT_ROOT = ROOT / 'games/steel-rat/assets/player/actions'
WEAPON_SETS = [
    ('gr', 'grenade'),
    ('mace', 'mace'),
    ('sword', 'sword'),
    ('kn', 'knife'),
    ('stick', 'staff'),
]

CANVAS = 512
BASELINE = 496
MARGIN = 12
# Максимальная idle-высота (у самого высокого бойца) на общем масштабе.
TARGET_MAX_IDLE_HEIGHT = 420
ALPHA_THRESHOLD = 16

# Исходные папки → id персонажей в пакете.
CHARACTERS = [
    ('player', 'player'),
    ('player_armour', 'player_armour'),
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
    ('giant', 'giant'),
    ('lion', 'lion'),
    ('wolf', 'wolf'),
]

# Кадры, которые в исходниках смотрят влево, хотя остальные бойцы — вправо.
# player/sprite_9 — это attack_3: зеркалим его к остальным атакам.
HFLIP_FRAMES: set[tuple[str, int]] = {
    ('player', 9),
    ('player_armour', 9),
}

# Целиком развёрнутые персонажи: исходники Бетси смотрят влево, а для
# левой и правой стороны сцены базовое направление должно быть вправо.
HFLIP_CHARACTERS: set[str] = {
    'betsy',
    'sly',
}

# Индивидуальные поправки к общему масштабу. Новобранец в исходниках заметно
# меньше Бетси; визуально он должен быть примерно её роста (чуть ниже).
CHARACTER_SCALE_MULTIPLIERS: dict[str, float] = {
    'player': 1.22,
    'player_armour': 1.22,
    # Амбал / «Громилы» в таверне — всего на 5% выше Арбутнота.
    'ambal': 1.4272,
    # Орангутан-«Верзила» на арене — примерно на 20% выше Новобранца.
    'orang': 1.46,
    # Лев на арене — тоже примерно на 20% выше Новобранца.
    'lion': 1.4,
    # Волк чуть крупнее исходного варианта (+5%).
    'wolf': 1.05,
    # Волосатый Гарри — размером с бойца с арены (grunt / arena-brute).
    'harry': 1.2954,
    # Робот-стражник — размером с Арбутнота.
    'robot': 1.0728,
    # Гигант — на 10% выше бойца с арены (grunt / arena-brute).
    'giant': 1.6,
}


def frame_number(path: Path) -> int:
    return int(path.stem.split('_')[1])


def clean_frame(source: str, number: int, image: Image.Image) -> Image.Image:
    """Убирает известный артефакт: в harry/sprite_19 два тела рядом."""
    if source == 'harry' and number == 19:
        return image.crop((0, 0, image.width // 2, image.height))
    return image


def apply_orientation(source: str, number: int, image: Image.Image) -> Image.Image:
    """Зеркалит кадры, которые выбиваются из базового направления (вправо)."""
    if source in HFLIP_CHARACTERS or (source, number) in HFLIP_FRAMES:
        return image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return image


def content_box(image: Image.Image) -> tuple[int, int, int, int] | None:
    alpha = np.asarray(image.getchannel('A'))
    ys, xs = np.where(alpha > ALPHA_THRESHOLD)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def states_for(source: str) -> dict[str, list[int]]:
    all_frames = sorted(frame_number(path) for path in (SRC / source).glob('sprite_*.png'))
    # 11–15 — реакция на повреждение (hurt), 16+ — уже падение (death).
    # У Гарри смерть заканчивается на 19-м кадре, у волка — на 18-м.
    hurt = [n for n in all_frames if 11 <= n <= 15]
    if source == 'harry':
        death = [n for n in all_frames if 16 <= n <= 19]
        block = [n for n in all_frames if 20 <= n <= 25]
    elif source == 'wolf':
        death = [n for n in all_frames if 16 <= n <= 18]
        block = [n for n in all_frames if 19 <= n <= 25]
    else:
        death = [n for n in all_frames if 16 <= n <= 20]
        block = [n for n in all_frames if 21 <= n <= 25]
    return {
        # 6-й кадр — переход в атаку: он заметно меньше idle-серии и не должен
        # попадать в зацикленную passive-анимацию.
        'passive': [n for n in all_frames if 1 <= n <= 5],
        'attack': [n for n in all_frames if 7 <= n <= 10],
        'hurt': hurt,
        'death': death,
        'block': block,
    }


def load_frames(source: str) -> tuple[dict[int, Image.Image], dict[int, tuple[int, int, int, int]]]:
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
        image = apply_orientation(source, number, image)
        box = content_box(image)
        if box is None:
            raise SystemExit(f'empty frame: {path}')
        frames[number] = image
        boxes[number] = box
    return frames, boxes


def compute_global_scale() -> float:
    """Единый масштаб для всех бойцов: сохраняет размеры относительно друг друга."""
    max_width = 0
    max_height = 0
    max_idle_height = 0.0
    for source, _ in CHARACTERS:
        _, boxes = load_frames(source)
        state_numbers = states_for(source)
        idle_heights = [boxes[n][3] - boxes[n][1] for n in state_numbers['passive']]
        max_idle_height = max(max_idle_height, median(idle_heights))
        max_width = max(max_width, max(box[2] - box[0] for box in boxes.values()))
        max_height = max(max_height, max(box[3] - box[1] for box in boxes.values()))
    return min(
        TARGET_MAX_IDLE_HEIGHT / max(1.0, max_idle_height),
        (CANVAS - 2 * MARGIN) / max(1, max_width),
        (BASELINE - MARGIN) / max(1, max_height),
    )


def build_character(source: str, target_id: str, scale: float) -> None:
    scale *= CHARACTER_SCALE_MULTIPLIERS.get(source, 1.0)
    frames, boxes = load_frames(source)
    state_numbers = states_for(source)
    all_numbers = sorted(frames)
    idle_heights = [boxes[n][3] - boxes[n][1] for n in state_numbers['passive']]
    idle_height = round(median(idle_heights) * scale)
    margin = 4 if source == 'giant' else MARGIN

    out_dir = OUT_ROOT / target_id
    out_dir.mkdir(parents=True, exist_ok=True)
    animations: dict[str, list[str]] = {}
    hflipped: list[str] = []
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
            if x + left < margin or x + right > CANVAS - margin or y + top < margin or y + bottom > BASELINE:
                raise SystemExit(
                    f'{source}/{state}_{index}: frame clipped at common scale '
                    f'({x + left},{y + top},{x + right},{y + bottom})',
                )
            canvas.alpha_composite(image, (x, y))
            filename = f'{state}_{index}.webp'
            canvas.save(out_dir / filename, 'WEBP', quality=84, method=4, alpha_quality=100)
            files.append(filename)
            if source in HFLIP_CHARACTERS or (source, number) in HFLIP_FRAMES:
                hflipped.append(filename)
        animations[state] = files

    # Статичный кадр для портретов/превью и для состояния static.
    animations['static'] = [animations['passive'][0]]

    expected = {name for files in animations.values() for name in files}
    for stale in out_dir.glob('*.webp'):
        if stale.name not in expected:
            stale.unlink()

    manifest = {
        'source': f'pic_v2/steelrat/fighting/{source}',
        'canvas': [CANVAS, CANVAS],
        'animations': animations,
        'idleHeight': idle_height,
        'scale': round(scale, 4),
        **({'hflipped': hflipped} if hflipped else {}),
    }
    (out_dir / f'{target_id}.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    print(
        f'{source:9} -> {target_id:8} frames={len(all_numbers):2} '
        f'scale={scale:.3f} idleHeight={idle_height}px '
        f'states={",".join(f"{k}:{len(v)}" for k, v in animations.items() if k != "static")}'
        f'{" hflip=" + ",".join(hflipped) if hflipped else ""}',
    )


def weapon_frame_number(path: Path) -> int:
    match = re.search(r'(\d+)$', path.stem)
    if not match:
        raise SystemExit(f'cannot read weapon frame number: {path}')
    return int(match.group(1))


def build_weapon_actions(scale: float) -> None:
    """Анимации использования предметов/оружия в руках обычного игрока."""
    WEAPON_OUT_ROOT.mkdir(parents=True, exist_ok=True)
    animations: dict[str, list[str]] = {}
    frame_heights: dict[str, list[int]] = {}
    total_frames = 0
    for prefix, name in WEAPON_SETS:
        paths = sorted(WEAPON_SRC.glob(f'{prefix}*.png'), key=weapon_frame_number)
        if not paths:
            raise SystemExit(f'no weapon frames: {prefix}')
        source_images = [Image.open(path).convert('RGBA') for path in paths]
        heights = []
        for image in source_images:
            box = content_box(image)
            heights.append(0 if box is None else box[3] - box[1])
        median_height = median(heights)
        reference_height = median([height for height in heights if height >= median_height * 0.65])
        files: list[str] = []
        output_heights: list[int] = []
        for index, (path, image) in enumerate(zip(paths, source_images), 1):
            box = content_box(image)
            if box is None:
                raise SystemExit(f'empty weapon frame: {path}')
            frame_height = box[3] - box[1]
            # В исходниках последние кадры посоха и гранаты нарисованы заметно
            # меньшего размера. Подтягиваем их к масштабу остальных кадров серии.
            if frame_height < reference_height * 0.65:
                factor = reference_height / frame_height
                image = image.resize(
                    (max(1, round(image.width * factor)), max(1, round(image.height * factor))),
                    Image.Resampling.LANCZOS,
                )
            if abs(scale - 1.0) > 0.001:
                image = image.resize(
                    (max(1, round(image.width * scale)), max(1, round(image.height * scale))),
                    Image.Resampling.LANCZOS,
                )
            box = content_box(image)
            if box is None:
                raise SystemExit(f'empty weapon frame: {path}')
            left, top, right, bottom = box
            canvas = Image.new('RGBA', (CANVAS, CANVAS), (0, 0, 0, 0))
            x = round(CANVAS / 2 - (left + right) / 2)
            y = BASELINE - bottom
            if x + left < margin or x + right > CANVAS - margin or y + top < margin or y + bottom > BASELINE:
                raise SystemExit(
                    f'{path.name}: frame clipped at player scale '
                    f'({x + left},{y + top},{x + right},{y + bottom})',
                )
            canvas.alpha_composite(image, (x, y))
            output_box = content_box(canvas)
            output_heights.append(0 if output_box is None else output_box[3] - output_box[1])
            filename = f'{name}_{index}.webp'
            canvas.save(WEAPON_OUT_ROOT / filename, 'WEBP', quality=84, method=4, alpha_quality=100)
            files.append(filename)
            total_frames += 1
        animations[name] = files
        frame_heights[name] = output_heights

    expected = {name for files in animations.values() for name in files}
    for stale in WEAPON_OUT_ROOT.glob('*.webp'):
        if stale.name not in expected:
            stale.unlink()
    manifest = {
        'source': 'pic_v2/steelrat/weapons',
        'canvas': [CANVAS, CANVAS],
        'scale': round(scale, 4),
        'animations': animations,
        'frameHeights': frame_heights,
    }
    (WEAPON_OUT_ROOT / 'actions.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    print(
        f'weapons  -> actions   frames={total_frames:2} '
        f'scale={scale:.3f} '
        f'animations={",".join(f"{name}:{len(files)}" for name, files in animations.items())}'
    )


def main() -> None:
    scale = compute_global_scale()
    print(f'global scale={scale:.4f}')
    for source, target_id in CHARACTERS:
        build_character(source, target_id, scale)
    build_weapon_actions(scale * CHARACTER_SCALE_MULTIPLIERS['player'])


if __name__ == '__main__':
    main()
