#!/usr/bin/env python3
"""Mechanical quality gate for 7 target languages & strict bidirectional link isolation."""

import argparse
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
ZH_POSTS = REPO / "source" / "_posts"
TARGET_LANGS = ("en", "ja", "ko", "zh-tw", "es", "fr", "ru")
LOCKED_FM_KEYS = ("date", "updated", "series", "series_index", "sticky", "cover")

CJK_RE = re.compile(r"[\u4e00-\u9fff]")
KANA_RE = re.compile(r"[\u3040-\u30ff]")
HANGUL_RE = re.compile(r"[\uac00-\ud7af]")
CYRILLIC_RE = re.compile(r"[\u0400-\u04ff]")

# Strictly Simplified-only high-frequency characters (audited zero-false-positive vs zh-TW)
STRICT_SIMP_ONLY = set(
    "这们为与从对说还会让没来里过软网数项执简开关设环码调错题决统载"
    "启运态录权离护备转创删选确输显隐换链页标图样语译审实战进经结"
    "计则优跃点线体个万专业东丝两严举义乐习书买乱争亚产亲仅众伟传"
    "伤伪侦偿储儿兑党兰兴养写军农冻凤凭凯击凿刘刚剂剑剧劝办务动劳"
    "势勋励区医华协单卖卫压厌厕厢厦厨县参双发变叶号叹吗吨听员哑哗"
    "哟问团园围国圆圣坏块坚"
)

# High-signal Simplified-only chars that NEVER occur in standard Japanese Shinjitai Kanji
JA_FORBIDDEN_SIMP = set(
    "这们为从说还会让没来里过软网项执简设环码调错题决统载"
    "启运态录离护备创删选确输显隐换链页标样语审进结"
    "计优跃线个万业东丝两严义习书买乱云亚产亲仅众伟"
)

FORBIDDEN_CROSS_LABELS_RE = re.compile(
    r"\[[^\]]*\((?:ZH|Chinese|中文|中国語|중국어|Chino|Chinois|Китайский|на китайском|Кит\.)\)[^\]]*\]\(",
    re.I,
)


def allowed_target_langs(fm: dict) -> set[str]:
    raw = fm.get("translate_locales", "").strip()
    if not raw:
        return set(TARGET_LANGS)
    if raw.lower() in ("none", "[]", "false"):
        return set()
    cleaned = raw.strip("[]")
    langs = {tok.strip().strip("\"'").lower() for tok in cleaned.split(",") if tok.strip()}
    return langs & set(TARGET_LANGS)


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


