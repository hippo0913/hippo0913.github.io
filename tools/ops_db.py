#!/usr/bin/env python3
"""Unified SQLite (WAL) operational store for hippo0913.github.io.

Consolidates scattered republish queues (`publish-queue.json`, `velog-queue.json`,
`ithome-queue.json`), slot run stamps (`.last-run-*.txt`), comment feedback ledger
(`tools/comment-feedback-queue.json`), and SEO experiments (`tools/optimization-experiments.json`)
into a single ACID database with UNIQUE constraints and online `.backup()` support.

Zero third-party dependencies (Python 3 stdlib `sqlite3`).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sqlite3
import sys
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = REPO_ROOT / "republish" / "automation" / "blog-ops.db"

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS publish_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT NOT NULL,
    slug TEXT NOT NULL,
    seq INTEGER DEFAULT 0,
    source TEXT DEFAULT '',
    title TEXT DEFAULT '',
    series TEXT DEFAULT '',
    canonical_url TEXT DEFAULT '',
    source_hash TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    post_url TEXT DEFAULT '',
    published_at TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    extra_json TEXT DEFAULT '{}',
    updated_at TEXT NOT NULL,
    UNIQUE(platform, slug)
);

CREATE TABLE IF NOT EXISTS task_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task TEXT NOT NULL,
    slot_key TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'success',
    exit_code INTEGER NOT NULL DEFAULT 0,
    detail TEXT DEFAULT '',
    recorded_at TEXT NOT NULL,
    UNIQUE(task, slot_key)
);

CREATE TABLE IF NOT EXISTS comment_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT NOT NULL,
    comment_id TEXT NOT NULL,
    slug TEXT DEFAULT '',
    kind TEXT DEFAULT 'feedback',
    status TEXT DEFAULT 'pending',
    summary TEXT DEFAULT '',
    payload_json TEXT DEFAULT '{}',
    updated_at TEXT NOT NULL,
    UNIQUE(platform, comment_id)
);

CREATE TABLE IF NOT EXISTS experiments (
    exp_id TEXT PRIMARY KEY,
    slug TEXT DEFAULT '',
    locale TEXT DEFAULT 'zh-CN',
    status TEXT DEFAULT 'observing',
    cooldown_until TEXT DEFAULT '',
    payload_json TEXT DEFAULT '{}',
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_publish_queue_status ON publish_queue(platform, status);
CREATE INDEX IF NOT EXISTS idx_task_runs_task ON task_runs(task, recorded_at);
CREATE INDEX IF NOT EXISTS idx_experiments_status ON experiments(status, cooldown_until);
"""


def now_cst_iso() -> str:
    tz = dt.timezone(dt.timedelta(hours=8))
    return dt.datetime.now(tz).replace(microsecond=0).isoformat()


