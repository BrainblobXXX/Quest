#!/usr/bin/env python3
"""Remove a watermark from a rectangular mask with a local inpainting model.

Modes:
  inpaint  fill --rect / --mask / --preset areas using local LaMa or OpenCV
  crop     crop a rectangle from the image

Examples:
  python3 remove-watermark.py --input q-art.png --out art.png --preset qwen
  python3 remove-watermark.py --input art.png --out art-crop.png --mode crop --crop 0,0,2000,1400
  python3 remove-watermark.py --input-dir locations --out-dir locations \\
    --preset qwen --strip-q --skip-existing

--preset qwen removes the standard Qwen watermark anchored to the bottom-right
corner. In batch mode the model is loaded once for the whole group. The script
never overwrites the input unless --allow-overwrite is passed.
Only remove watermarks from images you are allowed to modify.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

PROJECT_ROOT = Path(__file__).resolve().parents[4]
for candidate in [
    PROJECT_ROOT / '.venv-lama' / 'site-packages',
    PROJECT_ROOT / '.venv-opencv' / 'site-packages',
]:
    if candidate.is_dir() and str(candidate) not in sys.path:
        sys.path.insert(0, str(candidate))
if (PROJECT_ROOT / '.torch-cache').is_dir():
    os.environ.setdefault('TORCH_HOME', str(PROJECT_ROOT / '.torch-cache'))


def parse_rect(value: str) -> tuple[int, int, int, int]:
    parts = [int(part.strip()) for part in value.split(',')]
    if len(parts) != 4:
        raise argparse.ArgumentTypeError('rect must be X,Y,W,H')
    x, y, w, h = parts
    if w <= 0 or h <= 0:
        raise argparse.ArgumentTypeError('rect width/height must be positive')
    return x, y, w, h


def qwen_rect(width: int, height: int) -> tuple[int, int, int, int]:
    """Standard Qwen watermark: bottom-right, about 12% x 7.5% of the image."""
    return (
        round(width * 0.875),
        round(height * 0.91),
        round(width * 0.12),
        round(height * 0.075),
    )


def expand_box(mask: Image.Image, margin: int, width: int, height: int) -> tuple[int, int, int, int] | None:
    box = mask.getbbox()
    if box is None:
        return None
    x0 = max(0, box[0] - margin)
    y0 = max(0, box[1] - margin)
    x1 = min(width, box[2] + margin)
    y1 = min(height, box[3] + margin)
    return x0, y0, x1, y1


def inpaint_with_crop(image: Image.Image, mask: Image.Image, margin: int, fill) -> Image.Image:
    box = expand_box(mask, margin, image.width, image.height)
    if box is None:
        return image.copy()
    x0, y0, x1, y1 = box
    crop = image.crop(box)
    crop_mask = mask.crop(box)
    filled = fill(crop, crop_mask)
    result = image.copy()
    result.paste(filled, (x0, y0), crop_mask)
    return result


def make_lama_fill():
    import torch  # type: ignore
    if not hasattr(torch.jit, 'load'):
        from torch.jit._serialization import load  # type: ignore
        torch.jit.load = load
    try:
        from simple_lama_inpainting import SimpleLama  # type: ignore
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(
            'LaMa is not installed. Install torch/torchvision (CPU build) and '
            'simple-lama-inpainting locally, or use --backend opencv.'
        ) from exc
    model = SimpleLama()

    def fill(crop: Image.Image, mask: Image.Image) -> Image.Image:
        out = model(crop, mask)
        return out.crop((0, 0, crop.width, crop.height))

    return fill


def make_opencv_fill(radius: int):
    import cv2  # type: ignore

    def fill(crop: Image.Image, mask: Image.Image) -> Image.Image:
        bgr = cv2.cvtColor(np.asarray(crop), cv2.COLOR_RGB2BGR)
        m = np.asarray(mask)
        restored = cv2.inpaint(bgr, m, radius, cv2.INPAINT_TELEA)
        return Image.fromarray(cv2.cvtColor(restored, cv2.COLOR_BGR2RGB))

    return fill


def build_mask(image: Image.Image, rects, mask_path: str | None, preset: str | None) -> Image.Image:
    mask = Image.new('L', image.size, 0)
    draw = ImageDraw.Draw(mask)
    for x, y, w, h in rects:
        draw.rectangle((x, y, x + w - 1, y + h - 1), fill=255)
    if preset == 'qwen':
        draw.rectangle(
            (lambda r: (r[0], r[1], r[0] + r[2] - 1, r[1] + r[3] - 1))(
                qwen_rect(image.width, image.height)
            ),
            fill=255,
        )
    if mask_path:
        mask_image = Image.open(mask_path).convert('L')
        if mask_image.size != image.size:
            raise SystemExit(f'mask size {mask_image.size} != image size {image.size}')
        mask = Image.fromarray(np.maximum(np.asarray(mask), np.asarray(mask_image)), mode='L')
    return mask


def batch_output_name(name: str, strip_q: bool) -> str:
    if strip_q and name.lower().startswith('q'):
        return name[1:]
    return name


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--input', help='single source image')
    parser.add_argument('--out', help='single output image')
    parser.add_argument('--input-dir', help='batch directory; processes --pattern files')
    parser.add_argument('--out-dir', help='batch output directory (default: --input-dir)')
    parser.add_argument('--pattern', default='q*.png', help='batch glob (default: q*.png)')
    parser.add_argument('--strip-q', action='store_true', help='strip a leading q from batch output names')
    parser.add_argument('--skip-existing', action='store_true', help='skip batch files whose output already exists')
    parser.add_argument('--mode', choices=['inpaint', 'crop'], default='inpaint')
    parser.add_argument('--preset', choices=['qwen'], help='built-in watermark mask preset')
    parser.add_argument('--rect', action='append', type=parse_rect, default=[], metavar='X,Y,W,H',
                        help='rectangle to remove; may be repeated')
    parser.add_argument('--mask', help='PNG mask where white/nonzero means remove')
    parser.add_argument('--backend', choices=['auto', 'lama', 'opencv'], default='auto')
    parser.add_argument('--margin', type=int, default=256, help='context margin around the mask')
    parser.add_argument('--radius', type=int, default=5, help='OpenCV inpaint radius')
    parser.add_argument('--crop', type=parse_rect, metavar='X0,Y0,X1,Y1', help='crop rectangle for --mode crop')
    parser.add_argument('--allow-overwrite', action='store_true')
    args = parser.parse_args()

    if args.input_dir:
        if args.mode == 'crop':
            raise SystemExit('--input-dir is not supported with --mode crop')
        input_dir = Path(args.input_dir)
        if not input_dir.is_dir():
            raise SystemExit(f'input directory not found: {input_dir}')
        out_dir = Path(args.out_dir) if args.out_dir else input_dir
        sources = sorted(path for path in input_dir.glob(args.pattern) if path.is_file())
        tasks = []
        skipped = 0
        for source in sources:
            out = out_dir / batch_output_name(source.name, args.strip_q)
            if args.skip_existing and out.exists():
                skipped += 1
                continue
            tasks.append((source, out))
        if not tasks:
            print(f'nothing to process in {input_dir} (pattern {args.pattern})')
            return 0
    else:
        if not args.input or not args.out:
            raise SystemExit('use --input and --out, or --input-dir/--out-dir')
        tasks = [(Path(args.input), Path(args.out))]

    if args.mode == 'crop' and not args.crop:
        raise SystemExit('--mode crop requires --crop X0,Y0,X1,Y1')
    if args.mode == 'inpaint' and not args.preset and not args.rect and not args.mask:
        raise SystemExit('nothing to remove: pass --preset qwen, --rect or --mask')

    fill = None
    used = None
    errors: list[str] = []
    if args.mode == 'inpaint':
        backends = [args.backend] if args.backend != 'auto' else ['lama', 'opencv']
        for backend in backends:
            try:
                fill = make_lama_fill() if backend == 'lama' else make_opencv_fill(args.radius)
                used = backend
                break
            except Exception as exc:  # noqa: BLE001
                errors.append(f'{backend}: {exc}')
        if fill is None:
            raise SystemExit('no inpainting backend available:\n' + '\n'.join(errors))

    if not args.input_dir:
        skipped = 0
    processed = 0
    for source, out in tasks:
        if not source.exists():
            raise SystemExit(f'input not found: {source}')
        if source.resolve() == out.resolve() and not args.allow_overwrite:
            raise SystemExit('refusing to overwrite the source; use --allow-overwrite or another --out')
        image = Image.open(source).convert('RGB')
        if args.mode == 'crop':
            x, y, w, h = args.crop
            result = image.crop((x, y, x + w, y + h))
            out.parent.mkdir(parents=True, exist_ok=True)
            result.save(out, 'PNG')
            print(f'{out}: cropped {x},{y},{w},{h}')
            processed += 1
            continue
        mask = build_mask(image, args.rect, args.mask, args.preset)
        if mask.getbbox() is None:
            raise SystemExit(f'nothing to remove in {source}: pass --preset qwen, --rect or --mask')
        result = inpaint_with_crop(image, mask, max(0, args.margin), fill)
        out.parent.mkdir(parents=True, exist_ok=True)
        result.save(out, 'PNG')
        removed = int(np.asarray(mask).astype(bool).sum())
        print(f'{out}: watermark inpainted with {used} ({removed} masked pixels)')
        processed += 1

    if args.input_dir:
        print(f'batch done: {processed} processed, {skipped} skipped')
    return 0


if __name__ == '__main__':
    sys.exit(main())
