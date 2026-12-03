#!/usr/bin/env python3
"""Track Chinese->English translation status via sha256 hashes in source-en/.translation-state.json."""

import argparse
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
ZH_POSTS = REPO / "source" / "_posts"
EN_POSTS = REPO / "source-en" / "_posts"
STATE_FILE = REPO / "source-en" / ".translation-state.json"

INDEX_ORDER = {
    "antigravity-advanced-series-index": 0,
    "antigravity-series-index": 1,
    "claude-code-advanced-series-index": 2,
    "claude-code-series-index": 3,
}
SERIES_ORDER = {
    "antigravity-advanced": 1,
    "antigravity": 2,
    "claude-code-advanced": 3,
    "claude-code": 4,
}


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def parse_fm(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\r?\n(.*?)\r?\n---", text, re.S)
    fm: dict = {}
    if not m:
        return fm
    for line in m.group(1).splitlines():
        kv = re.match(r"^([A-Za-z0-9_-]+):\s*(.*)$", line)
        if kv:
            fm[kv.group(1).strip()] = kv.group(2).strip().strip("\"'")
    return fm


def load_state() -> dict:
    if STATE_FILE.is_file():
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    return {"version": 1, "entries": {}}


def save_state(state: dict) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def sort_key(item: dict):
    slug = item["slug"]
    if slug in INDEX_ORDER:
        return (0, INDEX_ORDER[slug], 0, slug)
    s = item["series"]
    if s in SERIES_ORDER:
        idx = item["series_index"] if item["series_index"] is not None else 999
        return (1, SERIES_ORDER[s], idx, slug)
    return (2, 99, 0, item["date"] or slug)


def scan_posts() -> list[dict]:
    state = load_state()
    entries = state.get("entries", {})
    items = []
    for p in sorted(ZH_POSTS.rglob("*.md")):
        rel = p.relative_to(ZH_POSTS).as_posix()
        src_rel = f"source/_posts/{rel}"
        en_path = EN_POSTS / rel
        fm = parse_fm(p)
        si_raw = fm.get("series_index", "")
        try:
            si = int(si_raw) if si_raw != "" else None
        except ValueError:
            si = None
        h = sha256_file(p)
        rec = entries.get(rel)
        if not en_path.is_file():
            status = "missing"
        elif rec and rec.get("source_sha256") == h:
            status = "synced"
        else:
            status = "outdated"
        items.append({
            "rel": rel,
            "source": src_rel,
            "en_target": f"source-en/_posts/{rel}",
            "slug": p.stem,
            "title": fm.get("title", p.stem),
            "date": fm.get("date", ""),
            "series": fm.get("series", ""),
            "series_index": si,
            "sha256": h,
            "status": status,
        })
    items.sort(key=sort_key)
    return items


def mark_synced(paths: list[str]) -> int:
    state = load_state()
    entries = state.setdefault("entries", {})
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for raw in paths:
        p = Path(raw)
        if not p.is_absolute():
            p = REPO / p
        if not p.is_file():
            print(f"ERROR: source file not found: {raw}", file=sys.stderr)
            return 1
        rel = p.resolve().relative_to(ZH_POSTS.resolve()).as_posix()
        en_path = EN_POSTS / rel
        if not en_path.is_file():
            print(f"ERROR: English file missing: {en_path}", file=sys.stderr)
            return 1
        entries[rel] = {
            "source_sha256": sha256_file(p),
            "en_sha256": sha256_file(en_path),
            "synced_at": now,
        }
        print(f"SYNCED: {rel}")
    save_state(state)
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true", help="Output JSON summary")
    ap.add_argument("--next", type=int, default=0, help="Show next N pending (missing/outdated) posts")
    ap.add_argument("--mark-synced", nargs="+", metavar="SRC", help="Record source post(s) as synced")
    args = ap.parse_args()

    if args.mark_synced:
        return mark_synced(args.mark_synced)

    items = scan_posts()
    synced = [x for x in items if x["status"] == "synced"]
    pending = [x for x in items if x["status"] != "synced"]

    if args.next > 0:
        subset = pending[: args.next]
        if args.json:
            print(json.dumps(subset, ensure_ascii=False, indent=2))
        else:
            for x in subset:
                print(f"[{x['status']}] {x['source']}  ({x['title']})")
        return 0

    if args.json:
        print(json.dumps({
            "total": len(items),
            "synced": len(synced),
            "pending": len(pending),
            "next_5": pending[:5],
            "items": items,
        }, ensure_ascii=False, indent=2))
    else:
        print(f"Translation status: {len(synced)}/{len(items)} synced, {len(pending)} pending")
        for x in pending[:15]:
            print(f"  [{x['status']:8s}] {x['source']} -> {x['title']}")
        if len(pending) > 15:
            print(f"  ... ({len(pending) - 15} more)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
