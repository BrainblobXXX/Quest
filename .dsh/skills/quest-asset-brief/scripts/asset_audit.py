#!/usr/bin/env python3
"""Collect asset references from a Core package and compare them with files."""
from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path
from typing import Any

import yaml

REF_KEYS = {
    "image", "icon", "background", "portrait", "asset", "cover", "src", "opened",
    "idle", "draw", "release", "frames", "animations", "default", "defaultTracks", "tracks",
}
ASSET_CONTAINER_KEYS = {"draw", "release", "frames", "animations", "defaultTracks", "tracks"}


def string_leaves(value: Any):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for child in value.values():
            yield from string_leaves(child)
    elif isinstance(value, list):
        for child in value:
            yield from string_leaves(child)


def walk(value: Any, path: str = ""):
    if isinstance(value, dict):
        for key, child in value.items():
            child_path = f"{path}.{key}" if path else str(key)
            if key in ASSET_CONTAINER_KEYS:
                for index, leaf in enumerate(string_leaves(child)):
                    yield f"{child_path}[{index}]", leaf
            elif key in REF_KEYS and isinstance(child, str):
                yield child_path, child
            yield from walk(child, child_path)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from walk(child, f"{path}[{index}]")


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit asset references in story.yaml/game.yaml.")
    parser.add_argument("--story", required=True, help="path to story.yaml")
    parser.add_argument("--game", help="path to game.yaml (default: sibling game.yaml)")
    parser.add_argument("--root", help="package root (default: story directory)")
    parser.add_argument("--out", default="asset-audit", help="output directory")
    args = parser.parse_args()
    story_path = Path(args.story).expanduser().resolve()
    root = Path(args.root).expanduser().resolve() if args.root else story_path.parent
    game_path = Path(args.game).expanduser().resolve() if args.game else story_path.with_name("game.yaml")
    story = yaml.safe_load(story_path.read_text(encoding="utf-8")) or {}
    game = yaml.safe_load(game_path.read_text(encoding="utf-8")) if game_path.is_file() else {}

    refs: list[dict[str, str]] = []
    for source_name, document in (("story.yaml", story), ("game.yaml", game)):
        for key_path, value in walk(document):
            if not isinstance(value, str) or not value or value.startswith(("http://", "https://", "data:", "grid:")):
                continue
            refs.append({"source": source_name, "path": key_path, "value": value})

    missing: list[dict[str, str]] = []
    by_asset: dict[str, list[str]] = defaultdict(list)
    for ref in refs:
        value = ref["value"].replace("\\", "/")
        if value.startswith("/"):
            continue
        by_asset[value].append(f"{ref['source']}:{ref['path']}")
        if not (root / value).is_file():
            missing.append(ref)

    assets_dir = root / "assets"
    existing = sorted(
        str(path.relative_to(root)).replace("\\", "/")
        for path in assets_dir.rglob("*") if path.is_file()
    ) if assets_dir.is_dir() else []
    referenced = set(by_asset)
    unused = [path for path in existing if path not in referenced]

    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    payload = {
        "story": str(story_path),
        "game": str(game_path) if game_path.is_file() else None,
        "root": str(root),
        "references": refs,
        "missing": missing,
        "assets_on_disk": len(existing),
        "unused": unused,
    }
    (out / "asset-audit.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        f"# Asset audit: {story.get('title') or story_path.stem}",
        "",
        f"- Ссылок на ассеты: **{len(refs)}**",
        f"- Уникальных путей: **{len(by_asset)}**",
        f"- Файлов в `assets/`: **{len(existing)}**",
        f"- Отсутствующих файлов: **{len(missing)}**",
        f"- Файлов без найденных ссылок: **{len(unused)}**",
        "",
        "## Отсутствующие файлы",
        "",
    ]
    lines += [f"- `{x['value']}` — `{x['source']}:{x['path']}`" for x in missing] or ["Нет."]
    lines += ["", "## Файлы без ссылок (проверить, не старые ли)", ""]
    lines += [f"- `{x}`" for x in unused[:100]] or ["Нет."]
    if len(unused) > 100:
        lines.append(f"... ещё {len(unused) - 100}.")
    lines += ["", "Полные ссылки: `asset-audit.json`.", ""]
    (out / "asset-audit.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({
        "out": str(out),
        "references": len(refs),
        "missing": len(missing),
        "unused": len(unused),
        "report": str(out / "asset-audit.md"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
