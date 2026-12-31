#!/usr/bin/env python3
"""Audit soundtrack zones: tracks exist and activity/scene/phase routes are explicit."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import yaml


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit soundtrack zones in game.yaml.")
    parser.add_argument("--game", required=True, help="path to game.yaml")
    parser.add_argument("--story", help="optional story.yaml for activity inventory")
    parser.add_argument("--root", help="package root (default: game.yaml directory)")
    parser.add_argument("--out", default="soundtrack-audit", help="output directory")
    args = parser.parse_args()
    game_path = Path(args.game).expanduser().resolve()
    root = Path(args.root).expanduser().resolve() if args.root else game_path.parent
    game = yaml.safe_load(game_path.read_text(encoding="utf-8")) or {}
    soundtrack = ((game.get("plugins") or {}).get("soundtrack") or {}) if isinstance(game.get("plugins"), dict) else {}
    zones = soundtrack.get("zones") or []
    activities = set()
    if args.story:
        story = yaml.safe_load(Path(args.story).expanduser().resolve().read_text(encoding="utf-8")) or {}
        for scene in (story.get("scenes") or {}).values():
            activity_type = (scene.get("activity") or {}).get("type") if isinstance(scene, dict) else None
            if activity_type:
                activities.add(activity_type)

    def exists(path) -> bool:
        if not isinstance(path, str) or path.startswith(("http://", "https://", "data:")):
            return True
        return (root / path.replace("\\", "/")).is_file()

    rows = []
    missing = []
    for index, zone in enumerate(zones):
        if not isinstance(zone, dict):
            continue
        rows.append({
            "index": index,
            "id": zone.get("id"),
            "src": zone.get("src"),
            "tracks": zone.get("tracks") or [],
            "scenes": zone.get("scenes") or [],
            "activities": zone.get("activities") or [],
            "phases": zone.get("phases") or [],
        })
        for path in [zone.get("src"), *(zone.get("tracks") or [])]:
            if path and not exists(path):
                missing.append({"zone": zone.get("id"), "path": path})
    default_tracks = soundtrack.get("defaultTracks") or []
    default_src = soundtrack.get("default")
    for path in [default_src, *default_tracks]:
        if path and not exists(path):
            missing.append({"zone": "default", "path": path})

    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    payload = {
        "game": str(game_path),
        "root": str(root),
        "zones": rows,
        "default": default_src,
        "defaultTracks": default_tracks,
        "missing": missing,
        "story_activities": sorted(activities),
    }
    (out / "soundtrack-audit.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        f"# Soundtrack audit: {game.get('title') or game_path.stem}",
        "",
        f"- Зон: **{len(rows)}**",
        f"- Треков по умолчанию: **{len(default_tracks)}**",
        f"- Отсутствующих файлов: **{len(missing)}**",
        "",
        "## Зоны",
        "",
        "| Зона | Условие | Трек |",
        "|---|---|---|",
    ]
    for zone in rows:
        conditions = []
        if zone["scenes"]:
            conditions.append("scenes: " + ", ".join(zone["scenes"]))
        if zone["activities"]:
            conditions.append("activities: " + ", ".join(zone["activities"]))
        if zone["phases"]:
            conditions.append("phases: " + ", ".join(zone["phases"]))
        if zone["tracks"]:
            conditions.append("tracks: " + str(len(zone["tracks"])))
        lines.append(f"| `{zone['id'] or zone['index']}` | {'; '.join(conditions) or '—'} | `{zone['src'] or '—'}` |")
    lines += ["", "## Отсутствующие файлы", ""]
    lines += [f"- зона `{x['zone']}`: `{x['path']}`" for x in missing] or ["Нет."]
    if activities:
        unzoned = sorted(activities - {a for zone in rows for a in zone["activities"]})
        lines += ["", "## Активности без явной зоны", ""]
        lines += [f"- `{x}`" for x in unzoned] or ["Нет."]
    lines += ["", "Полные данные: `soundtrack-audit.json`.", ""]
    (out / "soundtrack-audit.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({
        "out": str(out),
        "zones": len(rows),
        "missing": len(missing),
        "report": str(out / "soundtrack-audit.md"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
