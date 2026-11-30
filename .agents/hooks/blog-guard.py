#!/usr/bin/env python3
"""Project-level AGY hook for hippo0913.github.io (Hexo + Butterfly).

Modes:
  pre-tool: PreToolUse (run_command) guard blocking `git add .`/`-A`/`--all` and `hexo server`.
  stop:     Stop hook performing fast (<3s) incremental checks on changed source/_posts/**/*.md.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys

REPO_ROOT = Path(__file__).resolve().parents[2]

SHELLS = {"sh", "bash", "zsh", "dash", "ksh"}
WRAPPERS = {"env", "command", "exec", "nohup", "nice", "timeout", "stdbuf", "npx"}
CONTROL = {"if", "then", "else", "elif", "while", "until", "do", "!", "{"}
ASSIGNMENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")

GIT_VALUE_OPTS = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--super-prefix", "--config-env"}
GIT_ADD_FORBIDDEN = {".", "./", "-A", "--all", "--no-ignore-removal"}

NOTE_TIP_RE = re.compile(r"\{%\s*note\s+tip\b", re.IGNORECASE)
FENCE_RE = re.compile(r"^\s*(?:```|~~~)")
IMG_MD_RE = re.compile(r"!\[[^\]]*\]\((/img/[^)\s\"']+)(?:\s+[\"'][^\"']*[\"'])?\)")
IMG_HTML_RE = re.compile(r"""(?:src|href)\s*=\s*["'](/img/[^"']+)["']""", re.IGNORECASE)

REDACTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("本机真实路径 (/home/yy 或 /Users/yy)", re.compile(r"(?:/home/yy|/Users/yy)(?:/|\b)")),
    ("私有网段 IP", re.compile(r"\b(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b")),
    ("疑似明文密钥/Token", re.compile(r"\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b")),
    ("疑似私钥块", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
]

DENY_GIT_ADD = (
    "AGENTS.md 禁止在博客仓库执行 git add . / -A / --all（易误暂存无关未跟踪文件）；"
    "请显式指定本次改动路径，例如 git add source/_posts/... source/img/..."
)
DENY_HEXO_SERVER = (
    "AGENTS.md 规定博客仓库不接受本地预览，禁止启动 hexo server / npm run server；"
    "请仅使用 ./node_modules/.bin/hexo generate 验证构建。"
)


def split_segments(command: str) -> list[list[str]]:
    try:
        lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|(){}\n")
        lexer.whitespace = " \t\r"
        lexer.whitespace_split = True
        tokens = list(lexer)
    except ValueError:
        tokens = command.split()

    segments: list[list[str]] = []
    cur: list[str] = []
    for tok in tokens:
        if tok and all(c in ";&|(){}\n" for c in tok):
            if cur:
                segments.append(cur)
                cur = []
        else:
            cur.append(tok)
    if cur:
        segments.append(cur)
    return segments


def check_segment(words: list[str], depth: int = 0) -> str | None:
    if depth > 4:
        return None
    while words and (words[0] in CONTROL or ASSIGNMENT_RE.match(words[0])):
        words = words[1:]
    if not words:
        return None

    prog = os.path.basename(words[0]).lower()
    args = words[1:]

    if prog in WRAPPERS:
        val_opts = {
            "env": {"-u", "--unset", "-C", "--chdir"},
            "exec": {"-a"},
            "nice": {"-n", "--adjustment"},
            "timeout": {"-k", "--kill-after", "-s", "--signal"},
            "stdbuf": {"-i", "-o", "-e"},
        }.get(prog, set())
        while args:
            opt = args[0]
            if opt in val_opts:
                args = args[2:]
            elif opt.startswith("-") or ASSIGNMENT_RE.match(opt):
                args = args[1:]
            else:
                break
        if prog == "timeout" and args:
            args = args[1:]
        return check_segment(args, depth + 1)

    if prog in SHELLS:
        for i, opt in enumerate(args):
            if opt.startswith("--command="):
                return inspect_command(opt.split("=", 1)[1], depth + 1)
            if opt.startswith("-") and not opt.startswith("--") and "c" in opt and i + 1 < len(args):
                return inspect_command(args[i + 1], depth + 1)
        return None

    if prog == "git":
        i = 0
        while i < len(args) and args[i].startswith("-"):
            if args[i] in GIT_VALUE_OPTS:
                i += 2
            else:
                i += 1
        if i < len(args) and args[i] == "add":
            add_args = args[i + 1 :]
            for a in add_args:
                if a in GIT_ADD_FORBIDDEN:
                    return DENY_GIT_ADD
                if a.startswith("-") and not a.startswith("--") and "A" in a[1:]:
                    return DENY_GIT_ADD
        return None

    if prog == "hexo":
        if args and args[0] in {"server", "s"}:
            return DENY_HEXO_SERVER
        return None

    if prog in {"npm", "pnpm", "yarn"}:
        rest = [a for a in args if not a.startswith("-")]
        if rest[:2] == ["exec", "hexo"] and len(rest) >= 3 and rest[2] in {"server", "s"}:
            return DENY_HEXO_SERVER
        if rest[:1] == ["hexo"] and len(rest) >= 2 and rest[1] in {"server", "s"}:
            return DENY_HEXO_SERVER
        if rest[:2] == ["run", "server"] or rest[:1] == ["server"]:
            return DENY_HEXO_SERVER
        return None

    return None


def inspect_command(command: str, depth: int = 0) -> str | None:
    if depth > 4 or not command:
        return None
    for seg in split_segments(command):
        reason = check_segment(seg, depth)
        if reason:
            return reason
    return None


def handle_pre_tool(payload: dict) -> dict:
    tc = payload.get("toolCall") or {}
    args = tc.get("args") if isinstance(tc, dict) else {}
    cmd = args.get("CommandLine") if isinstance(args, dict) else ""
    if isinstance(cmd, str):
        reason = inspect_command(cmd)
        if reason:
            return {"decision": "deny", "reason": reason}
    return {"decision": "allow"}


def changed_post_files(repo_root: Path) -> list[Path]:
    try:
        res = subprocess.run(
            ["git", "-C", str(repo_root), "--no-optional-locks", "status", "--porcelain=v1", "-uall", "--", "source/_posts"],
            capture_output=True,
            text=True,
            timeout=2.0,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return []
    if res.returncode != 0:
        return []

    files: list[Path] = []
    for line in res.stdout.splitlines():
        if len(line) < 4:
            continue
        xy = line[:2]
        if "D" in xy:
            continue
        raw_path = line[3:].strip()
        if " -> " in raw_path:
            raw_path = raw_path.split(" -> ", 1)[1]
        if raw_path.startswith('"') and raw_path.endswith('"'):
            try:
                raw_path = json.loads(raw_path)
            except ValueError:
                raw_path = raw_path.strip('"')
        if not raw_path.endswith(".md"):
            continue
        full = repo_root / raw_path
        if full.is_file():
            files.append(full)
    return files


def parse_frontmatter(lines: list[str]) -> tuple[dict[str, str], int, list[str]]:
    """Return (fields, body_start_idx, errors)."""
    if not lines or lines[0].strip() != "---":
        return {}, 0, ["缺少开头的 YAML Front Matter (---)"]
    end_idx = -1
    for i in range(1, min(len(lines), 120)):
        if lines[i].strip() == "---":
            end_idx = i
            break
    if end_idx == -1:
        return {}, 0, ["Front Matter 未正常闭合（缺少结束 ---）"]

    fields: dict[str, str] = {}
    fm_lines = lines[1:end_idx]
    idx = 0
    while idx < len(fm_lines):
        line = fm_lines[idx]
        m = re.match(r"^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$", line)
        if m:
            key = m.group(1)
            val = m.group(2).strip()
            if not val:
                items = []
                j = idx + 1
                while j < len(fm_lines) and re.match(r"^\s+-\s+\S+", fm_lines[j]):
                    items.append(fm_lines[j].strip()[1:].strip())
                    j += 1
                if items:
                    val = ", ".join(items)
                idx = j
                fields[key] = val
                continue
            fields[key] = val
        idx += 1

    errors: list[str] = []
    for req in ("title", "date", "categories"):
        v = fields.get(req, "").strip()
        if not v or v in {"[]", '""', "''"}:
            errors.append(f"Front Matter 缺少必填字段 `{req}`")
    return fields, end_idx + 1, errors


def check_post(repo_root: Path, path: Path) -> list[str]:
    rel = path.relative_to(repo_root).as_posix()
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return []

    lines = text.splitlines()
    issues: list[str] = []

    fields, body_start, fm_errors = parse_frontmatter(lines)
    for err in fm_errors:
        issues.append(f"{rel}: {err}")

    cover = fields.get("cover", "").strip().strip("'\"")
    if cover.startswith("/img/"):
        clean_cover = cover.split("?", 1)[0].split("#", 1)[0]
        if not (repo_root / "source" / clean_cover.lstrip("/")).is_file():
            issues.append(f"{rel}: Front Matter cover 图片不存在 ({clean_cover})")

    in_fence = False
    for lineno, line in enumerate(lines[body_start:], start=body_start + 1):
        if FENCE_RE.match(line):
            in_fence = not in_fence
            continue
        if not in_fence:
            if NOTE_TIP_RE.search(line):
                issues.append(f"{rel}:{lineno}: 禁止使用 `{{% note tip %}}`（Butterfly 5 无 tip 样式，请改用 info/primary/warning）")
            for pattern in (IMG_MD_RE, IMG_HTML_RE):
                for m in pattern.finditer(line):
                    raw_img = m.group(1).split("?", 1)[0].split("#", 1)[0]
                    if not (repo_root / "source" / raw_img.lstrip("/")).is_file():
                        issues.append(f"{rel}:{lineno}: 引用图片不存在 ({raw_img})")

    # Redaction check across whole file (including code blocks)
    for lineno, line in enumerate(lines, start=1):
        for label, pat in REDACTION_PATTERNS:
            m = pat.search(line)
            if m:
                issues.append(f"{rel}:{lineno}: 脱敏检查命中 {label} (`{m.group(0)}`)")

    return issues


MUTATING_TOOLS = {
    "write_file",
    "edit_file",
    "run_command",
    "write_to_file",
    "replace_file_content",
    "multi_replace_file_content",
    "multi_edit",
}


def inspect_current_turn(payload: dict) -> tuple[bool, bool, bool]:
    """Return (has_transcript, already_blocked_this_turn, has_mutating_tool)."""
    raw = str(payload.get("transcriptPath") or payload.get("transcript_path") or "").strip()
    if not raw:
        return False, False, True
    tp = Path(raw)
    if not tp.is_file():
        return False, False, True
    try:
        size = tp.stat().st_size
        with tp.open("rb") as f:
            if size > 262144:
                f.seek(size - 262144)
                f.readline()
            chunk = f.read().decode("utf-8", errors="ignore")
    except OSError:
        return False, False, True

    already_blocked = False
    has_mutating = False
    saw_user_input = False
    for line in reversed(chunk.splitlines()):
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        if not isinstance(rec, dict):
            continue
        rec_type = rec.get("type")
        if rec_type == "USER_INPUT":
            saw_user_input = True
            break
        if rec_type == "SYSTEM_MESSAGE":
            content = str(rec.get("content") or "")
            if "Stop hook blocked termination:" in content or "博客质量门禁拦截" in content:
                already_blocked = True
        elif rec_type == "PLANNER_RESPONSE":
            for tc in rec.get("tool_calls") or []:
                if isinstance(tc, dict) and str(tc.get("name") or "") in MUTATING_TOOLS:
                    has_mutating = True
    if not saw_user_input:
        return True, already_blocked, True
    return True, already_blocked, has_mutating


def handle_stop(payload: dict, repo_root: Path) -> dict:
    if payload.get("continuationActive") or payload.get("continuation_active"):
        return {}
    reason = str(payload.get("terminationReason") or "")
    if reason and reason != "NO_TOOL_CALL":
        return {}

    has_transcript, already_blocked, has_mutating = inspect_current_turn(payload)
    if already_blocked:
        return {}
    if has_transcript and not has_mutating:
        return {}

    posts = changed_post_files(repo_root)
    if not posts:
        return {}

    all_issues: list[str] = []
    for post in posts:
        all_issues.extend(check_post(repo_root, post))

    if not all_issues:
        return {}

    preview = "\n".join(f"- {item}" for item in all_issues[:15])
    extra = f"\n（共 {len(all_issues)} 项，仅显示前 15 项）" if len(all_issues) > 15 else ""
    return {
        "decision": "continue",
        "reason": f"博客质量门禁拦截（仅增量检查已改动文章）：\n{preview}{extra}\n请修复上述问题后再结束回合。",
    }


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        payload = json.load(sys.stdin)
        if not isinstance(payload, dict):
            payload = {}
    except Exception:
        payload = {}

    if mode == "pre-tool":
        out = handle_pre_tool(payload)
    elif mode == "stop":
        repo_override = os.environ.get("BLOG_GUARD_REPO_ROOT")
        repo_root = Path(repo_override).resolve() if repo_override else REPO_ROOT
        out = handle_stop(payload, repo_root)
    else:
        out = {}

    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
