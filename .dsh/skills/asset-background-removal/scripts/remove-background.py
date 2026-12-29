#!/usr/bin/env python3
"""Remove a flat or border-connected background from an image.

Modes:
  auto       preserve existing transparency, otherwise use color-key
  color-key  remove pixels connected to the border and close to --color/tolerance
  rembg      use the optional local rembg model (no external API)

Examples:
  python3 remove-background.py --input art.png --out art-transparent.png
  python3 remove-background.py --input art.png --out art.png.transparent.png --color '#ffffff' --tolerance 28
  python3 remove-background.py --input art.png --out art.png --mode rembg
"""
from __future__ import annotations

import argparse
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image


def parse_hex_color(value: str) -> tuple[int, int, int]:
    raw = value.strip().lstrip('#')
    if len(raw) == 3:
        raw = ''.join(part * 2 for part in raw)
    if len(raw) != 6:
        raise SystemExit(f'invalid color: {value!r}; use #rrggbb')
    return tuple(int(raw[i:i + 2], 16) for i in (0, 2, 4))


def estimate_background(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    border = np.concatenate([
        rgb[0, :, :],
        rgb[h - 1, :, :],
        rgb[:, 0, :],
        rgb[:, w - 1, :],
    ], axis=0)
    return np.median(border, axis=0).astype(np.uint8)


def color_key_mask(rgb: np.ndarray, background: np.ndarray, tolerance: int) -> np.ndarray:
    delta = np.max(np.abs(rgb.astype(np.int16) - background.astype(np.int16)), axis=2)
    candidate = delta <= tolerance
    h, w = candidate.shape
    connected = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        if candidate[y, x] and not connected[y, x]:
            connected[y, x] = True
            queue.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while queue:
        x, y = queue.popleft()
        if x > 0:
            seed(x - 1, y)
        if x + 1 < w:
            seed(x + 1, y)
        if y > 0:
            seed(x, y - 1)
        if y + 1 < h:
            seed(x, y + 1)
    return connected


def remove_rembg(image: Image.Image, out: Path) -> None:
    try:
        from rembg import remove  # type: ignore
    except Exception as exc:  # noqa: BLE001
        raise SystemExit(
            'rembg is not installed. Install it locally, e.g. '
            '`pip install "rembg[cpu]"` (first run downloads a model), '
            'or use --mode color-key.'
        ) from exc
    result = remove(image)
    out.parent.mkdir(parents=True, exist_ok=True)
    result.save(out, 'PNG')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--input', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--mode', choices=['auto', 'color-key', 'rembg'], default='auto')
    parser.add_argument('--color', help='background color as #rrggbb; default: median of image border')
    parser.add_argument('--tolerance', type=int, default=24, help='per-channel tolerance (0-255)')
    args = parser.parse_args()

    source = Path(args.input)
    out = Path(args.out)
    if not source.exists():
        raise SystemExit(f'input not found: {source}')
    image = Image.open(source)
    mode = args.mode

    if mode == 'rembg':
        remove_rembg(image.convert('RGBA'), out)
        print(f'{out}: rembg')
        return 0

    has_alpha = 'A' in image.getbands() and image.getchannel('A').getextrema()[0] < 255
    if mode == 'auto' and has_alpha:
        out.parent.mkdir(parents=True, exist_ok=True)
        image.convert('RGBA').save(out, 'PNG')
        print(f'{out}: existing alpha preserved')
        return 0

    rgba = image.convert('RGBA')
    rgb = np.asarray(rgba.convert('RGB'))
    background = np.array(parse_hex_color(args.color), dtype=np.uint8) if args.color else estimate_background(rgb)
    mask = color_key_mask(rgb, background, max(0, min(255, args.tolerance)))
    alpha = np.asarray(rgba.getchannel('A')).copy()
    alpha[mask] = 0
    rgba.putalpha(Image.fromarray(alpha, mode='L'))
    out.parent.mkdir(parents=True, exist_ok=True)
    rgba.save(out, 'PNG')
    removed = int(mask.sum())
    print(f'{out}: color-key removed {removed} pixels (bg ~ #{background[0]:02x}{background[1]:02x}{background[2]:02x}, tolerance {args.tolerance})')
    return 0


if __name__ == '__main__':
    sys.exit(main())
