#!/usr/bin/env python3
"""Track Chinese -> 7 target languages translation status via sha256 hashes."""

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
ZH_POSTS = REPO / "source" / "_posts"

TARGET_LANGS = ("en", "ja", "ko", "zh-tw", "es", "fr", "ru")

INDEX_ORDER = {
    "harness-engineering-series-index": 0,
    "antigravity-advanced-series-index": 1,
    "antigravity-series-index": 2,
    "claude-code-advanced-series-index": 3,
    "claude-code-series-index": 4,
    "ubuntu-gnome-series-index": 5,
}
SERIES_ORDER = {
    "harness-engineering": 0,
    "antigravity-advanced": 1,
    "antigravity": 2,
    "claude-code-advanced": 3,
    "claude-code": 4,
    "ubuntu-gnome": 5,
}


def target_dir(lang: str) -> Path:
    return REPO / f"source-{lang}"


def target_posts_dir(lang: str) -> Path:
    return target_dir(lang) / "_posts"


def state_file(lang: str) -> Path:
    return target_dir(lang) / ".translation-state.json"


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


def load_state(lang: str) -> dict:
    sf = state_file(lang)
    if sf.is_file():
        return json.loads(sf.read_text(encoding="utf-8"))
    return {"version": 1, "lang": lang, "entries": {}}


def save_state(lang: str, state: dict) -> None:
    sf = state_file(lang)
    sf.parent.mkdir(parents=True, exist_ok=True)
    sf.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def sort_key(item: dict):
    slug = item["slug"]
    if slug in INDEX_ORDER:
        return (0, INDEX_ORDER[slug], 0, slug)
    s = item["series"]
    if s in SERIES_ORDER:
        idx = item["series_index"] if item["series_index"] is not None else 999
        return (1, SERIES_ORDER[s], idx, slug)
    return (2, 99, 0, item["date"] or slug)


def allowed_target_langs(fm: dict) -> set[str]:
    raw = fm.get("translate_locales", "").strip()
    if not raw:
        return set(TARGET_LANGS)
    if raw.lower() in ("none", "[]", "false"):
        return set()
    cleaned = raw.strip("[]")
    langs = {tok.strip().strip("\"'").lower() for tok in cleaned.split(",") if tok.strip()}
    return langs & set(TARGET_LANGS)