def analyze_body(body: str, lang: str, zh_code_lines: set[str] | None = None) -> dict:
    in_fence = False
    fences: list[dict] = []
    cur_lang = ""
    cur_lines = 0
    code_lines_set: set[str] = set()
    images: list[str] = []
    h2_count = 0
    mermaid_open = 0
    mermaid_close = 0
    note_open = 0
    note_close = 0
    leaked_lines: list[tuple[int, str]] = []
    leaked_code_lines: list[tuple[int, str]] = []
    kana_count = 0
    hangul_count = 0
    cyrillic_count = 0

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
            code_lines_set.add(line)
            if lang in ("en", "es", "fr", "ko", "ru"):
                if len(CJK_RE.findall(line)) >= 2:
                    leaked_code_lines.append((lineno, stripped[:100]))
            elif lang == "zh-tw":
                simp_hits = [ch for ch in line if ch in STRICT_SIMP_ONLY]
                if len(simp_hits) >= 1:
                    leaked_code_lines.append((lineno, f"[{''.join(simp_hits[:6])}] {stripped[:85]}"))
            elif lang == "ja":
                simp_hits = [ch for ch in line if ch in JA_FORBIDDEN_SIMP]
                if len(simp_hits) >= 1:
                    leaked_code_lines.append((lineno, f"[{''.join(simp_hits[:6])}] {stripped[:85]}"))
                elif (
                    zh_code_lines
                    and line in zh_code_lines
                    and len(CJK_RE.findall(line)) >= 4
                    and not KANA_RE.search(line)
                ):
                    leaked_code_lines.append((lineno, f"[untranslated-zh-code] {stripped[:80]}"))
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

        no_inline_code = re.sub(r"`[^`]+`", "", line)
        kana_count += len(KANA_RE.findall(no_inline_code))
        hangul_count += len(HANGUL_RE.findall(no_inline_code))
        cyrillic_count += len(CYRILLIC_RE.findall(no_inline_code))

        if lang in ("en", "es", "fr", "ko", "ru"):
            cjk_chars = CJK_RE.findall(no_inline_code)
            if len(cjk_chars) >= 4:
                leaked_lines.append((lineno, stripped[:100]))
        elif lang == "zh-tw":
            simp_hits = [ch for ch in no_inline_code if ch in STRICT_SIMP_ONLY]
            if len(simp_hits) >= 2:
                leaked_lines.append((lineno, f"[{''.join(simp_hits[:6])}] {stripped[:85]}"))
        elif lang == "ja":
            simp_hits = [ch for ch in no_inline_code if ch in JA_FORBIDDEN_SIMP]
            if len(simp_hits) >= 2:
                leaked_lines.append((lineno, f"[{''.join(simp_hits[:6])}] {stripped[:85]}"))

    return {
        "unclosed_fence": in_fence,
        "fences": fences,
        "code_lines_set": code_lines_set,
        "images": images,
        "h2_count": h2_count,
        "mermaid_open": mermaid_open,
        "mermaid_close": mermaid_close,
        "note_open": note_open,
        "note_close": note_close,
        "leaked_lines": leaked_lines,
        "leaked_code_lines": leaked_code_lines,
        "kana_count": kana_count,
        "hangul_count": hangul_count,
        "cyrillic_count": cyrillic_count,
    }