def open_db(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=10000;")
    conn.executescript(SCHEMA_SQL)
    return conn


def _read_json(path: Path) -> Any:
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def _upsert_publish_row(
    conn: sqlite3.Connection,
    *,
    platform: str,
    slug: str,
    seq: int,
    source: str,
    title: str,
    series: str,
    canonical_url: str,
    source_hash: str,
    status: str,
    post_url: str,
    published_at: str,
    notes: str,
    extra: dict[str, Any],
    stamp: str,
) -> None:
    if not slug:
        return
    conn.execute(
        """
        INSERT INTO publish_queue (
            platform, slug, seq, source, title, series, canonical_url,
            source_hash, status, post_url, published_at, notes, extra_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(platform, slug) DO UPDATE SET
            seq = excluded.seq,
            source = excluded.source,
            title = excluded.title,
            series = excluded.series,
            canonical_url = excluded.canonical_url,
            source_hash = excluded.source_hash,
            status = excluded.status,
            post_url = CASE WHEN excluded.post_url != '' THEN excluded.post_url ELSE publish_queue.post_url END,
            published_at = CASE WHEN excluded.published_at != '' THEN excluded.published_at ELSE publish_queue.published_at END,
            notes = excluded.notes,
            extra_json = excluded.extra_json,
            updated_at = excluded.updated_at
        """,
        (
            platform,
            slug,
            int(seq or 0),
            source or "",
            title or "",
            series or "",
            canonical_url or "",
            source_hash or "",
            status or "pending",
            post_url or "",
            published_at or "",
            notes or "",
            json.dumps(extra, ensure_ascii=False),
            stamp,
        ),
    )


def import_all_json(conn: sqlite3.Connection, repo_root: Path) -> dict[str, int]:
    stamp = now_cst_iso()
    counts = {"publish_rows": 0, "task_runs": 0, "comment_events": 0, "experiments": 0}

    # 1. Dual-platform queue: republish/publish-queue.json (Zhihu + Juejin)
    pq = _read_json(repo_root / "republish" / "publish-queue.json")
    if isinstance(pq, dict) and isinstance(pq.get("items"), list):
        for item in pq["items"]:
            slug = str(item.get("slug") or "").strip()
            if not slug:
                continue
            for platform, url_key in (("zhihu", "zhihu_url"), ("juejin", "juejin_url")):
                post_url = str(item.get(url_key) or "").strip()
                item_status = str(item.get("status") or "pending")
                plat_status = "done" if post_url else ("pending" if item_status in ("partial", "pending") else item_status)
                _upsert_publish_row(
                    conn,
                    platform=platform,
                    slug=slug,
                    seq=int(item.get("seq") or 0),
                    source=str(item.get("source") or ""),
                    title=str(item.get("title") or ""),
                    series=str(item.get("series") or ""),
                    canonical_url=str(item.get("canonical_url") or ""),
                    source_hash=str(item.get("source_hash") or ""),
                    status=plat_status,
                    post_url=post_url,
                    published_at=str(item.get("published_at") or ""),
                    notes=str(item.get("notes") or ""),
                    extra={"queue": "publish-queue.json", "overall_status": item_status},
                    stamp=stamp,
                )
                counts["publish_rows"] += 1

    # 2. Single-platform queues: velog-queue.json & ithome-queue.json
    for platform, fname in (("velog", "velog-queue.json"), ("ithome", "ithome-queue.json")):
        data = _read_json(repo_root / "republish" / fname)
        if isinstance(data, dict) and isinstance(data.get("items"), list):
            for item in data["items"]:
                slug = str(item.get("slug") or "").strip()
                if not slug:
                    continue
                _upsert_publish_row(
                    conn,
                    platform=platform,
                    slug=slug,
                    seq=int(item.get("seq") or 0),
                    source=str(item.get("source") or ""),
                    title=str(item.get("title") or ""),
                    series=str(item.get("series") or ""),
                    canonical_url=str(item.get("canonical_url") or ""),
                    source_hash=str(item.get("source_hash") or ""),
                    status=str(item.get("status") or "pending"),
                    post_url=str(item.get("post_url") or ""),
                    published_at=str(item.get("published_at") or ""),
                    notes=str(item.get("notes") or ""),
                    extra={"queue": fname, "platform_series": item.get("platform_series") or ""},
                    stamp=stamp,
                )
                counts["publish_rows"] += 1

    # 3. Last-run slot stamps: republish/automation/.last-run-*.txt
    auto_dir = repo_root / "republish" / "automation"
    if auto_dir.is_dir():
        for stamp_file in sorted(auto_dir.glob(".last-run-*.txt")):
            task = stamp_file.name.removeprefix(".last-run-").removesuffix(".txt")
            slot_key = stamp_file.read_text(encoding="utf-8").strip()
            if task and slot_key:
                conn.execute(
                    """
                    INSERT INTO task_runs (task, slot_key, status, exit_code, detail, recorded_at)
                    VALUES (?, ?, 'success', 0, 'imported from .last-run stamp', ?)
                    ON CONFLICT(task, slot_key) DO NOTHING
                    """,
                    (task, slot_key, stamp),
                )
                counts["task_runs"] += 1

    # 4. Comment feedback ledger: tools/comment-feedback-queue.json
    cfq = _read_json(repo_root / "tools" / "comment-feedback-queue.json")
    if isinstance(cfq, dict):
        for bucket, kind in (("replied", "reply"), ("items", "feedback"), ("pendingBrowserReplies", "browser_pending")):
            rows = cfq.get(bucket)
            if isinstance(rows, dict):
                iter_rows = [{"comment_id": k, **(v if isinstance(v, dict) else {"value": v})} for k, v in rows.items()]
            elif isinstance(rows, list):
                iter_rows = rows
            else:
                iter_rows = []
            for entry in iter_rows:
                if not isinstance(entry, dict):
                    continue
                platform = str(entry.get("platform") or "unknown")
                cid = str(
                    entry.get("comment_id")
                    or entry.get("commentId")
                    or entry.get("id")
                    or entry.get("commentKey")
                    or entry.get("key")
                    or ""
                ).strip()
                if not cid:
                    continue
                conn.execute(
                    """
                    INSERT INTO comment_events (platform, comment_id, slug, kind, status, summary, payload_json, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(platform, comment_id) DO UPDATE SET
                        status = excluded.status,
                        summary = excluded.summary,
                        payload_json = excluded.payload_json,
                        updated_at = excluded.updated_at
                    """,
                    (
                        platform,
                        cid,
                        str(entry.get("slug") or ""),
                        kind,
                        str(entry.get("status") or ("replied" if kind == "reply" else "pending")),
                        str(
                            entry.get("summary")
                            or entry.get("summaryZh")
                            or entry.get("reason")
                            or entry.get("articleTitle")
                            or entry.get("reply")
                            or ""
                        )[:300],
                        json.dumps(entry, ensure_ascii=False),
                        stamp,
                    ),
                )
                counts["comment_events"] += 1

    # 5. SEO optimization experiments: tools/optimization-experiments.json
    exps = _read_json(repo_root / "tools" / "optimization-experiments.json")
    if isinstance(exps, dict) and isinstance(exps.get("experiments"), list):
        for idx, exp in enumerate(exps["experiments"]):
            if not isinstance(exp, dict):
                continue
            exp_id = str(exp.get("id") or f"{exp.get('slug', 'exp')}:{exp.get('locale', 'zh-CN')}:{idx}")
            conn.execute(
                """
                INSERT INTO experiments (exp_id, slug, locale, status, cooldown_until, payload_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(exp_id) DO UPDATE SET
                    status = excluded.status,
                    cooldown_until = excluded.cooldown_until,
                    payload_json = excluded.payload_json,
                    updated_at = excluded.updated_at
                """,
                (
                    exp_id,
                    str(exp.get("slug") or ""),
                    str(exp.get("locale") or "zh-CN"),
                    str(exp.get("status") or "observing"),
                    str(exp.get("cooldownUntil") or ""),
                    json.dumps(exp, ensure_ascii=False),
                    stamp,
                ),
            )
            counts["experiments"] += 1

    conn.commit()
    return counts


def record_run(conn: sqlite3.Connection, task: str, slot_key: str, exit_code: int, detail: str = "") -> None:
    status = "success" if exit_code == 0 else "failed"
    conn.execute(
        """
        INSERT INTO task_runs (task, slot_key, status, exit_code, detail, recorded_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(task, slot_key) DO UPDATE SET
            status = excluded.status,
            exit_code = excluded.exit_code,
            detail = excluded.detail,
            recorded_at = excluded.recorded_at
        """,
        (task, slot_key, status, int(exit_code), detail, now_cst_iso()),
    )
    conn.commit()


def collect_stats(conn: sqlite3.Connection) -> dict[str, Any]:
    queue_summary: dict[str, dict[str, int]] = {}
    for row in conn.execute("SELECT platform, status, COUNT(*) AS cnt FROM publish_queue GROUP BY platform, status"):
        queue_summary.setdefault(row["platform"], {})[row["status"]] = row["cnt"]
    journal_mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
    return {
        "journal_mode": journal_mode,
        "publish_queue": queue_summary,
        "task_runs": conn.execute("SELECT COUNT(*) FROM task_runs").fetchone()[0],
        "comment_events": conn.execute("SELECT COUNT(*) FROM comment_events").fetchone()[0],
        "experiments": conn.execute("SELECT COUNT(*) FROM experiments").fetchone()[0],
    }


def backup_db(src_path: Path, dest_path: Path) -> str:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".blog-ops-backup-", suffix=".db", dir=str(dest_path.parent))
    os.close(fd)
    tmp_path = Path(tmp_name)
    src_conn = None
    dst_conn = None
    try:
        src_conn = open_db(src_path)
        dst_conn = sqlite3.connect(str(tmp_path))
        src_conn.backup(dst_conn)
        dst_conn.execute("PRAGMA journal_mode=DELETE;")
        check = dst_conn.execute("PRAGMA integrity_check;").fetchone()[0]
        if check != "ok":
            raise RuntimeError(f"SQLite backup integrity_check failed: {check}")
        dst_conn.close()
        dst_conn = None
        src_conn.close()
        src_conn = None
        for suffix in ("-wal", "-shm"):
            sidecar = Path(f"{tmp_path}{suffix}")
            if sidecar.exists():
                sidecar.unlink()
        os.replace(tmp_path, dest_path)
        return "ok"
    except Exception:
        if dst_conn is not None:
            dst_conn.close()
        if src_conn is not None:
            src_conn.close()
        for p in (tmp_path, Path(f"{tmp_path}-wal"), Path(f"{tmp_path}-shm")):
            if p.exists():
                p.unlink()
        raise


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Unified SQLite (WAL) ops database CLI")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="Path to SQLite DB file")
    parser.add_argument("--repo", type=Path, default=REPO_ROOT, help="Repository root for JSON imports")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("init", help="Initialize schema and WAL mode")
    sub.add_parser("import-json", help="Idempotently import existing JSON queues & state into SQLite")
    sub.add_parser("stats", help="Print JSON summary of all operational tables")

    p_rec = sub.add_parser("record-run", help="Record task slot execution status")
    p_rec.add_argument("--task", required=True)
    p_rec.add_argument("--slot", required=True)
    p_rec.add_argument("--exit-code", type=int, default=0)
    p_rec.add_argument("--detail", default="")

    p_has = sub.add_parser("has-run", help="Exit 0 if task slot already succeeded, 1 otherwise")
    p_has.add_argument("--task", required=True)
    p_has.add_argument("--slot", required=True)

    p_bak = sub.add_parser("backup", help="Online consistent SQLite backup with integrity_check")
    p_bak.add_argument("--dest", type=Path, required=True)

    args = parser.parse_args(argv)

    if args.cmd == "backup":
        status = backup_db(args.db, args.dest)
        print(json.dumps({"backed_up": str(args.dest), "integrity_check": status}, ensure_ascii=False))
        return 0

    with open_db(args.db) as conn:
        if args.cmd == "init":
            print(json.dumps({"initialized": str(args.db), "journal_mode": conn.execute("PRAGMA journal_mode;").fetchone()[0]}))
            return 0
        if args.cmd == "import-json":
            counts = import_all_json(conn, args.repo)
            print(json.dumps({"db": str(args.db), "imported": counts}, ensure_ascii=False))
            return 0
        if args.cmd == "record-run":
            record_run(conn, args.task, args.slot, args.exit_code, args.detail)
            print(json.dumps({"recorded": {"task": args.task, "slot": args.slot, "exit_code": args.exit_code}}))
            return 0
        if args.cmd == "has-run":
            row = conn.execute(
                "SELECT 1 FROM task_runs WHERE task = ? AND slot_key = ? AND status = 'success' LIMIT 1",
                (args.task, args.slot),
            ).fetchone()
            return 0 if row else 1
        if args.cmd == "stats":
            print(json.dumps(collect_stats(conn), ensure_ascii=False, indent=2))
            return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
