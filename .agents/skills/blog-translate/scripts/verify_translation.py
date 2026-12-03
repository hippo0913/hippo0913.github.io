#!/usr/bin/env python3
"""Mechanical quality gate for English translations & automatic internal /en/ link upgrader."""

import argparse
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
ZH_POSTS = REPO / "source" / "_posts"
EN_POSTS = REPO / "source-en" / "_posts"
LOCKED_FM_KEYS = ("date", "updated", "series", "series_index", "sticky", "cover")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")


def split_fm(text: str) -> tuple[dict, str]:
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n(.*)$", text, re.S)
    if not m:
        raise ValueError("Missing YAML front matter")
    raw_fm, body = m.group(1), m.group(2)
    fm: dict = {}
    for line in raw_fm.splitlines():
        kv = re.match(r"^([A-Za-z0-9_-]+):\s*(.*)$", line)
        if kv:
            fm[kv.group(1).strip()] = kv.group(2).strip().strip("\"'")
    return fm, body


def analyze_body(body: str) -> dict:
    in_fence = False
    fences: list[dict] = []
    cur_lang = ""
    cur_lines = 0
    images: list[str] = []
    h2_count = 0
    mermaid_open = 0
    mermaid_close = 0
    note_open = 0
    note_close = 0
    cjk_lines: list[tuple[int, str]] = []

    for lineno, line in enumerate(body.splitlines(), 1):
        stripped = line.strip()
        if re.match(r"^```", stripped):
            if not in_fence:
                in_fence = True
                cur_lang = stripped[3:].strip().lower()
                cur_lines = 0
            else:
                in_fence = False
                fences.append({"lang": cur_lang, "lines": cur_lines})
            continue
        if in_fence:
            cur_lines += 1
            continue

        if stripped.startswith("{% mermaid"):
            mermaid_open += 1
        elif stripped == "{% endmermaid %}":
            mermaid_close += 1
        elif re.match(r"^\{%\s*note\b", stripped):
            note_open += 1
        elif stripped == "{% endnote %}":
            note_close += 1

        if re.match(r"^##\s+", line):
            h2_count += 1

        for img_url in re.findall(r"!\[[^\]]*\]\(([^)]+)\)", line):
            images.append(img_url.strip())

        # Detect leaked Chinese prose outside inline code spans
        no_inline_code = re.sub(r"`[^`]+`", "", line)
        cjk_chars = CJK_RE.findall(no_inline_code)
        if len(cjk_chars) >= 4:
            cjk_lines.append((lineno, line.strip()[:100]))

    return {
        "unclosed_fence": in_fence,
        "fences": fences,
        "images": images,
        "h2_count": h2_count,
        "mermaid_open": mermaid_open,
        "mermaid_close": mermaid_close,
        "note_open": note_open,
        "note_close": note_close,
        "cjk_lines": cjk_lines,
    }


def verify_pair(zh_path: Path, en_urls: set[str] | None = None) -> list[str]:
    rel = zh_path.resolve().relative_to(ZH_POSTS.resolve())
    en_path = EN_POSTS / rel
    errors: list[str] = []

    if not en_path.is_file():
        return [f"Missing English file: {en_path}"]

    zh_text = zh_path.read_text(encoding="utf-8")
    en_text = en_path.read_text(encoding="utf-8")
    zh_fm, zh_body = split_fm(zh_text)
    en_fm, en_body = split_fm(en_text)

    # 0. Strict bidirectional language link isolation check
    zh_en_leaks = re.findall(r"\]\(((?:https://hippo0913\.com)?/en/[^)\s]*)\)", zh_body)
    if zh_en_leaks:
        errors.append(f"Chinese source post links to /en/ (forbidden): {zh_en_leaks[:3]}")

    en_zh_leaks = re.findall(r"\]\(((?:https://hippo0913\.com)?/\d{4}/\d{2}/\d{2}/[^)\s]+/)\)", en_body)
    if en_zh_leaks:
        errors.append(f"English post links to Chinese post URL (forbidden; use /en/.../): {en_zh_leaks[:3]}")

    zh_label_leaks = re.findall(r"\[[^\]]*\((?:ZH|Chinese)\)[^\]]*\]\(", en_body)
    if zh_label_leaks:
        errors.append(f"English post contains forbidden (ZH)/(Chinese) link label: {zh_label_leaks[:3]}")

    # 1. Locked Front Matter fields
    for key in LOCKED_FM_KEYS:
        if zh_fm.get(key) != en_fm.get(key):
            errors.append(f"Front matter '{key}' mismatch: zh={zh_fm.get(key)!r} vs en={en_fm.get(key)!r}")

    if not en_fm.get("title"):
        errors.append("Missing English 'title' in front matter")
    elif len(CJK_RE.findall(en_fm["title"])) >= 2:
        errors.append(f"English title still contains Chinese: {en_fm['title']!r}")

    if en_fm.get("description") and len(CJK_RE.findall(en_fm["description"])) >= 2:
        errors.append(f"English description still contains Chinese: {en_fm['description']!r}")

    # 2. Structural & code fidelity checks
    z = analyze_body(zh_body)
    e = analyze_body(en_body)

    if e["unclosed_fence"]:
        errors.append("Unclosed fenced code block in English post")

    if len(z["fences"]) != len(e["fences"]):
        errors.append(f"Code block count mismatch: zh={len(z['fences'])} vs en={len(e['fences'])}")
    else:
        for idx, (zf, ef) in enumerate(zip(z["fences"], e["fences"]), 1):
            if zf["lang"] != ef["lang"]:
                errors.append(f"Code block #{idx} language mismatch: zh={zf['lang']!r} vs en={ef['lang']!r}")
            # Guard against truncation inside long code blocks (>5 lines)
            if zf["lines"] >= 6 and abs(zf["lines"] - ef["lines"]) > max(3, int(zf["lines"] * 0.15)):
                errors.append(f"Code block #{idx} line count drifted suspiciously: zh={zf['lines']} vs en={ef['lines']}")

    if z["images"] != e["images"]:
        errors.append(f"Image URL list mismatch:\n  zh={z['images']}\n  en={e['images']}")

    if e["mermaid_open"] != e["mermaid_close"] or e["mermaid_open"] != z["mermaid_open"]:
        errors.append(f"Mermaid tag mismatch: zh={z['mermaid_open']} vs en open={e['mermaid_open']}/close={e['mermaid_close']}")

    if e["note_open"] != e["note_close"] or e["note_open"] != z["note_open"]:
        errors.append(f"Note tag mismatch: zh={z['note_open']} vs en open={e['note_open']}/close={e['note_close']}")

    if z["h2_count"] != e["h2_count"]:
        errors.append(f"H2 (##) section count mismatch: zh={z['h2_count']} vs en={e['h2_count']}")

    if e["cjk_lines"]:
        sample = "; ".join(f"L{ln}: {txt}" for ln, txt in e["cjk_lines"][:5])
        errors.append(f"Leaked Chinese prose outside code blocks ({len(e['cjk_lines'])} lines): {sample}")

    return errors


