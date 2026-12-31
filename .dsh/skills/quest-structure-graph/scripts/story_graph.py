#!/usr/bin/env python3
"""Build and audit a Core story graph from story.yaml.

Extracts static transitions (next, choices, routes, rolls, activity outcomes,
goto effects), checks reachability, dead ends and cycles, and writes a report.
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict, deque
from pathlib import Path
from typing import Any, Iterable

import yaml


def as_list(value: Any) -> list[Any]:
    return list(value) if isinstance(value, (list, tuple)) else []


def scene_edges(scene: dict[str, Any]) -> list[tuple[str, str, str]]:
    edges: list[tuple[str, str, str]] = []
    if isinstance(scene.get("next"), str):
        edges.append((scene["next"], "next", "scene.next"))
    for choice in as_list(scene.get("choices")):
        if isinstance(choice, dict) and isinstance(choice.get("to"), str):
            edges.append((choice["to"], "choice", f"choice:{choice.get('id', choice.get('label', '?'))}"))
        if isinstance(choice, dict):
            for effect in as_list(choice.get("effects")):
                if isinstance(effect, dict) and effect.get("type") == "goto" and isinstance(effect.get("scene"), str):
                    edges.append((effect["scene"], "effect.goto", f"choice:{choice.get('id', '?')}.effects"))
    route = scene.get("nextRoute")
    if isinstance(route, dict):
        for key in ("target", "fallback"):
            if isinstance(route.get(key), str):
                edges.append((route[key], "route", f"nextRoute.{key}"))
    for item in as_list(scene.get("nextRoutes")):
        if isinstance(item, dict) and isinstance(item.get("target"), str):
            edges.append((item["target"], "route", "nextRoutes.target"))
    roll = scene.get("roll")
    if isinstance(roll, dict):
        for outcome in as_list(roll.get("outcomes")):
            if isinstance(outcome, dict) and isinstance(outcome.get("to"), str):
                edges.append((outcome["to"], "roll", "roll.outcome"))
    activity = scene.get("activity")
    if isinstance(activity, dict):
        config = activity.get("config")
        if isinstance(config, dict):
            for key in ("winScene", "loseScene", "win", "lose"):
                if isinstance(config.get(key), str):
                    edges.append((config[key], "activity.outcome", f"activity.{key}"))
            for outcome_id, outcome in (config.get("outcomes") or {}).items():
                if isinstance(outcome, dict) and isinstance(outcome.get("scene"), str):
                    edges.append((outcome["scene"], "activity.outcome", f"activity.outcomes.{outcome_id}.scene"))
        for effect in as_list(activity.get("preActions")):
            if isinstance(effect, dict) and effect.get("type") == "goto" and isinstance(effect.get("scene"), str):
                edges.append((effect["scene"], "effect.goto", "activity.preActions"))
    for section in ("onEnter",):
        for effect in as_list(scene.get(section)):
            if isinstance(effect, dict) and effect.get("type") == "goto" and isinstance(effect.get("scene"), str):
                edges.append((effect["scene"], "effect.goto", section))
    return [(dst, kind, via) for dst, kind, via in edges]


def tarjan(nodes: list[str], adjacency: dict[str, list[str]]) -> list[list[str]]:
    index = 0
    indices: dict[str, int] = {}
    low: dict[str, int] = {}
    stack: list[str] = []
    on_stack: set[str] = set()
    result: list[list[str]] = []

    def visit(node: str) -> None:
        nonlocal index
        indices[node] = index
        low[node] = index
        index += 1
        stack.append(node)
        on_stack.add(node)
        for child in adjacency.get(node, []):
            if child not in indices:
                visit(child)
                low[node] = min(low[node], low[child])
            elif child in on_stack:
                low[node] = min(low[node], indices[child])
        if low[node] == indices[node]:
            component: list[str] = []
            while True:
                current = stack.pop()
                on_stack.discard(current)
                component.append(current)
                if current == node:
                    break
            result.append(component)

    for node in nodes:
        if node not in indices:
            visit(node)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit a Core story graph from story.yaml.")
    parser.add_argument("--story", required=True, help="path to story.yaml")
    parser.add_argument("--out", default="story-graph-report", help="output directory")
    parser.add_argument("--start", help="start scene override (default: story.start or game.yaml entry)")
    parser.add_argument("--game", help="optional game.yaml for entry (default: sibling game.yaml)")
    args = parser.parse_args()

    story_path = Path(args.story).expanduser().resolve()
    data = yaml.safe_load(story_path.read_text(encoding="utf-8")) or {}
    scenes_raw = data.get("scenes") or {}
    if not isinstance(scenes_raw, dict):
        raise SystemExit("story.scenes must be a mapping")
    scenes = {str(k): (v or {}) for k, v in scenes_raw.items()}
    game_path = Path(args.game).expanduser().resolve() if args.game else story_path.with_name("game.yaml")
    game = yaml.safe_load(game_path.read_text(encoding="utf-8")) if game_path.is_file() else {}
    start = str(args.start or data.get("start") or (game or {}).get("entry") or "")
    if start not in scenes:
        candidates = sorted(scenes)
        raise SystemExit(f"start scene not found: {start!r}; available examples: {candidates[:5]}")

    outgoing: dict[str, list[tuple[str, str, str]]] = {}
    incoming: dict[str, set[str]] = defaultdict(set)
    edges: list[dict[str, str]] = []
    for src, scene in scenes.items():
        seen: set[tuple[str, str]] = set()
        outgoing[src] = []
        for dst, kind, via in scene_edges(scene):
            if dst not in scenes:
                edges.append({"from": src, "to": dst, "kind": kind, "via": via, "missing": True})
                continue
            if (dst, kind) in seen:
                continue
            seen.add((dst, kind))
            outgoing[src].append((dst, kind, via))
            incoming[dst].add(src)
            edges.append({"from": src, "to": dst, "kind": kind, "via": via, "missing": False})

    # Reachability.
    reachable: set[str] = set()
    q = deque([start])
    while q:
        node = q.popleft()
        if node in reachable:
            continue
        reachable.add(node)
        for dst, _, _ in outgoing.get(node, []):
            if dst not in reachable:
                q.append(dst)
    unreachable = sorted(set(scenes) - reachable)
    missing_targets = sorted({e["to"] for e in edges if e["missing"]})
    endings = sorted(node for node, scene in scenes.items() if scene.get("ending"))
    dead_ends = sorted(
        node for node, scene in scenes.items()
        if not scene.get("ending") and not outgoing.get(node)
    )
    no_outgoing = sorted(node for node, edges_out in outgoing.items() if not edges_out)
    no_incoming = sorted(node for node in scenes if node != start and not incoming.get(node))
    cycles = [sorted(comp) for comp in tarjan(list(scenes), {k: [d for d, _, _ in v] for k, v in outgoing.items()}) if len(comp) > 1]
    self_loops = sorted(node for node, outs in outgoing.items() if any(dst == node for dst, _, _ in outs))

    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    payload = {
        "story": str(story_path),
        "title": data.get("title"),
        "start": start,
        "scenes": len(scenes),
        "edges": len(edges),
        "reachable": len(reachable),
        "unreachable": unreachable,
        "missing_targets": missing_targets,
        "endings": endings,
        "dead_ends": dead_ends,
        "no_outgoing": no_outgoing,
        "no_incoming": no_incoming,
        "cycles": cycles,
        "self_loops": self_loops,
        "edge_list": edges,
    }
    (out / "story-graph.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    lines = [
        f"# Story graph: {data.get('title') or story_path.stem}",
        "",
        f"- Начальная сцена: `{start}`",
        f"- Сцен: **{len(scenes)}**",
        f"- Переходов: **{len(edges)}**",
        f"- Достижимо из старта: **{len(reachable)} / {len(scenes)}**",
        f"- Концовок: **{len(endings)}**",
        "",
        "## Проблемы",
        "",
    ]
    def section(title: str, items: Iterable[str], empty: str = "нет") -> None:
        values = list(items)
        lines.append(f"### {title}")
        lines.append("")
        if values:
            lines.append(", ".join(f"`{v}`" for v in values))
        else:
            lines.append(empty)
        lines.append("")

    section("Недостижимые сцены", unreachable)
    section("Битые цели переходов", missing_targets)
    section("Тупики без концовки", dead_ends)
    section("Сцены без исходящих переходов", no_outgoing)
    section("Сцены без входящих переходов (кроме старта)", no_incoming)
    section("Циклы (SCC > 1)", [" / ".join(c) for c in cycles])
    section("Самопереходы", self_loops)
    lines += ["## Концовки", ""]
    lines += [f"- `{item}`" for item in endings] or ["Нет объявленных концовок."]
    lines += ["", "## Машинные данные", "", "Полный список рёбер: `story-graph.json`.", ""]
    (out / "storyGraph.md").write_text("\n".join(lines), encoding="utf-8")

    print(json.dumps({
        "out": str(out),
        "scenes": len(scenes),
        "edges": len(edges),
        "reachable": len(reachable),
        "unreachable": len(unreachable),
        "dead_ends": len(dead_ends),
        "cycles": len(cycles),
        "report": str(out / "storyGraph.md"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
