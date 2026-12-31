#!/usr/bin/env python3
"""Audit declared items, stats and mechanic references in a Core story.yaml."""
from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import yaml

EFFECT_TYPES = {
    "set_counter", "add_counter", "subtract_counter", "keep_items", "roll_counter",
    "random_counter", "drop_best_weapon", "set_encounter", "add_encounter", "set_item",
    "add_item", "set_flag", "add_clue", "remove_clue", "quest", "time", "log", "goto", "status",
}


def walk(value: Any, path: str = ""):
    if isinstance(value, dict):
        if value.get("type") in EFFECT_TYPES:
            yield path, value
        # Conditions can appear as if / condition blocks.
        if any(key in value for key in ("counter", "item", "flag", "clue", "quest", "visited", "scene", "time", "check")):
            yield path, {"type": "__condition__", **value}
        for key, child in value.items():
            yield from walk(child, f"{path}.{key}")
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from walk(child, f"{path}[{index}]")


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit items/counters/flags/checks referenced by a Core story.")
    parser.add_argument("--story", required=True, help="path to story.yaml")
    parser.add_argument("--out", default="mechanics-audit", help="output directory")
    args = parser.parse_args()
    path = Path(args.story).expanduser().resolve()
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    declared_items = set((data.get("items") or {}).keys())
    declared_stats = set((data.get("stats") or {}).keys())
    scenes = data.get("scenes") or {}

    item_refs: dict[str, list[str]] = defaultdict(list)
    stat_refs: dict[str, list[str]] = defaultdict(list)
    flag_refs: dict[str, list[str]] = defaultdict(list)
    check_refs: list[tuple[str, str]] = []
    effect_counts: Counter[str] = Counter()
    missing_items: set[str] = set()
    missing_stats: set[str] = set()
    scene_mechanics: dict[str, list[dict[str, str]]] = defaultdict(list)

    for scene_id, scene in scenes.items():
        for source_path, entry in walk(scene, f"scenes.{scene_id}"):
            kind = entry.get("type")
            if kind == "__condition__":
                if isinstance(entry.get("item"), dict):
                    ref = entry["item"].get("id")
                    if isinstance(ref, str):
                        item_refs[ref].append(source_path)
                        if ref not in declared_items:
                            missing_items.add(ref)
                if isinstance(entry.get("counter"), dict):
                    ref = entry["counter"].get("id")
                    if isinstance(ref, str):
                        stat_refs[ref].append(source_path)
                        if ref not in declared_stats:
                            missing_stats.add(ref)
                if isinstance(entry.get("flag"), dict):
                    ref = entry["flag"].get("id")
                    if isinstance(ref, str):
                        flag_refs[ref].append(source_path)
                if "check" in entry:
                    check_refs.append((source_path, json.dumps(entry["check"], ensure_ascii=False)))
                continue
            if kind not in EFFECT_TYPES:
                continue
            effect_counts[kind] += 1
            refs: list[str] = []
            for key in ("id",):
                if isinstance(entry.get(key), str):
                    refs.append(entry[key])
            if kind in {"set_item", "add_item"}:
                for ref in refs:
                    item_refs[ref].append(source_path)
                    if ref not in declared_items:
                        missing_items.add(ref)
            if kind == "keep_items":
                for ref in entry.get("ids") or []:
                    if isinstance(ref, str):
                        item_refs[ref].append(source_path)
                        if ref not in declared_items:
                            missing_items.add(ref)
            if kind in {"set_counter", "add_counter", "subtract_counter", "roll_counter", "random_counter"}:
                for ref in refs:
                    stat_refs[ref].append(source_path)
                    if ref not in declared_stats:
                        missing_stats.add(ref)
            if kind == "set_flag":
                for ref in refs:
                    flag_refs[ref].append(source_path)
            scene_mechanics[str(scene_id)].append({"source": source_path, "type": kind, "id": refs[0] if refs else ""})

    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    payload = {
        "story": str(path),
        "declared_items": sorted(declared_items),
        "declared_stats": sorted(declared_stats),
        "item_refs": {k: sorted(set(v)) for k, v in sorted(item_refs.items())},
        "stat_refs": {k: sorted(set(v)) for k, v in sorted(stat_refs.items())},
        "flag_refs": {k: sorted(set(v)) for k, v in sorted(flag_refs.items())},
        "missing_items": sorted(missing_items),
        "missing_stats": sorted(missing_stats),
        "effect_counts": dict(sorted(effect_counts.items())),
        "check_count": len(check_refs),
        "checks": check_refs,
        "scene_mechanics": dict(scene_mechanics),
    }
    (out / "mechanics-audit.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    lines = [
        f"# Mechanics audit: {data.get('title') or path.stem}",
        "",
        f"- Объявлено предметов: **{len(declared_items)}**",
        f"- Объявлено счётчиков/статов: **{len(declared_stats)}**",
        f"- Найдено проверок `check`: **{len(check_refs)}**",
        "",
        "## Предметы",
        "",
        "| Предмет | Ссылок | Где используется |",
        "|---|---:|---|",
    ]
    for item in sorted(declared_items | set(item_refs)):
        refs = sorted(set(item_refs.get(item, [])))
        lines.append(f"| `{item}` | {len(refs)} | {', '.join(f'`{r}`' for r in refs[:5])}{' …' if len(refs) > 5 else ''} |")
    lines += ["", "### Ссылки на необъявленные предметы", ""]
    lines += [f"- `{x}`" for x in sorted(missing_items)] or ["Нет."]
    lines += ["", "## Счётчики и статы", "", "| Id | Ссылок | Где используется |", "|---|---:|---|"]
    for stat in sorted(declared_stats | set(stat_refs)):
        refs = sorted(set(stat_refs.get(stat, [])))
        lines.append(f"| `{stat}` | {len(refs)} | {', '.join(f'`{r}`' for r in refs[:5])}{' …' if len(refs) > 5 else ''} |")
    lines += ["", "### Ссылки на необъявленные счётчики", ""]
    lines += [f"- `{x}`" for x in sorted(missing_stats)] or ["Нет."]
    lines += ["", "## Эффекты", ""]
    for kind, count in sorted(effect_counts.items()):
        lines.append(f"- `{kind}`: **{count}**")
    lines += ["", "## Флаги", ""]
    lines += [f"- `{flag}` ({len(set(refs))})" for flag, refs in sorted(flag_refs.items())] or ["Нет."]
    lines += [
        "",
        "## Что проверить человеку",
        "",
        "- механики, которые упомянуты только в прозе и не отражены в effects/conditions;",
        "- предметы и счётчики, которые выдаются, но никогда не проверяются;",
        "- проверки, для которых не описан источник в тексте.",
        "",
        "Полный индекс по сценам: `mechanics-audit.json`.",
    ]
    (out / "mechanics-audit.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({
        "out": str(out),
        "declared_items": len(declared_items),
        "declared_stats": len(declared_stats),
        "missing_items": sorted(missing_items),
        "missing_stats": sorted(missing_stats),
        "checks": len(check_refs),
        "report": str(out / "mechanics-audit.md"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
