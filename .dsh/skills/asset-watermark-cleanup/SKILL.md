---
name: asset-watermark-cleanup
description: Use when cleaning a corner watermark or another marked region from an image you are authorized to modify. Supports deterministic crop and local inpainting (LaMa preferred, OpenCV fallback) while preserving the original file.
---

# Asset watermark cleanup

Use this skill to remove a watermark or unwanted drawn mark from an image. The
tool works locally; no external API is used. Only process images that you own or
whose license permits this modification.

## Qwen watermark preset (the common case)

Qwen puts a semi-transparent logo + “Qwen” text in the bottom-right corner. Its
standard position is a rectangle starting at about **87.5% of width and 91% of
height**, sized about **12% × 7.5%** of the image. The `qwen` preset applies this
relative mask automatically, so images of different widths (for example 2752,
2720 or 1024 px) are handled without manual coordinates.

Single image:

```bash
python3 .dsh/skills/asset-watermark-cleanup/scripts/remove-watermark.py \
  --input locations/q220.png --out locations/220.png --preset qwen
```

Batch: process every `q*.png` in a folder, write results next to the originals
without the leading `q`, and skip files that already have an output. The LaMa
model is loaded **once per batch**, which is much faster than launching it for
each image:

```bash
python3 .dsh/skills/asset-watermark-cleanup/scripts/remove-watermark.py \
  --input-dir locations --out-dir locations \
  --preset qwen --strip-q --skip-existing
```

For a standard Qwen watermark this is enough: no manual crop is needed. Verify
one output on a checkerboard, then run the batch. The originals remain intact.

## Other masks

For a non-Qwen watermark or a shifted position, use an explicit rectangle or mask:

```bash
python3 .dsh/skills/asset-watermark-cleanup/scripts/remove-watermark.py \
  --input art.png --out art-clean.png --rect 2410,1400,325,110
```

- `--mode inpaint` — fill the marked area locally (default);
- `--mode crop` — crop the image instead, with `--crop X0,Y0,X1,Y1`;
- `--rect X,Y,W,H` — mark a rectangle to remove; may be repeated;
- `--mask path.png` — use a white-on-black mask where non-zero means remove;
- `--preset qwen` — built-in bottom-right Qwen watermark mask;
- `--input-dir / --out-dir / --pattern` — batch mode;
- `--strip-q` — drop a leading `q` from batch output names;
- `--skip-existing` — skip batch files whose output already exists;
- `--backend auto|lama|opencv` — `auto` tries LaMa then OpenCV;
- `--margin 256` — local context used around the mask for inpainting;
- `--allow-overwrite` — allow writing to the same path as the input.

The script writes PNG and refuses to overwrite the original unless explicitly
allowed. Keep the q-original until the user has compared it with the result.

## Local backends

`auto` first tries the local LaMa model (better texture reconstruction) and then
OpenCV Telea inpainting. The project can keep local dependencies in
`.venv-lama/site-packages` and `.venv-opencv/site-packages`; the script detects
them automatically. The LaMa model is cached in `.torch-cache` on first use.
These directories are gitignored; they are local tooling, not package assets.

If neither is installed, install locally without an external API. Example for
CPU LaMa:

```bash
mkdir -p .venv-lama/site-packages .venv-opencv/site-packages
python3 -m pip install --target .venv-lama/site-packages \
  --index-url https://download.pytorch.org/whl/cpu torch torchvision
python3 -m pip install --target .venv-lama/site-packages --no-deps \
  simple-lama-inpainting==0.1.2
python3 -m pip install --target .venv-opencv/site-packages opencv-python-headless
```

A mask should cover the watermark plus a few pixels of its halo. For non-standard
watermarks verify the region first and keep a margin around nearby important
details. Use `--mode crop` only when the marked corner can be discarded; crop
changes the image dimensions. LaMa inpainting only changes pixels inside the
mask; outside the mask the original is preserved.

## Legal note

Watermark removal is only appropriate when you have the rights or the source
license permits it. When in doubt, use a clean export or regenerate the asset.

## Files

- `scripts/remove-watermark.py` — local LaMa/OpenCV inpainting and crop helper.
