#!/usr/bin/env python3
"""Convert all raster assets under games/ to WebP.

Usage:
  python3 scripts/convert-assets-webp.py --dry-run
  python3 scripts/convert-assets-webp.py --quality 82
  python3 scripts/convert-assets-webp.py --quality 82 --delete-originals

The script keeps original files unless --delete-originals is passed.
Existing .webp files are left untouched.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
GAMES = ROOT / "games"
EXTENSIONS = {".png", ".jpg", ".jpeg"}


def targets() -> list[Path]:
    """Return one source per output stem; prefer png over jpg on collisions."""
    groups: dict[Path, list[Path]] = {}
    for path in GAMES.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in EXTENSIONS:
            continue
        groups.setdefault(path.with_suffix(""), []).append(path)
    result: list[Path] = []
    for stem, files in groups.items():
        if stem.with_suffix(".webp").exists():
            continue
        preferred = next((item for item in files if item.suffix.lower() == ".png"), files[0])
        result.append(preferred)
    return sorted(result)


def convert_one(item: tuple[str, int, bool]) -> tuple[str, int, int, str | None]:
    source_str, quality, delete_originals = item
    source = Path(source_str)
    target = source.with_suffix(".webp")
    old_size = source.stat().st_size if source.exists() else 0
    try:
        with Image.open(source) as image:
            image = ImageOps.exif_transpose(image)
            if image.mode not in ("RGB", "RGBA"):
                image = image.convert("RGBA" if "A" in image.getbands() or image.mode == "P" else "RGB")
            if image.mode == "RGBA" and image.getextrema()[3][0] == 255:
                image = image.convert("RGB")
            image.save(target, "WEBP", quality=quality, method=6, optimize=True)
        if delete_originals:
            for candidate in source.parent.glob(source.stem + ".*"):
                if candidate.suffix.lower() in EXTENSIONS:
                    candidate.unlink()
        return str(source.relative_to(ROOT)), old_size, target.stat().st_size, None
    except Exception as exc:  # noqa: BLE001
        return str(source.relative_to(ROOT)), old_size, 0, str(exc)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--quality", type=int, default=82)
    parser.add_argument("--delete-originals", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()

    files = targets()
    if args.dry_run:
        print(f"Will convert: {len(files)} images")
        for item in files[:30]:
            print(" ", item.relative_to(ROOT))
        if len(files) > 30:
            print(f"  ... and {len(files) - 30} more")
        return 0

    before = 0
    after = 0
    errors = 0
    jobs = [(str(item), args.quality, args.delete_originals) for item in files]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(convert_one, job) for job in jobs]
        for index, future in enumerate(as_completed(futures), 1):
            name, old_size, new_size, error = future.result()
            if error:
                errors += 1
                print(f"ERROR {name}: {error}")
            else:
                before += old_size
                after += new_size
                if index % 50 == 0 or index == len(jobs):
                    print(f"[{index}/{len(jobs)}] {before / 1048576:.1f} MB → {after / 1048576:.1f} MB")
    print(f"Converted: {len(files) - errors}, errors: {errors}")
    print(f"Size: {before / 1048576:.1f} MB → {after / 1048576:.1f} MB")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
