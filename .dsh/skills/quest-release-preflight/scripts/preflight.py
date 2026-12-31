#!/usr/bin/env python3
"""Run the standard local release checks for a Quest engine package."""
from __future__ import annotations

import argparse
import glob
import json
import subprocess
from pathlib import Path


def run(name: str, command: list[str], cwd: Path):
    print(f"$ {' '.join(command)}")
    result = subprocess.run(command, cwd=str(cwd), capture_output=True, text=True, check=False)
    tail = (result.stdout + result.stderr).strip().splitlines()[-12:]
    return {
        "name": name,
        "command": command,
        "code": result.returncode,
        "ok": result.returncode == 0,
        "tail": tail,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run package preflight checks.")
    parser.add_argument("--root", default=".", help="project root")
    parser.add_argument("--game-id", default="steel-rat", help="package id for core-validate")
    parser.add_argument("--skip-typecheck", action="store_true")
    parser.add_argument("--skip-lint", action="store_true")
    parser.add_argument("--skip-validate", action="store_true")
    parser.add_argument("--skip-tests", action="store_true")
    parser.add_argument("--build", action="store_true", help="also run npm run build")
    parser.add_argument("--out", default="preflight-report", help="output directory")
    args = parser.parse_args()
    root = Path(args.root).expanduser().resolve()
    package = root / "package.json"
    if not package.is_file():
        raise SystemExit(f"no package.json in {root}; this skill is for the engine/package workspace")
    has_tsx = (root / "node_modules" / ".bin" / "tsx").exists() or (root / "scripts" / "core-validate.ts").is_file()
    results = []
    if not args.skip_typecheck:
        results.append(run("typecheck", ["npm", "run", "typecheck"], root))
    if not args.skip_lint:
        results.append(run("lint", ["npm", "run", "lint"], root))
    if not args.skip_validate and (root / "scripts" / "core-validate.ts").is_file():
        results.append(run("core-validate", ["npx", "tsx", "scripts/core-validate.ts", args.game_id], root))
    if not args.skip_tests:
        test_files = sorted(glob.glob(str(root / "test" / "*.test.ts")))
        if test_files:
            results.append(run("tests", ["npx", "tsx", "--test", *test_files], root))
        else:
            results.append({"name": "tests", "command": [], "code": 0, "ok": True, "tail": ["test files not found; skipped"]})
    if args.build:
        results.append(run("build", ["npm", "run", "build"], root))

    ok = all(item["ok"] for item in results)
    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    payload = {"root": str(root), "game_id": args.game_id, "ok": ok, "checks": results}
    (out / "preflight.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [f"# Preflight: {root.name}", "", f"Итог: **{'OK' if ok else 'ЕСТЬ БЛОКЕРЫ'}**", "", "| Проверка | Результат |", "|---|---|"]
    for item in results:
        lines.append(f"| {item['name']} | {'✅ OK' if item['ok'] else '❌ FAIL'} |")
    for item in results:
        if not item["ok"]:
            lines += ["", f"## {item['name']}", "", "```text", *item["tail"], "```"]
    (out / "preflight.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"ok": ok, "out": str(out), "report": str(out / "preflight.md"), "checks": len(results)}, ensure_ascii=False))
    if not ok:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