def verify_pair(zh_path: Path, lang: str) -> list[str]:
    rel = zh_path.resolve().relative_to(ZH_POSTS.resolve())
    t_path = REPO / f"source-{lang}" / "_posts" / rel
    errors: list[str] = []

    if not t_path.is_file():
        return [f"Missing [{lang}] file: {t_path}"]

    zh_text = zh_path.read_text(encoding="utf-8")
    t_text = t_path.read_text(encoding="utf-8")
    zh_fm, zh_body = split_fm(zh_text)
    t_fm, t_body = split_fm(t_text)

    # 0. Strict N-way language link isolation
    other_prefixes = "|".join(re.escape(lg) for lg in TARGET_LANGS if lg != lang)
    all_prefixes = "|".join(re.escape(lg) for lg in TARGET_LANGS)

    zh_cross = re.findall(rf"\]\(((?:https://hippo0913\.com)?/(?:{all_prefixes})/[^)\s]*)\)", zh_body)
    if zh_cross:
        errors.append(f"Chinese source post links to foreign locale (forbidden): {zh_cross[:3]}")

    t_zh_leaks = re.findall(r"\]\(((?:https://hippo0913\.com)?/\d{4}/\d{2}/\d{2}/[^)\s]+/)\)", t_body)
    if t_zh_leaks:
        errors.append(f"[{lang}] post links to Chinese post URL (use /{lang}/.../): {t_zh_leaks[:3]}")

    t_other_leaks = re.findall(rf"\]\(((?:https://hippo0913\.com)?/(?:{other_prefixes})/[^)\s]*)\)", t_body)
    if t_other_leaks:
        errors.append(f"[{lang}] post links to another locale (forbidden): {t_other_leaks[:3]}")

    label_leaks = FORBIDDEN_CROSS_LABELS_RE.findall(t_body)
    if label_leaks:
        errors.append(f"[{lang}] post contains forbidden cross-language link label: {label_leaks[:3]}")

    # 1. Locked Front Matter fields
    for key in LOCKED_FM_KEYS:
        if zh_fm.get(key) != t_fm.get(key):
            errors.append(f"Front matter '{key}' mismatch: zh={zh_fm.get(key)!r} vs {lang}={t_fm.get(key)!r}")

    title = t_fm.get("title", "")
    desc = t_fm.get("description", "")
    if not title:
        errors.append(f"Missing [{lang}] 'title' in front matter")
    elif lang in ("en", "es", "fr", "ko", "ru") and len(CJK_RE.findall(title)) >= 2:
        errors.append(f"[{lang}] title still contains CJK: {title!r}")
    elif lang == "zh-tw" and any(ch in STRICT_SIMP_ONLY for ch in title):
        hits = "".join(ch for ch in title if ch in STRICT_SIMP_ONLY)
        errors.append(f"[zh-tw] title contains Simplified chars ({hits}): {title!r}")
    elif lang == "ja" and any(ch in JA_FORBIDDEN_SIMP for ch in title):
        hits = "".join(ch for ch in title if ch in JA_FORBIDDEN_SIMP)
        errors.append(f"[ja] title contains Simplified chars ({hits}): {title!r}")

    if desc:
        if lang in ("en", "es", "fr", "ko", "ru") and len(CJK_RE.findall(desc)) >= 2:
            errors.append(f"[{lang}] description still contains CJK: {desc!r}")
        elif lang == "zh-tw" and sum(1 for ch in desc if ch in STRICT_SIMP_ONLY) >= 2:
            errors.append(f"[zh-tw] description contains Simplified chars: {desc!r}")
        elif lang == "ja" and sum(1 for ch in desc if ch in JA_FORBIDDEN_SIMP) >= 2:
            errors.append(f"[ja] description contains Simplified chars: {desc!r}")

    # 2. Structural & code fidelity checks
    z = analyze_body(zh_body, "zh")
    t = analyze_body(t_body, lang, zh_code_lines=z["code_lines_set"])

    if t["unclosed_fence"]:
        errors.append(f"Unclosed fenced code block in [{lang}] post")

    if len(z["fences"]) != len(t["fences"]):
        errors.append(f"Code block count mismatch: zh={len(z['fences'])} vs {lang}={len(t['fences'])}")
    else:
        for idx, (zf, tf) in enumerate(zip(z["fences"], t["fences"]), 1):
            if zf["lang"] != tf["lang"]:
                errors.append(f"Code block #{idx} language mismatch: zh={zf['lang']!r} vs {lang}={tf['lang']!r}")
            if zf["lines"] >= 6 and abs(zf["lines"] - tf["lines"]) > max(3, int(zf["lines"] * 0.15)):
                errors.append(f"Code block #{idx} line count drifted: zh={zf['lines']} vs {lang}={tf['lines']}")

    if z["images"] != t["images"]:
        errors.append(f"Image URL list mismatch:\n  zh={z['images']}\n  {lang}={t['images']}")

    if t["mermaid_open"] != t["mermaid_close"] or t["mermaid_open"] != z["mermaid_open"]:
        errors.append(f"Mermaid tag mismatch: zh={z['mermaid_open']} vs {lang} open={t['mermaid_open']}/close={t['mermaid_close']}")

    if t["note_open"] != t["note_close"] or t["note_open"] != z["note_open"]:
        errors.append(f"Note tag mismatch: zh={z['note_open']} vs {lang} open={t['note_open']}/close={t['note_close']}")

    if z["h2_count"] != t["h2_count"]:
        errors.append(f"H2 (##) section count mismatch: zh={z['h2_count']} vs {lang}={t['h2_count']}")

    if lang == "ja" and t["kana_count"] < 20:
        errors.append(f"[ja] post has suspiciously few Hiragana/Katakana chars ({t['kana_count']})")
    if lang == "ko" and t["hangul_count"] < 20:
        errors.append(f"[ko] post has suspiciously few Hangul chars ({t['hangul_count']})")
    if lang == "ru" and t["cyrillic_count"] < 20:
        errors.append(f"[ru] post has suspiciously few Cyrillic chars ({t['cyrillic_count']})")

    if t["leaked_lines"]:
        sample = "; ".join(f"L{ln}: {txt}" for ln, txt in t["leaked_lines"][:5])
        errors.append(f"Leaked Simplified/CJK prose outside code blocks ({len(t['leaked_lines'])} lines): {sample}")

    if t["leaked_code_lines"]:
        sample = "; ".join(f"L{ln}: {txt}" for ln, txt in t["leaked_code_lines"][:5])
        errors.append(f"Untranslated Simplified/CJK inside code blocks ({len(t['leaked_code_lines'])} lines): {sample}")

    return errors


