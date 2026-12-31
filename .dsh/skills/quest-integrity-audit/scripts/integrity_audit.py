#!/usr/bin/env python3
"""Compare prose in a Core story.yaml with numbered source sections.

This is an advisory text-fidelity check, not a replacement for human review.
It reports words that appear only in the source or only in a scene.
"""
from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

import yaml

WORD_RE = re.compile(r"[A-Za-zА-Яа-яЁё]+(?:[-'][A-Za-zА-Яа-яЁё]+)*", re.UNICODE)


def decode(raw: bytes) -> str:
    for name in ("utf-8", "cp1251", "koi8-r", "utf-16", "latin-1"):
        try:
            return raw.decode(name)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def words(text: str) -> Counter[str]:
    return Counter(token.lower() for token in WORD_RE.findall(text or ""))


def source_sections(text: str) -> dict[str, str]:
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    markers: list[tuple[int, str]] = []
    for index, line in enumerate(lines):
        match = re.match(r"\s*\[?(\d{1,4})\]?\s*$", line)
        if match:
            markers.append((index, match.group(1)))
    sections: dict[str, str] = {}
    for pos, (line_index, marker) in enumerate(markers):
        end = markers[pos + 1][0] if pos + 1 < len(markers) else len(lines)
        sections[marker] = "\n".join(lines[line_index + 1:end]).strip()
    return sections


def main() -> None:
    parser = argparse.ArgumentParser(description="Compare story scene text with numbered source sections.")
    parser.add_argument("--story", required=True, help="path to story.yaml")
    parser.add_argument("--source", required=True, help="source book text (TXT/MD)")
    parser.add_argument("--out", default="integrity-audit", help="output directory")
    parser.add_argument("--ignore", nargs="*", default=[], help="scene ids to skip")
    args = parser.parse_args()
    story_path = Path(args.story).expanduser().resolve()
    source_path = Path(args.source).expanduser().resolve()
    data = yaml.safe_load(story_path.read_text(encoding="utf-8")) or {}
    scenes = data.get("scenes") or {}
    sections = source_sections(decode(source_path.read_bytes()))
    skip = set(args.ignore)

    rows = []
    matched = 0
    for scene_id, scene in scenes.items():
        sid = str(scene_id)
        if sid in skip or sid not in sections:
            continue
        matched += 1
        source_words = words(sections[sid])
        scene_words = words(str(scene.get("text") or ""))
        missing = source_words - scene_words
        extra = scene_words - source_words
        missing_count = sum(missing.values())
        extra_count = sum(extra.values())
        rows.append({
            "scene": sid,
            "title": scene.get("title"),
            "source_words": sum(source_words.values()),
            "scene_words": sum(scene_words.values()),
            "missing_count": missing_count,
            "extra_count": extra_count,
            "missing_sample": missing.most_common(20),
            "extra_sample": extra.most_common(20),
            "scene_is_dialogue": scene.get("view") == "dialogue",
            "scene_has_activity": "activity" in scene,
        })
    rows.sort(key=lambda row: (row["extra_count"] + row["missing_count"], row["scene"]))
    source_only = sorted(set(sections) - {str(x) for x in scenes})
    scene_without_source = sorted(str(x) for x in scenes if str(x) not in sections and str(x) not in skip)

    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    payload = {
        "story": str(story_path),
        "source": str(source_path),
        "source_sections": len(sections),
        "matched_scenes": matched,
        "source_only_sections": source_only,
        "scene_without_source": scene_without_source,
        "rows": rows,
    }
    (out / "integrity-audit.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        f"# Integrity audit: {data.get('title') or story_path.stem}",
        "",
        f"- Секций в источнике: **{len(sections)}**",
        f"- Сопоставлено сцен: **{matched}**",
        f"- Секций без сцены: **{len(source_only)}**",
        f"- Сцен без номера в источнике: **{len(scene_without_source)}**",
        "",
        "## Наибольшие расхождения",
        "",
        "| Сцена | Слов в источнике | Слов в сцене | Нет в сцене | Лишних |",
        "|---|---:|---:|---:|---:|",
    ]
    for row in rows[:80]:
        lines.append(f"| `{row['scene']}` | {row['source_words']} | {row['scene_words']} | {row['missing_count']} | {row['extra_count']} |")
    if len(rows) > 80:
        lines.append(f"\n... ещё {len(rows) - 80} сцен; полный список в `integrity-audit.json`.")
    lines += ["", "## Секции без сцены", "", ", ".join(f"`{x}`" for x in source_only) or "Нет."]
    lines += ["", "## Сцены без номера в источнике", "", ", ".join(f"`{x}`" for x in scene_without_source) or "Нет."]
    lines += [
        "",
        "> Это эвристика по словам. Она не понимает разрешённые адресные ссылки, склейки и",
        "> диалоговые пересказы; расхождения нужно проверять человеком.",
        "",
    ]
    (out / "integrity-audit.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({
        "out": str(out),
        "matched": matched,
        "source_only": len(source_only),
        "scene_without_source": len(scene_without_source),
        "rows": len(rows),
        "report": str(out / "integrity-audit.md"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
