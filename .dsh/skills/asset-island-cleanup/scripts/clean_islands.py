#!/usr/bin/env python3
"""Detect and optionally remove disconnected alpha islands from a sprite frame.

The largest alpha-connected component is treated as the main sprite. Other
components are listed with bbox/area; removal is explicit (indices or bbox), so
intentional droplets and particles are not silently deleted.
"""
from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image


def components(alpha: np.ndarray, threshold: int):
    mask = alpha > threshold
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    found = []
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or seen[y, x]:
                continue
            q = deque([(y, x)])
            seen[y, x] = True
            pixels = []
            while q:
                cy, cx = q.popleft()
                pixels.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            ys = [p[0] for p in pixels]
            xs = [p[1] for p in pixels]
            found.append({
                "pixels": pixels,
                "area": len(pixels),
                "bbox": [min(xs), min(ys), max(xs) + 1, max(ys) + 1],
            })
    found.sort(key=lambda item: item["area"], reverse=True)
    return found


def main() -> None:
    parser = argparse.ArgumentParser(description="Inspect/remove disconnected alpha islands in a sprite frame.")
    parser.add_argument("--input", required=True, help="source frame (PNG/WebP)")
    parser.add_argument("--out", help="output frame (required with --apply)")
    parser.add_argument("--alpha", type=int, default=16, help="alpha threshold (default 16)")
    parser.add_argument("--min-area", type=int, default=48, help="ignore islands below this area in the report")
    parser.add_argument("--remove-index", default="", help="comma-separated island indices to remove (1 = first island)")
    parser.add_argument("--remove-bbox", action="append", default=[], help="x0,y0,x1,y1 region to erase")
    parser.add_argument("--apply", action="store_true", help="write changes to --out")
    args = parser.parse_args()

    source = Path(args.input).expanduser().resolve()
    image = Image.open(source).convert("RGBA")
    arr = np.array(image)
    comps = components(arr[:, :, 3], args.alpha)
    if not comps:
        raise SystemExit("no opaque pixels found")
    main_component = comps[0]
    islands = comps[1:]
    report = []
    for index, comp in enumerate(islands, 1):
        if comp["area"] < args.min_area:
            continue
        x0, y0, x1, y1 = comp["bbox"]
        report.append({"index": index, "area": comp["area"], "bbox": comp["bbox"]})
    selected = set()
    for token in filter(None, (part.strip() for part in args.remove_index.split(","))):
        try:
            selected.add(int(token))
        except ValueError:
            raise SystemExit(f"bad island index: {token}")
    remove_boxes = []
    for token in args.remove_bbox:
        parts = [int(part) for part in token.split(",")]
        if len(parts) != 4:
            raise SystemExit(f"bad bbox: {token} (expected x0,y0,x1,y1)")
        remove_boxes.append(parts)

    if args.apply:
        if not args.out:
            raise SystemExit("--out is required with --apply")
        for index in selected:
            if index < 1 or index > len(islands):
                raise SystemExit(f"island index out of range: {index}")
            for y, x in islands[index - 1]["pixels"]:
                arr[y, x, 3] = 0
        for x0, y0, x1, y1 in remove_boxes:
            arr[max(0, y0):max(0, y1), max(0, x0):max(0, x1), 3] = 0
        out = Path(args.out).expanduser().resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(arr, "RGBA").save(out, quality=92, method=6)
    result = {
        "input": str(source),
        "main": {"area": main_component["area"], "bbox": main_component["bbox"]},
        "islands": report,
        "removed_indexes": sorted(selected),
        "removed_bboxes": remove_boxes,
        "applied": bool(args.apply),
        "out": str(Path(args.out).expanduser().resolve()) if args.apply and args.out else None,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
