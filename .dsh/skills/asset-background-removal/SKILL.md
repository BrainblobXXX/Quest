---
name: asset-background-removal
description: Use when removing a flat, solid-color, or border-connected background from a sprite, illustration, or asset sheet and producing a transparent PNG, including paper-frame vignettes around Steel Rat location art. Supports fast Pillow/NumPy color-key removal, reference-alpha paper-vignette removal, and optional local rembg models; no external API is used.
---

# Asset background removal

Use this skill when an asset has a plain white/black/colored background (or an
existing alpha channel) and you need a transparent PNG. It is faster and more
predictable than the sprite-sheet cutter for this step; afterward the sheet can
be sliced with `sprite-sheet-extractor`.

## Quick start

From the workspace root:

```bash
python3 .dsh/skills/asset-background-removal/scripts/remove-background.py \
  --input path/to/art.png \
  --out path/to/art-transparent.png
```

Useful options:

- `--mode auto` — preserve existing transparency, otherwise use color-key (default);
- `--mode color-key` — remove the border-connected color close to the background;
- `--mode rembg` — use a local `rembg` model for complex backgrounds;
- `--color '#ffffff'` — explicit background color;
- `--tolerance 24` — per-channel tolerance, 0–255.

If the background color is omitted, the script estimates it from the image border.
The script preserves the original input and writes a PNG with an alpha channel.

## Choosing a mode

- **Flat background / sprite sheet:** `color-key` with the estimated color is
  usually enough. Raise tolerance for gradients or compression noise.
- **Already transparent:** `auto` just preserves the alpha channel.
- **Complex photo-like background:** install `rembg` locally and use `rembg`.
  The model is downloaded on first use; images are not sent to an external API.

The color-key mode removes only pixels connected to the border, so matching
colors inside the subject remain intact. It does not perform soft alpha matting:
edges may need manual cleanup or an AI matting model for difficult material.

## Paper-frame vignettes

For illustrations with a torn-paper border where the paper color resembles stone
or sky, use a reference alpha silhouette instead of a color key. The repository
ships `assets/paper-frame-alpha.png` (derived from an already cleaned location
image); the script scales that silhouette inward, thresholds it, and feathers
the edge. This avoids eating beige parts of the illustration.

```bash
python3 .dsh/skills/asset-background-removal/scripts/remove-paper-vignette.py \
  --input locations/96.png \
  --reference .dsh/skills/asset-background-removal/assets/paper-frame-alpha.png \
  --scale 0.90 --out locations/o96.png
```

Use `--scale` close to `0.94` for thin borders, down to `0.86` when a paper
triangle sits deep in a corner. Inspect the result on a checkerboard; adjust
`--scale` if paper remains or illustration is clipped.

## Files

- `scripts/remove-background.py` — Pillow/NumPy color-key implementation plus optional rembg.
- `scripts/remove-paper-vignette.py` — reference-alpha paper-frame removal.
- `assets/paper-frame-alpha.png` — reusable silhouette for the Steel Rat paper frame.
