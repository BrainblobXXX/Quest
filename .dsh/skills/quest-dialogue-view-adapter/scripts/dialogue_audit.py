#!/usr/bin/env python3
"""Audit dialogue View scenes: cast, emotions, backgrounds and portrait files."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import yaml


def iter_lines(lines: Any):
    for line in lines or []:
        if not isinstance(line, dict):
            continue
        yield line
        for reply in line.get("choices") or []:
            if isinstance(reply, dict):
                yield from iter_lines([reply])
                for random_reply in reply.get("random") or []:
                    if isinstance(random_reply, dict):
                        yield from iter_lines([random_reply])


def existing(root: Path, path: Any) -> bool:
    if not isinstance(path, str) or not path or path.startswith(("http://", "https://", "data:")):
        return True
    return (root / path.replace("\\", "/")).is_file()


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit dialogue View scenes in a Core package.")
    parser.add_argument("--story", required=True, help="path to story.yaml")
    parser.add_argument("--root", help="package root (default: directory containing story.yaml)")
    parser.add_argument("--out", default="dialogue-audit", help="output directory")
    args = parser.parse_args()
    story_path = Path(args.story).expanduser().resolve()
    root = Path(args.root).expanduser().resolve() if args.root else story_path.parent
    data = yaml.safe_load(story_path.read_text(encoding="utf-8")) or {}
    scenes = data.get("scenes") or {}

    dialogue_scenes = 0
    missing_cast: list[dict[str, str]] = []
    missing_emotion: list[dict[str, str]] = []
    missing_files: list[dict[str, str]] = []
    scenes_info: list[dict] = []
    for scene_id, scene in scenes.items():
        if scene.get("view") != "dialogue":
            continue
        dialogue_scenes += 1
        dialogue = scene.get("dialogue") or {}
        cast = dialogue.get("cast") or {}
        if not isinstance(cast, dict):
            cast = {}
        if not isinstance(dialogue.get("lines"), list):
            missing_cast.append({"scene": str(scene_id), "actor": "—", "issue": "dialogue.lines отсутствует"})
        for key in ("background",):
            if key in dialogue and not existing(root, dialogue[key]):
                missing_files.append({"scene": str(scene_id), "path": str(dialogue[key]), "source": "dialogue.background"})
        for obj in dialogue.get("objects") or []:
            if isinstance(obj, dict) and obj.get("image") and not existing(root, obj["image"]):
                missing_files.append({"scene": str(scene_id), "path": str(obj["image"]), "source": "dialogue.objects"})
        for member_id, member in cast.items():
            if not isinstance(member, dict):
                continue
            portraits = member.get("portraits") or {}
            if isinstance(portraits, dict):
                for emotion, portrait in portraits.items():
                    if emotion in {"source", "id"}:
                        continue
                    if not existing(root, portrait):
                        missing_files.append({"scene": str(scene_id), "path": str(portrait), "source": f"cast.{member_id}.{emotion}"})
        line_count = 0
        choice_count = 0
        for line in iter_lines(dialogue.get("lines")):
            line_count += 1
            choice_count += len(line.get("choices") or [])
            actor = line.get("actor")
            if actor:
                member = cast.get(actor)
                if not isinstance(member, dict):
                    missing_cast.append({"scene": str(scene_id), "actor": actor, "issue": "actor не объявлен в cast"})
                else:
                    emotion = line.get("emotion")
                    portraits = member.get("portraits") or {}
                    if emotion and portraits and emotion not in portraits and not line.get("hidePortrait"):
                        missing_emotion.append({"scene": str(scene_id), "actor": str(actor), "emotion": str(emotion)})
            background = line.get("background")
            if background and not existing(root, background):
                missing_files.append({"scene": str(scene_id), "path": str(background), "source": "line.background"})
        scenes_info.append({"scene": str(scene_id), "cast": len(cast), "lines": line_count, "choices": choice_count})

    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    payload = {
        "story": str(story_path),
        "root": str(root),
        "dialogue_scenes": dialogue_scenes,
        "total_scenes": len(scenes),
        "scenes": scenes_info,
        "missing_cast": missing_cast,
        "missing_emotion": missing_emotion,
        "missing_files": missing_files,
    }
    (out / "dialogue-audit.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        f"# Dialogue audit: {data.get('title') or story_path.stem}",
        "",
        f"- Диалоговых сцен: **{dialogue_scenes}** из {len(scenes)}",
        f"- Сцен с необъявленным actor: **{len(missing_cast)}**",
        f"- Недостающих эмоций актёра: **{len(missing_emotion)}**",
        f"- Отсутствующих файлов: **{len(missing_files)}**",
        "",
        "## Ошибки cast",
        "",
    ]
    lines += [f"- сцена `{x['scene']}`, actor `{x['actor']}`: {x['issue']}" for x in missing_cast] or ["Нет."]
    lines += ["", "## Недостающие эмоции", ""]
    lines += [f"- сцена `{x['scene']}`, actor `{x['actor']}`, emotion `{x['emotion']}`" for x in missing_emotion] or ["Нет."]
    lines += ["", "## Отсутствующие файлы", ""]
    lines += [f"- сцена `{x['scene']}`: `{x['path']}` ({x['source']})" for x in missing_files] or ["Нет."]
    lines += ["", "## Сцены", "", "| Сцена | Cast | Реплик | Выборов |", "|---|---:|---:|---:|"]
    lines += [f"| `{x['scene']}` | {x['cast']} | {x['lines']} | {x['choices']} |" for x in scenes_info]
    lines += ["", "Полные данные: `dialogue-audit.json`.", ""]
    (out / "dialogue-audit.md").write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({
        "out": str(out),
        "dialogue_scenes": dialogue_scenes,
        "missing_cast": len(missing_cast),
        "missing_emotion": len(missing_emotion),
        "missing_files": len(missing_files),
        "report": str(out / "dialogue-audit.md"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