def scan_posts(lang: str) -> list[dict]:
    state = load_state(lang)
    entries = state.get("entries", {})
    t_posts = target_posts_dir(lang)
    items = []
    for p in sorted(ZH_POSTS.rglob("*.md")):
        rel = p.relative_to(ZH_POSTS).as_posix()
        src_rel = f"source/_posts/{rel}"
        t_path = t_posts / rel
        fm = parse_fm(p)
        if lang not in allowed_target_langs(fm):
            continue
        si_raw = fm.get("series_index", "")
        try:
            si = int(si_raw) if si_raw != "" else None
        except ValueError:
            si = None
        h = sha256_file(p)
        rec = entries.get(rel)
        if not t_path.is_file():
            status = "missing"
        elif rec and rec.get("source_sha256") == h:
            status = "synced"
        else:
            status = "outdated"
        items.append({
            "lang": lang,
            "rel": rel,
            "source": src_rel,
            "target": f"source-{lang}/_posts/{rel}",
            "en_target": f"source-{lang}/_posts/{rel}",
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


def mark_synced(lang: str, paths: list[str]) -> int:
    state = load_state(lang)
    entries = state.setdefault("entries", {})
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    t_posts = target_posts_dir(lang)
    for raw in paths:
        p = Path(raw)
        if not p.is_absolute():
            p = REPO / p
        if not p.is_file():
            print(f"ERROR: source file not found: {raw}", file=sys.stderr)
            return 1
        rel = p.resolve().relative_to(ZH_POSTS.resolve()).as_posix()
        t_path = t_posts / rel
        if not t_path.is_file():
            print(f"ERROR: target [{lang}] file missing: {t_path}", file=sys.stderr)
            return 1
        entries[rel] = {
            "source_sha256": sha256_file(p),
            "target_sha256": sha256_file(t_path),
            "synced_at": now,
        }
        print(f"SYNCED [{lang}]: {rel}")
    save_state(lang, state)
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", default="en", choices=TARGET_LANGS, help="Target language slug (default: en)")
    ap.add_argument("--all-langs", action="store_true", help="Show progress summary across all 7 target languages")
    ap.add_argument("--json", action="store_true", help="Output JSON summary")
    ap.add_argument("--next", type=int, default=0, help="Show next N pending posts for --lang")
    ap.add_argument("--next-tasks", type=int, default=0, help="Show next N (lang, source) pending tasks across all languages")
    ap.add_argument("--mark-synced", nargs="+", metavar="SRC", help="Record source post(s) as synced for --lang")
    args = ap.parse_args()

    if args.mark_synced:
        return mark_synced(args.lang, args.mark_synced)

    if args.next_tasks > 0:
        # Priority order: finish flagship posts across all langs first (article-major order)
        by_lang = {lg: scan_posts(lg) for lg in TARGET_LANGS}
        total_posts = max((len(v) for v in by_lang.values()), default=0)
        tasks = []
        for idx in range(total_posts):
            for lg in TARGET_LANGS:
                if idx >= len(by_lang[lg]):
                    continue
                item = by_lang[lg][idx]
                if item["status"] != "synced":
                    tasks.append(item)
                    if len(tasks) >= args.next_tasks:
                        break
            if len(tasks) >= args.next_tasks:
                break
        if args.json:
            print(json.dumps(tasks, ensure_ascii=False, indent=2))
        else:
            for t in tasks:
                print(f"[{t['lang']:5s}][{t['status']:8s}] {t['source']} -> {t['target']}  ({t['title']})")
        return 0

    if args.all_langs:
        summary = {}
        grand_synced = 0
        grand_total = 0
        for lg in TARGET_LANGS:
            items = scan_posts(lg)
            synced = sum(1 for x in items if x["status"] == "synced")
            pending = len(items) - synced
            grand_synced += synced
            grand_total += len(items)
            summary[lg] = {"synced": synced, "pending": pending, "total": len(items)}
        if args.json:
            print(json.dumps({
                "grand_synced": grand_synced,
                "grand_total": grand_total,
                "grand_pending": grand_total - grand_synced,
                "languages": summary,
            }, ensure_ascii=False, indent=2))
        else:
            print(f"Multilingual translation status: {grand_synced}/{grand_total} synced ({grand_total - grand_synced} pending)")
            for lg, st in summary.items():
                print(f"  {lg:6s}: {st['synced']:2d}/{st['total']} synced ({st['pending']} pending)")
        return 0

    items = scan_posts(args.lang)
    synced = [x for x in items if x["status"] == "synced"]
    pending = [x for x in items if x["status"] != "synced"]

    if args.next > 0:
        subset = pending[: args.next]
        if args.json:
            print(json.dumps(subset, ensure_ascii=False, indent=2))
        else:
            for x in subset:
                print(f"[{args.lang}][{x['status']}] {x['source']}  ({x['title']})")
        return 0

    if args.json:
        print(json.dumps({
            "lang": args.lang,
            "total": len(items),
            "synced": len(synced),
            "pending": len(pending),
            "next_5": pending[:5],
            "items": items,
        }, ensure_ascii=False, indent=2))
    else:
        print(f"Translation status [{args.lang}]: {len(synced)}/{len(items)} synced, {len(pending)} pending")
        for x in pending[:15]:
            print(f"  [{x['status']:8s}] {x['source']} -> {x['title']}")
        if len(pending) > 15:
            print(f"  ... ({len(pending) - 15} more)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
