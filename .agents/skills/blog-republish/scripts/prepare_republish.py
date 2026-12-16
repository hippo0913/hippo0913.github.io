#!/usr/bin/env python3
"""Preprocess a Hexo post into normalized Markdown and metadata for multi-platform republishing."""

import json
import os
import re
import sys
from pathlib import Path

SITE_URL = "https://hippo0913.com"

COMPANION_KITS = [
    {
        "repo": "ubuntu-dev-workstation-kit",
        "full_name": "hippo0913/ubuntu-dev-workstation-kit",
        "url": "https://github.com/hippo0913/ubuntu-dev-workstation-kit",
        "path_token": "/linux-tools/",
        "summary": "一键 --dry-run / --restore 可回滚配置脚本（Ubuntu GNOME / Vim 9 / tmux）",
    },
    {
        "repo": "agy-multi-session-kit",
        "full_name": "hippo0913/agy-multi-session-kit",
        "url": "https://github.com/hippo0913/agy-multi-session-kit",
        "path_token": "/antigravity/",
        "summary": "多会话隔离启动器 agyr、MCP 懒加载与 Chrome Tab Group 扩展",
    },
    {
        "repo": "agent-harness-starter",
        "full_name": "hippo0913/agent-harness-starter",
        "url": "https://github.com/hippo0913/agent-harness-starter",
        "path_token": "/ai-tools/",
        "summary": "0 依赖 Hooks 防逃逸护栏、SHA-256 测试防篡改与 --verify 自检脚本",
    },
]


def resolve_companion_kit(rel_source: str, slug: str) -> dict | None:
    norm = "/" + rel_source.replace("\\", "/").lstrip("/")
    for kit in COMPANION_KITS:
        if kit["path_token"] in norm:
            return {
                "repo": kit["repo"],
                "full_name": kit["full_name"],
                "url": kit["url"],
                "summary": kit["summary"],
                "utm_urls": {
                    "zhihu": f"{kit['url']}?utm_source=zhihu&utm_medium=syndication&utm_campaign={slug}",
                    "juejin": f"{kit['url']}?utm_source=juejin&utm_medium=syndication&utm_campaign={slug}",
                },
            }
    return None


def parse_front_matter(text: str) -> tuple[dict, str]:
    match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n(.*)$", text, re.S)
    if not match:
        raise ValueError("Missing YAML front matter")
    raw_fm, body = match.group(1), match.group(2)

    meta: dict = {"tags": [], "categories": []}
    current_list_key: str | None = None

    for line in raw_fm.splitlines():
        if re.match(r"^\s*-\s+", line) and current_list_key:
            item = re.sub(r"^\s*-\s+", "", line).strip().strip("\"'")
            meta[current_list_key].append(item)
            continue

        kv = re.match(r"^([A-Za-z0-9_-]+):\s*(.*)$", line)
        if not kv:
            continue
        key, val = kv.group(1), kv.group(2).strip()
        if key in ("tags", "categories"):
            if val.startswith("[") and val.endswith("]"):
                items = [x.strip().strip("\"'") for x in val[1:-1].split(",") if x.strip()]
                meta[key] = items
                current_list_key = None
            elif not val:
                meta[key] = []
                current_list_key = key
            else:
                meta[key] = [val.strip("\"'")]
                current_list_key = None
        else:
            meta[key] = val.strip("\"'")
            current_list_key = None

    return meta, body


def build_canonical_url(post_path: Path, posts_root: Path, date_str: str) -> str:
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", date_str)
    if not m:
        raise ValueError(f"Invalid date format in front matter: {date_str!r}")
    year, month, day = m.groups()
    rel = post_path.resolve().relative_to(posts_root.resolve()).with_suffix("").as_posix()
    return f"{SITE_URL}/{year}/{month}/{day}/{rel}/"


def rewrite_outside_code_fences(body: str) -> tuple[str, int, bool]:
    """Rewrite relative links/images, strip <!-- more -->, and convert Hexo mermaid tags."""
    out_lines: list[str] = []
    in_fence = False
    in_mermaid_tag = False
    mermaid_count = 0
    has_table = False

    for line in body.splitlines():
        stripped = line.strip()

        if re.match(r"^```", stripped):
            in_fence = not in_fence
            if in_fence and stripped.lower().startswith("```mermaid"):
                mermaid_count += 1
            out_lines.append(line)
            continue

        if not in_fence:
            if stripped == "<!-- more -->":
                continue
            if stripped == "{% mermaid %}":
                in_mermaid_tag = True
                mermaid_count += 1
                out_lines.append("```mermaid")
                continue
            if stripped == "{% endmermaid %}" and in_mermaid_tag:
                in_mermaid_tag = False
                out_lines.append("```")
                continue

        if in_fence or in_mermaid_tag:
            out_lines.append(line)
            continue

        if re.match(r"^\|.+\|\s*$", stripped):
            has_table = True

        # Rewrite Markdown links/images starting with / (but not //)
        line = re.sub(r"(\]\()/(?!/)", rf"\1{SITE_URL}/", line)
        # Rewrite HTML src="/..." or href="/..."
        line = re.sub(r'((?:src|href)=["\'])/(?!/)', rf"\1{SITE_URL}/", line)
        out_lines.append(line)

    normalized = "\n".join(out_lines).strip() + "\n"
    normalized = re.sub(r"\n{3,}", "\n\n", normalized)
    return normalized, mermaid_count, has_table


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: prepare_republish.py <path-to-post.md> [output-root]", file=sys.stderr)
        return 2

    repo_root = Path.cwd()
    posts_root = repo_root / "source" / "_posts"
    post_path = Path(sys.argv[1])
    if not post_path.is_absolute():
        post_path = repo_root / post_path
    if not post_path.is_file():
        print(f"File not found: {post_path}", file=sys.stderr)
        return 1

    output_root = Path(sys.argv[2]) if len(sys.argv) >= 3 else repo_root / "republish"
    slug = post_path.stem

    text = post_path.read_text(encoding="utf-8")
    meta, body = parse_front_matter(text)
    canonical_url = build_canonical_url(post_path, posts_root, meta.get("date", ""))

    cover = meta.get("cover", "")
    cover_url = f"{SITE_URL}{cover}" if cover.startswith("/") else cover

    normalized_body, mermaid_count, has_table = rewrite_outside_code_fences(body)
    images = re.findall(r"!\[[^\]]*\]\(([^)]+)\)", normalized_body)

    out_dir = output_root / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    normalized_path = out_dir / "_normalized.md"
    normalized_path.write_text(normalized_body, encoding="utf-8")

    summary = {
        "slug": slug,
        "source_path": str(post_path.relative_to(repo_root)),
        "normalized_path": str(normalized_path.relative_to(repo_root)),
        "title": meta.get("title", ""),
        "date": meta.get("date", ""),
        "updated": meta.get("updated", ""),
        "description": meta.get("description", ""),
        "categories": meta.get("categories", []),
        "tags": meta.get("tags", []),
        "canonical_url": canonical_url,
        "utm_urls": {
            "zhihu": f"{canonical_url}?utm_source=zhihu&utm_medium=syndication&utm_campaign={slug}",
            "juejin": f"{canonical_url}?utm_source=juejin&utm_medium=syndication&utm_campaign={slug}",
        },
        "companion_kit": resolve_companion_kit(str(post_path.relative_to(repo_root)), slug),
        "cover_url": cover_url,
        "mermaid_blocks": mermaid_count,
        "has_tables": has_table,
        "inline_images": images,
        "body_chars": len(normalized_body),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
