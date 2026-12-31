#!/usr/bin/env python3
"""Normalize a book source and build a provenance-friendly source map.

The script never edits the original file. It extracts text from TXT/MD/HTML/PDF,
normalizes line endings, records hashes and reports candidate section markers.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
from html.parser import HTMLParser
from pathlib import Path


class TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag: str, attrs) -> None:
        if tag in {"script", "style", "noscript"}:
            self.skip += 1
        elif tag in {"p", "div", "br", "li", "h1", "h2", "h3", "h4", "section", "article"}:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style", "noscript"} and self.skip:
            self.skip -= 1
        elif tag in {"p", "div", "li", "h1", "h2", "h3", "h4", "section", "article"}:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if not self.skip:
            self.parts.append(data)


def decode_bytes(raw: bytes, encoding: str) -> tuple[str, str]:
    if encoding and encoding != "auto":
        return raw.decode(encoding), encoding
    if raw.startswith(b"\xff\xfe") or raw.startswith(b"\xfe\xff"):
        return raw.decode("utf-16"), "utf-16"
    if raw.startswith(b"\xef\xbb\xbf"):
        return raw.decode("utf-8-sig"), "utf-8-sig"
    for name in ("utf-8", "cp1251", "koi8-r", "latin-1"):
        try:
            return raw.decode(name), name
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace"), "utf-8 (replacement)"


def extract_text(path: Path, encoding: str) -> tuple[str, str, str]:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        if not shutil.which("pdftotext"):
            raise SystemExit("pdftotext is required for PDF input; install poppler-utils or convert to TXT first")
        result = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, check=False)
        if result.returncode != 0:
            raise SystemExit(result.stderr.decode("utf-8", errors="replace") or "pdftotext failed")
        return result.stdout.decode("utf-8", errors="replace"), "pdftotext", "pdf"
    raw = path.read_bytes()
    text, used = decode_bytes(raw, encoding)
    if suffix in {".html", ".htm", ".xhtml"}:
        parser = TextExtractor()
        parser.feed(text)
        return "".join(parser.parts), used, "html"
    return text, used, "text"


def normalize(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\u00a0", " ")
    lines = [line.rstrip() for line in text.split("\n")]
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    return "\n".join(lines) + "\n"


def detect_sections(text: str) -> list[dict]:
    patterns = [
        re.compile(r"^\s*[\[(§]?\s*(\d{1,4})\s*[\])]?\s*$"),
        re.compile(r"^\s*[\[(§]?\s*(\d{1,4})\s*[\])]?[.)]?\s+\S"),
        re.compile(r"^\s*(?:Глава|Chapter|Part|Часть)\s+(\d{1,4})\b", re.IGNORECASE),
    ]
    found: list[dict] = []
    offset = 0
    for line_no, line in enumerate(text.split("\n"), 1):
        for pattern in patterns:
            match = pattern.match(line)
            if match:
                found.append({
                    "line": line_no,
                    "offset": offset,
                    "marker": match.group(1),
                    "text": line.strip()[:160],
                })
                break
        offset += len(line) + 1
    # Keep the first candidate for a line, and collapse obvious sequences of
    # standalone numerals only when they occur repeatedly as section headings.
    seen: set[tuple[int, str]] = set()
    result = []
    for item in found:
        key = (item["line"], item["marker"])
        if key not in seen:
            seen.add(key)
            result.append(item)
    return result


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description="Normalize a book source without editing the original.")
    parser.add_argument("--input", required=True, help="TXT/MD/HTML/PDF source")
    parser.add_argument("--out", default="source-intake", help="output directory (default: source-intake)")
    parser.add_argument("--encoding", default="auto", help="source encoding or 'auto'")
    parser.add_argument("--title", help="human-readable book title for the report")
    args = parser.parse_args()

    source = Path(args.input).expanduser().resolve()
    if not source.is_file():
        raise SystemExit(f"source not found: {source}")
    out = Path(args.out).expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    raw = source.read_bytes()
    extracted, encoding, kind = extract_text(source, args.encoding)
    normalized = normalize(extracted)
    sections = detect_sections(normalized)
    words = re.findall(r"\S+", normalized)
    paragraphs = [p for p in re.split(r"\n\s*\n", normalized) if p.strip()]
    hash_raw = sha256(raw)
    hash_norm = sha256(normalized.encode("utf-8"))

    (out / "source.normalized.txt").write_text(normalized, encoding="utf-8")
    (out / "source-map.json").write_text(
        json.dumps({
            "source": str(source),
            "kind": kind,
            "encoding": encoding,
            "sha256_original": hash_raw,
            "sha256_normalized": hash_norm,
            "characters": len(normalized),
            "words": len(words),
            "lines": normalized.count("\n"),
            "paragraphs": len(paragraphs),
            "sections": sections,
        }, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    report = [
        f"# Source intake: {args.title or source.stem}",
        "",
        f"- Исходник: `{source}`",
        f"- Тип: `{kind}`",
        f"- Кодировка: `{encoding}`",
        f"- SHA-256 исходника: `{hash_raw}`",
        f"- SHA-256 нормализованного текста: `{hash_norm}`",
        f"- Символов: **{len(normalized)}**",
        f"- Слов: **{len(words)}**",
        f"- Строк: **{normalized.count(chr(10))}**",
        f"- Абзацев: **{len(paragraphs)}**",
        f"- Кандидатов в секции: **{len(sections)}**",
        "",
        "Исходник не изменялся. Нормализованный текст: `source.normalized.txt`.",
        "Карта с номерами строк и смещениями: `source-map.json`.",
        "",
        "## Кандидаты секций",
        "",
    ]
    if sections:
        report += ["| Маркер | Строка | Смещение | Начало |", "|---:|---:|---:|---|"]
        report += [f"| {s['marker']} | {s['line']} | {s['offset']} | {s['text'].replace('|', '\\|')} |" for s in sections[:200]]
        if len(sections) > 200:
            report.append(f"\n... и ещё {len(sections) - 200} кандидатов; полный список в `source-map.json`.")
    else:
        report.append("Автоматические шаблоны секций не найдены — проверь источник вручную.")
    report += ["", "## Дальше", "", "1. Подтвердить тип книги и границы секций.", "2. Запустить `quest-structure-graph` для пакета или `quest-lost-link-detective` для сырого источника."]
    (out / "source-report.md").write_text("\n".join(report) + "\n", encoding="utf-8")
    print(json.dumps({
        "out": str(out),
        "source": str(source),
        "encoding": encoding,
        "words": len(words),
        "sections": len(sections),
        "report": str(out / "source-report.md"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