def verify_lang(lang: str, explicit_sources: list[str], verify_all: bool) -> int:
    t_posts = REPO / f"source-{lang}" / "_posts"
    failed = 0

    if verify_all:
        # Forward scan from Chinese source posts so missing translations NEVER bypass CI
        expected_rels: set[Path] = set()
        for zh_p in sorted(ZH_POSTS.rglob("*.md")):
            rel_under_posts = zh_p.relative_to(ZH_POSTS)
            try:
                zh_fm, _ = split_fm(zh_p.read_text(encoding="utf-8"))
            except Exception as exc:
                failed += 1
                print(f"FAIL [{lang}]: {zh_p.relative_to(REPO)}")
                print(f"  - Cannot parse ZH front matter: {exc}")
                continue
            if lang not in allowed_target_langs(zh_fm):
                continue
            expected_rels.add(rel_under_posts)
            errs = verify_pair(zh_p, lang)
            rel = zh_p.relative_to(REPO)
            if errs:
                failed += 1
                print(f"FAIL [{lang}]: {rel}")
                for err in errs:
                    print(f"  - {err}")
            else:
                print(f"PASS [{lang}]: {rel}")

        # Reverse scan for orphan or disallowed translations
        if t_posts.is_dir():
            for tp in sorted(t_posts.rglob("*.md")):
                rel_under_posts = tp.relative_to(t_posts)
                if rel_under_posts not in expected_rels:
                    failed += 1
                    print(f"FAIL [{lang}]: {tp.relative_to(REPO)}")
                    print(f"  - Orphan or locale-disallowed translation (no matching allowed ZH source)")
        return failed

    for s in explicit_sources:
        p = Path(s)
        zh_p = p if p.is_absolute() else REPO / p
        if not zh_p.is_file():
            failed += 1
            print(f"FAIL [{lang}]: {s}")
            print(f"  - Missing ZH source file: {zh_p}")
            continue
        zh_fm, _ = split_fm(zh_p.read_text(encoding="utf-8"))
        rel_under_posts = zh_p.resolve().relative_to(ZH_POSTS.resolve())
        t_path = t_posts / rel_under_posts
        if lang not in allowed_target_langs(zh_fm):
            if t_path.is_file():
                failed += 1
                print(f"FAIL [{lang}]: {t_path.relative_to(REPO)}")
                print(f"  - Translation exists for locale excluded by translate_locales")
            else:
                print(f"SKIP [{lang}]: {zh_p.relative_to(REPO)} (excluded by translate_locales)")
            continue
        errs = verify_pair(zh_p, lang)
        rel = zh_p.relative_to(REPO)
        if errs:
            failed += 1
            print(f"FAIL [{lang}]: {rel}")
            for err in errs:
                print(f"  - {err}")
        else:
            print(f"PASS [{lang}]: {rel}")
    return failed


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("sources", nargs="*", help="Chinese source post path(s) to verify")
    ap.add_argument("--lang", default="en", choices=TARGET_LANGS, help="Target language slug (default: en)")
    ap.add_argument("--all", action="store_true", help="Verify all existing translations for --lang")
    ap.add_argument("--all-langs", action="store_true", help="Verify all translations across all 7 target languages")
    args = ap.parse_args()

    failed = 0

    if args.all or args.all_langs:
        all_prefixes = "|".join(re.escape(lg) for lg in TARGET_LANGS)
        for zh_all in sorted(ZH_POSTS.rglob("*.md")):
            body = zh_all.read_text(encoding="utf-8")
            leaks = re.findall(rf"\]\(((?:https://hippo0913\.com)?/(?:{all_prefixes})/[^)\s]*)\)", body)
            if leaks:
                failed += 1
                print(f"FAIL (ZH->foreign leak): {zh_all.relative_to(REPO)} -> {leaks[:3]}")

    if args.all_langs:
        for lg in TARGET_LANGS:
            failed += verify_lang(lg, [], True)
        return 1 if failed else 0

    if not args.all and not args.sources:
        ap.print_help()
        return 2

    failed += verify_lang(args.lang, args.sources, args.all)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
