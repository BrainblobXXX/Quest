#!/usr/bin/env python3
"""Make a paper-frame vignette transparent using a reference alpha silhouette.

The Steel Rat location illustrations share a torn-paper border. A reference
alpha mask (for example from an already cleaned image) gives the frame shape;
the script scales that silhouette inward to remove the paper border, then
thresholds and feathers the edge.

This is intentionally independent of the image colors: beige stone and paper
can be nearly identical, so a color flood would eat into the illustration.
"""
from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageFilter


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--reference', required=True, help='reference PNG with an alpha silhouette')
    parser.add_argument('--scale', type=float, default=0.94, help='visible-area scale, 0.0–1.0')
    parser.add_argument('--threshold', type=int, default=128, help='alpha threshold 0–255')
    parser.add_argument('--feather', type=float, default=1.5, help='gaussian blur radius')
    parser.add_argument('--allow-overwrite', action='store_true')
    args = parser.parse_args()

    source = Path(args.input)
    out = Path(args.out)
    if not source.exists():
        raise SystemExit(f'input not found: {source}')
    if source.resolve() == out.resolve() and not args.allow_overwrite:
        raise SystemExit('refusing to overwrite the source; use --allow-overwrite or another --out')
    if not 0 < args.scale <= 1:
        raise SystemExit('--scale must be in (0, 1]')

    image = Image.open(source).convert('RGBA')
    w, h = image.size
    reference = Image.open(args.reference).convert('RGBA').getchannel('A')
    reference = reference.resize((w, h), Image.Resampling.LANCZOS)
    nw, nh = max(1, int(w * args.scale)), max(1, int(h * args.scale))
    scaled = reference.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('L', (w, h), 0)
    canvas.paste(scaled, ((w - nw) // 2, (h - nh) // 2))
    threshold = max(0, min(255, args.threshold))
    binary = canvas.point(lambda value: 255 if value >= threshold else 0)
    alpha = binary.filter(ImageFilter.GaussianBlur(max(0, args.feather)))
    image.putalpha(alpha)
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out, 'PNG')
    print(f'{out}: paper vignette removed (scale {args.scale}, threshold {threshold})')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
