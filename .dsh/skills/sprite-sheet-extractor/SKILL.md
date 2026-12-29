---
name: sprite-sheet-extractor
description: Use when slicing a sprite sheet or atlas with a transparent background into individual PNG sprites, for game characters, animation frames, enemies, items, UI sprites, or reusable asset packs. Runs the bundled Sprite Extractor browser tool headlessly through Playwright, with alpha threshold, minimum size, and shape/bounding-box controls.
---

# Sprite Sheet Extractor

Use this skill to cut a transparent-background sprite sheet into separate PNG files.
The bundled tool is a browser app (`Sprite Extractor`); the helper script drives it
with Playwright, so no manual browser work is needed.

## Quick start

Run from the workspace root:

```bash
node .dsh/skills/sprite-sheet-extractor/scripts/extract-sprites.mjs \
  --input path/to/sheet.png \
  --out extracted/
```

Options:

- `--alpha 10` — alpha threshold in percent (0–100). Pixels with alpha below the threshold are treated as background.
- `--min 30` — minimum sprite size in pixels for both width and height.
- `--mode shape` — shape-aware extraction (default). Use `--mode bounding-box` to extract rectangular bounds instead.

The script prints a JSON report and writes `sprite_1.png`, `sprite_2.png`, ... into
the output directory. It fails if no sprites are found.

## Choosing settings

- Start with the defaults (`alpha 10`, `min 30`, `shape`).
- Raise `--alpha` if faint fringe/background pixels are being included.
- Raise `--min` to ignore dust, small fragments, or separate decorative details.
- Use `--mode bounding-box` when a sprite's transparent holes must remain filled
  or when you need a rectangular sprite; otherwise prefer `shape`.
- The tool segments connected components. Sprites must be separated by at least
  one transparent pixel. Sheets with touching sprites or a fixed grid need to be
  split first (or use a grid-cutting script).
- It is designed for transparent-background sheets. Opaque images use the tool's
  color-key mode and usually need manual background removal first.

## Inspect and integrate

After extraction:

1. Check the count and dimensions of the PNG files.
2. Visually inspect sprites for merged pieces or clipped edges.
3. Rename files to the target convention.
4. If the project needs WebP, convert the final PNGs after extraction; do not
   discard the original sheet unless the user asks.

## Files

- `assets/sprite-extractor.html` — bundled browser tool. It can also be opened
  directly in a browser for manual settings/preview.
- `assets/jszip.min.js` — vendored dependency for the tool's ZIP download.
- `scripts/extract-sprites.mjs` — Playwright helper used by the commands above.

The helper blocks external CDN requests, so extraction works offline. The original
tool's CDN-based visual styling is not required for extraction.
