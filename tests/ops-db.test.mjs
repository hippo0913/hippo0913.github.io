import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const OPS_DB_PY = path.resolve('tools/ops_db.py');

function runOpsDb(args) {
  return execFileSync('python3', [OPS_DB_PY, ...args], { encoding: 'utf8' });
}

test('ops_db.py initializes WAL mode, imports scattered JSON queues idempotently, and supports online backup', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-db-test-'));
  try {
    const repo = path.join(tmp, 'repo');
    fs.mkdirSync(path.join(repo, 'republish/automation'), { recursive: true });
    fs.mkdirSync(path.join(repo, 'tools'), { recursive: true });

    fs.writeFileSync(
      path.join(repo, 'republish/publish-queue.json'),
      JSON.stringify({
        items: [
          {
            seq: 1,
            slug: 'demo-post',
            title: 'Demo Post',
            status: 'done',
            zhihu_url: 'https://zhuanlan.zhihu.com/p/1',
            juejin_url: 'https://juejin.cn/post/2',
          },
          {
            seq: 2,
            slug: 'pending-post',
            title: 'Pending Post',
            status: 'pending',
            zhihu_url: '',
            juejin_url: '',
          },
        ],
      }),
    );
    fs.writeFileSync(
      path.join(repo, 'republish/velog-queue.json'),
      JSON.stringify({
        items: [{ seq: 1, slug: 'demo-post', title: 'Demo KO', status: 'done', post_url: 'https://velog.io/@u/demo' }],
      }),
    );
    fs.writeFileSync(path.join(repo, 'republish/automation/.last-run-stats.txt'), '2026-12-16\n');
    fs.writeFileSync(
      path.join(repo, 'tools/optimization-experiments.json'),
      JSON.stringify({ experiments: [{ id: 'exp-1', slug: 'demo-post', locale: 'en', status: 'observing', cooldownUntil: '2026-12-30' }] }),
    );
    fs.writeFileSync(
      path.join(repo, 'tools/comment-feedback-queue.json'),
      JSON.stringify({
        items: [
          {
            id: 'fb-qiita-1',
            platform: 'qiita',
            summaryZh: '正则漏掉 rm -r',
            status: 'closed',
          },
        ],
        pendingBrowserReplies: [
          {
            platform: 'devto',
            commentKey: 'devto:5279989:3phe6',
            articleTitle: 'Agent Harness Tuning',
            author: 'hon6',
            status: 'replied',
          },
        ],
      }),
    );

    const dbPath = path.join(tmp, 'blog-ops.db');
    const imp1 = JSON.parse(runOpsDb(['--db', dbPath, '--repo', repo, 'import-json']));
    assert.equal(imp1.imported.publish_rows, 5); // 2*2 + 1
    assert.equal(imp1.imported.task_runs, 1);
    assert.equal(imp1.imported.comment_events, 2);
    assert.equal(imp1.imported.experiments, 1);

    // Second import must be idempotent (UNIQUE constraints prevent duplicates)
    runOpsDb(['--db', dbPath, '--repo', repo, 'import-json']);
    const stats = JSON.parse(runOpsDb(['--db', dbPath, 'stats']));
    assert.equal(stats.journal_mode.toLowerCase(), 'wal');
    assert.equal(stats.publish_queue.zhihu.done, 1);
    assert.equal(stats.publish_queue.zhihu.pending, 1);
    assert.equal(stats.publish_queue.juejin.done, 1);
    assert.equal(stats.publish_queue.velog.done, 1);
    assert.equal(stats.task_runs, 1);
    assert.equal(stats.comment_events, 2);
    assert.equal(stats.experiments, 1);

    // Record run & verify has-run
    runOpsDb(['--db', dbPath, 'record-run', '--task', 'republish', '--slot', '2026-12-16-19', '--exit-code', '0']);
    runOpsDb(['--db', dbPath, 'has-run', '--task', 'republish', '--slot', '2026-12-16-19']);

    // Online backup with PRAGMA integrity_check and zero WAL/SHM sidecar leftovers
    const backupPath = path.join(tmp, 'backup', 'blog-ops.db');
    const bak = JSON.parse(runOpsDb(['--db', dbPath, 'backup', '--dest', backupPath]));
    assert.equal(bak.integrity_check, 'ok');
    assert.equal(fs.existsSync(backupPath), true);
    assert.deepEqual(fs.readdirSync(path.dirname(backupPath)), ['blog-ops.db']);

    const bakStats = JSON.parse(runOpsDb(['--db', backupPath, 'stats']));
    assert.equal(bakStats.task_runs, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
