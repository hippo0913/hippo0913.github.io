import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  pullStatsFromBranch,
  pushStatsToBranch,
  validateStatsPayloads,
} from '../tools/lib/stats-branch.mjs';

function makeTempGitPair() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stats-branch-test-'));
  const bare = path.join(root, 'remote.git');
  const work = path.join(root, 'work');
  fs.mkdirSync(bare, { recursive: true });
  fs.mkdirSync(work, { recursive: true });

  execFileSync('git', ['init', '--bare', bare], { stdio: 'ignore' });
  execFileSync('git', ['init', '-b', 'master', work], { stdio: 'ignore' });
  execFileSync('git', ['remote', 'add', 'origin', bare], { cwd: work, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: work, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: work, stdio: 'ignore' });
  fs.writeFileSync(path.join(work, 'README.md'), 'hello\n');
  execFileSync('git', ['add', 'README.md'], { cwd: work, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: work, stdio: 'ignore' });
  execFileSync('git', ['push', '-u', 'origin', 'master'], { cwd: work, stdio: 'ignore' });

  return { root, bare, work };
}

function writeSampleStats(work, totalViews = 1234, extraUrl = 'https://juejin.cn/post/123') {
  fs.mkdirSync(path.join(work, 'source/stats'), { recursive: true });
  fs.mkdirSync(path.join(work, 'tools'), { recursive: true });
  fs.writeFileSync(
    path.join(work, 'source/stats/data.json'),
    JSON.stringify({ updatedAt: '2026-12-16 18:45 CST', overview: { totalViews }, sampleUrl: extraUrl }, null, 2) + '\n',
  );
  fs.writeFileSync(
    path.join(work, 'tools/analytics-snapshot.json'),
    JSON.stringify({ capturedAt: '2026-12-16T18:45:00+08:00' }, null, 2) + '\n',
  );
  fs.writeFileSync(
    path.join(work, 'tools/analytics-history.json'),
    JSON.stringify({ entries: [{ date: '2026-12-16', totalViews }] }, null, 2) + '\n',
  );
}

test('pushStatsToBranch creates orphan stats-data branch without altering master and skips identical trees', () => {
  const { root, bare, work } = makeTempGitPair();
  try {
    const masterBefore = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work, encoding: 'utf8' }).trim();
    writeSampleStats(work, 2500);

    const dry = pushStatsToBranch(work, { dryRun: true });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.pushed, false);

    const first = pushStatsToBranch(work, { message: 'init stats' });
    assert.equal(first.pushed, true);
    assert.equal(first.parentTip, null);
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work, encoding: 'utf8' }).trim(), masterBefore);

    // Idempotent second push with unchanged content skips push
    const second = pushStatsToBranch(work, { message: 'repeat' });
    assert.equal(second.skipped, true);
    assert.equal(second.pushed, false);

    // Update and push chains parent commit
    writeSampleStats(work, 2600);
    const third = pushStatsToBranch(work, { message: 'update stats' });
    assert.equal(third.pushed, true);
    assert.equal(third.parentTip, first.commitSha);

    // Fresh clone can pull all 3 files without touching master
    const work2 = path.join(root, 'work2');
    execFileSync('git', ['clone', bare, work2], { stdio: 'ignore' });
    const pulled = pullStatsFromBranch(work2);
    assert.equal(pulled.pulled, true);
    assert.equal(pulled.files.length, 3);
    const data = JSON.parse(fs.readFileSync(path.join(work2, 'source/stats/data.json'), 'utf8'));
    assert.equal(data.overview.totalViews, 2600);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('validateStatsPayloads rejects /spost/ URLs and zero totalViews', () => {
  const { root, work } = makeTempGitPair();
  try {
    writeSampleStats(work, 100, 'https://juejin.cn/spost/999');
    assert.throws(() => validateStatsPayloads(work), /\/spost\//);

    writeSampleStats(work, 0, 'https://juejin.cn/post/999');
    assert.throws(() => validateStatsPayloads(work), /totalViews/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('pullStatsFromBranch supports optional mode when remote branch does not exist yet', () => {
  const { root, work } = makeTempGitPair();
  try {
    const res = pullStatsFromBranch(work, { optional: true });
    assert.equal(res.pulled, false);
    assert.equal(res.tip, null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