def collect_en_post_urls() -> set[str]:
    urls: set[str] = set()
    for p in EN_POSTS.rglob("*.md"):
        fm, _ = split_fm(p.read_text(encoding="utf-8"))
        dm = re.match(r"^(\d{4})-(\d{2})-(\d{2})", fm.get("date", ""))
        if dm:
            rel_no_ext = p.relative_to(EN_POSTS).with_suffix("").as_posix()
            urls.add(f"/{dm.group(1)}/{dm.group(2)}/{dm.group(3)}/{rel_no_ext}/")
    return urls


def upgrade_links() -> int:
    en_urls = collect_en_post_urls()
    changed_files = 0
    targets = list(EN_POSTS.rglob("*.md")) + [REPO / "source-en" / "about" / "index.md"]

    for md in targets:
        if not md.is_file():
            continue
        orig = md.read_text(encoding="utf-8")

        def repl(m: re.Match) -> str:
            label, url = m.group(1), m.group(2)
            rel_url = url.replace("https://hippo0913.com", "")
            if rel_url in en_urls:
                clean_label = re.sub(r"\s*\((?:ZH|Chinese)\)\s*$", "", label)
                return f"[{clean_label}](/en{rel_url})"
            return m.group(0)

        updated = re.sub(
            r"\[([^\]]+)\]\(((?:https://hippo0913\.com)?/\d{4}/\d{2}/\d{2}/[^)\s]+/)\)",
            repl,
            orig,
        )
        if updated != orig:
            md.write_text(updated, encoding="utf-8")
            changed_files += 1
            print(f"UPGRADED LINKS: {md.relative_to(REPO)}")

    print(f"Link upgrade complete: {changed_files} file(s) updated ({len(en_urls)} English posts available).")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("sources", nargs="*", help="Chinese source post path(s) to verify")
    ap.add_argument("--all", action="store_true", help="Verify all existing English translations")
    ap.add_argument("--upgrade-links", action="store_true", help="Upgrade internal ZH links to /en/ where translations exist")
    args = ap.parse_args()

    if args.upgrade_links:
        return upgrade_links()

    targets: list[Path] = []
    if args.all:
        for en_p in sorted(EN_POSTS.rglob("*.md")):
            rel = en_p.relative_to(EN_POSTS)
            targets.append(ZH_POSTS / rel)
    else:
        for s in args.sources:
            p = Path(s)
            targets.append(p if p.is_absolute() else REPO / p)

    if not targets:
        ap.print_help()
        return 2

    en_urls = collect_en_post_urls()
    failed = 0

    # Global guard: verify NO Chinese post under source/_posts/ links to /en/
    if args.all:
        for zh_all in sorted(ZH_POSTS.rglob("*.md")):
            body = zh_all.read_text(encoding="utf-8")
            leaks = re.findall(r"\]\(((?:https://hippo0913\.com)?/en/[^)\s]*)\)", body)
            if leaks:
                failed += 1
                print(f"FAIL (ZH->EN leak): {zh_all.relative_to(REPO)} -> {leaks[:3]}")

    for zh_p in targets:
        errs = verify_pair(zh_p, en_urls=en_urls)
        rel = zh_p.relative_to(REPO)
        if errs:
            failed += 1
            print(f"FAIL: {rel}")
            for err in errs:
                print(f"  - {err}")
        else:
            print(f"PASS: {rel}")

    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
