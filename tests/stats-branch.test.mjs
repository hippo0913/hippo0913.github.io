import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isNonFastForwardPushError,
  pullStatsFromBranch,
  pushStatsToBranch,
  STATS_FILES,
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

function installConcurrentPushHook({ root, bare, work, conflictsToInject, concurrentViewsBase = 9000 }) {
  const peer = path.join(root, 'peer');
  execFileSync('git', ['clone', bare, peer], { stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Peer'], { cwd: peer, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'peer@example.com'], { cwd: peer, stdio: 'ignore' });

  const hooksDir = path.join(root, 'hooks');
  fs.mkdirSync(hooksDir, { recursive: true });
  const counterFile = path.join(root, 'push-attempts.txt');
  const injectedTipsFile = path.join(root, 'injected-tips.txt');
  const hookPath = path.join(hooksDir, 'pre-push');

  // Inside pre-push (after client computed old/new refs, before receive-pack locks ref),
  // have a peer repo push a newer commit to stats-data to trigger a genuine non-fast-forward rejection.
  const hookScript = `#!/usr/bin/env bash
set -euo pipefail
COUNT=0
if [ -f "${counterFile}" ]; then
  COUNT=$(cat "${counterFile}")
fi
COUNT=$((COUNT + 1))
echo "$COUNT" > "${counterFile}"
if [ "$COUNT" -le "${conflictsToInject}" ]; then
  VIEWS=$(( ${concurrentViewsBase} + COUNT ))
  mkdir -p "${peer}/source/stats" "${peer}/tools"
  cat > "${peer}/source/stats/data.json" <<EOF
{"updatedAt":"2026-12-16 18:45 CST","overview":{"totalViews":\${VIEWS}},"sampleUrl":"https://juejin.cn/post/123"}
EOF
  cat > "${peer}/tools/analytics-snapshot.json" <<EOF
{"capturedAt":"2026-12-16T18:45:00+08:00"}
EOF
  cat > "${peer}/tools/analytics-history.json" <<EOF
{"entries":[{"date":"2026-12-16","totalViews":\${VIEWS}}]}
EOF
  cd "${peer}"
  git fetch --no-tags origin refs/heads/stats-data:refs/remotes/origin/stats-data >/dev/null 2>&1 || true
  PARENT=$(git rev-parse --verify refs/remotes/origin/stats-data 2>/dev/null || true)
  B1=$(git hash-object -w "${peer}/source/stats/data.json")
  B2=$(git hash-object -w "${peer}/tools/analytics-snapshot.json")
  B3=$(git hash-object -w "${peer}/tools/analytics-history.json")
  TREE=$(printf "100644 blob %s\\tdata.json\\n100644 blob %s\\tanalytics-snapshot.json\\n100644 blob %s\\tanalytics-history.json\\n" "$B1" "$B2" "$B3" | git mktree)
  if [ -n "$PARENT" ]; then
    COMMIT=$(git commit-tree "$TREE" -p "$PARENT" -m "peer concurrent push $COUNT")
  else
    COMMIT=$(git commit-tree "$TREE" -m "peer concurrent push $COUNT")
  fi
  git push origin "$COMMIT:refs/heads/stats-data" >/dev/null 2>&1
  echo "$COMMIT" >> "${injectedTipsFile}"
fi
`;
  fs.writeFileSync(hookPath, hookScript, { mode: 0o755 });
  execFileSync('git', ['config', 'core.hooksPath', hooksDir], { cwd: work, stdio: 'ignore' });
  return { counterFile, injectedTipsFile };
}

test('pushStatsToBranch retries up to 2 times on non-fast-forward rejection by re-fetching tip and rebuilding commit', () => {
  const { root, bare, work } = makeTempGitPair();
  try {
    writeSampleStats(work, 2500);
    const init = pushStatsToBranch(work, { message: 'init stats' });
    assert.equal(init.pushed, true);

    const { counterFile, injectedTipsFile } = installConcurrentPushHook({
      root,
      bare,
      work,
      conflictsToInject: 2,
    });

    writeSampleStats(work, 2700);
    const res = pushStatsToBranch(work, { message: 'update after 2 conflicts' });
    assert.equal(res.pushed, true);
    assert.equal(res.retries, 2);

    const attempts = Number(fs.readFileSync(counterFile, 'utf8').trim());
    assert.equal(attempts, 3);

    const injectedTips = fs.readFileSync(injectedTipsFile, 'utf8').trim().split('\n');
    assert.equal(injectedTips.length, 2);
    // Final commit must chain directly onto the latest concurrent remote tip
    assert.equal(res.parentTip, injectedTips[1]);

    const remoteTip = execFileSync('git', ['rev-parse', 'refs/heads/stats-data'], {
      cwd: bare,
      encoding: 'utf8',
    }).trim();
    assert.equal(remoteTip, res.commitSha);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('pushStatsToBranch fails after exhausting max 2 retries on persistent non-fast-forward conflicts', () => {
  const { root, bare, work } = makeTempGitPair();
  try {
    writeSampleStats(work, 2500);
    pushStatsToBranch(work, { message: 'init stats' });

    const { counterFile } = installConcurrentPushHook({
      root,
      bare,
      work,
      conflictsToInject: 5,
    });

    writeSampleStats(work, 2800);
    assert.throws(
      () => pushStatsToBranch(work, { message: 'persistent conflict' }),
      /non-fast-forward|fetch first|rejected/i,
    );

    // 1 initial attempt + 2 retries = 3 total push attempts
    const attempts = Number(fs.readFileSync(counterFile, 'utf8').trim());
    assert.equal(attempts, 3);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('pushStatsToBranch does not retry on non-fast-forward-unrelated push errors', () => {
  const { root, work } = makeTempGitPair();
  try {
    writeSampleStats(work, 2500);
    const counterFile = path.join(root, 'non-nff-attempts.txt');
    const hooksDir = path.join(root, 'hooks-err');
    fs.mkdirSync(hooksDir, { recursive: true });
    const hookPath = path.join(hooksDir, 'pre-push');
    fs.writeFileSync(
      hookPath,
      `#!/usr/bin/env bash
COUNT=0
if [ -f "${counterFile}" ]; then COUNT=$(cat "${counterFile}"); fi
echo $((COUNT + 1)) > "${counterFile}"
exit 0
`,
      { mode: 0o755 },
    );
    execFileSync('git', ['config', 'core.hooksPath', hooksDir], { cwd: work, stdio: 'ignore' });
    execFileSync('git', ['remote', 'set-url', 'origin', path.join(root, 'missing-remote.git')], {
      cwd: work,
      stdio: 'ignore',
    });

    assert.throws(() => pushStatsToBranch(work, { message: 'broken remote' }));
    assert.equal(fs.existsSync(counterFile), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('isNonFastForwardPushError classifies classic non-fast-forward and CAS rejections accurately', () => {
  assert.equal(
    isNonFastForwardPushError(new Error('! [rejected] abc -> stats-data (non-fast-forward)')),
    true,
  );
  assert.equal(
    isNonFastForwardPushError(new Error('! [rejected] abc -> stats-data (fetch first)')),
    true,
  );
  assert.equal(
    isNonFastForwardPushError(
      new Error('Updates were rejected because the tip of your current branch is behind'),
    ),
    true,
  );
  assert.equal(
    isNonFastForwardPushError(
      new Error("remote: error: cannot lock ref 'refs/heads/stats-data': is at aaa but expected bbb\n! [remote rejected] ccc -> stats-data (failed to update ref)"),
    ),
    true,
  );
  assert.equal(
    isNonFastForwardPushError(new Error('! [remote rejected] abc -> stats-data (pre-receive hook declined)')),
    false,
  );
  assert.equal(
    isNonFastForwardPushError(new Error('fatal: Could not read from remote repository.')),
    false,
  );
});

test('pushStatsToBranch skips redundant commit when re-fetch after conflict sees identical remote tree', () => {
  const { root, bare, work } = makeTempGitPair();
  try {
    writeSampleStats(work, 2500);
    pushStatsToBranch(work, { message: 'init stats' });

    // Peer pushes the exact same payload (totalViews = 2900) during our first push
    const { counterFile } = installConcurrentPushHook({
      root,
      bare,
      work,
      conflictsToInject: 1,
      concurrentViewsBase: 2899, // + COUNT(1) === 2900
    });

    // Write identical minified JSON content matching the hook's peer payload
    fs.writeFileSync(
      path.join(work, 'source/stats/data.json'),
      '{"updatedAt":"2026-12-16 18:45 CST","overview":{"totalViews":2900},"sampleUrl":"https://juejin.cn/post/123"}\n',
    );
    fs.writeFileSync(
      path.join(work, 'tools/analytics-snapshot.json'),
      '{"capturedAt":"2026-12-16T18:45:00+08:00"}\n',
    );
    fs.writeFileSync(
      path.join(work, 'tools/analytics-history.json'),
      '{"entries":[{"date":"2026-12-16","totalViews":2900}]}\n',
    );

    const res = pushStatsToBranch(work, { message: 'identical concurrent update' });
    assert.equal(res.skipped, true);
    assert.equal(res.reason, 'no-changes');
    assert.equal(res.pushed, false);
    assert.equal(res.retries, 1);
    assert.equal(Number(fs.readFileSync(counterFile, 'utf8').trim()), 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('stats-branch syncs optional tools/content-freshness-snapshot.json when present without altering master or failing when absent', () => {
  const entry = STATS_FILES.find((f) => f.localRelPath === 'tools/content-freshness-snapshot.json');
  assert.ok(entry, 'expected tools/content-freshness-snapshot.json in STATS_FILES');
  assert.equal(entry.branchPath, 'content-freshness-snapshot.json');
  assert.equal(entry.required, false);

  const { root, bare, work } = makeTempGitPair();
  try {
    const masterBefore = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work, encoding: 'utf8' }).trim();
    writeSampleStats(work, 3100);

    // 1. Without optional snapshot: pushes 3 required files cleanly
    const pushWithout = pushStatsToBranch(work, { message: 'without freshness snapshot' });
    assert.equal(pushWithout.pushed, true);
    assert.equal(pushWithout.files.length, 3);
    assert.equal(pushWithout.files.includes('content-freshness-snapshot.json'), false);

    // 2. With valid optional snapshot: pushes all 4 files without touching master
    const freshnessSnapPath = path.join(work, 'tools/content-freshness-snapshot.json');
    const sampleFreshnessSnap = {
      checkedAt: '2027-01-02T04:00:00.000Z',
      summary: { total: 12, ok: 10, broken: 1, blocked: 1, warn: 0 },
      broken: [
        {
          url: 'https://dead.real-domain.org/404',
          status: 404,
          error: 'http_404',
          sources: ['source/_posts/demo.md:8'],
        },
      ],
    };
    fs.writeFileSync(freshnessSnapPath, JSON.stringify(sampleFreshnessSnap, null, 2) + '\n', 'utf8');

    const pushWith = pushStatsToBranch(work, { message: 'with freshness snapshot' });
    assert.equal(pushWith.pushed, true);
    assert.equal(pushWith.files.length, 4);
    assert.equal(pushWith.files.includes('content-freshness-snapshot.json'), true);
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work, encoding: 'utf8' }).trim(), masterBefore);

    // Verify master branch on bare remote does not contain content-freshness-snapshot.json
    const masterTree = execFileSync('git', ['ls-tree', '-r', '--name-only', 'refs/heads/master'], {
      cwd: bare,
      encoding: 'utf8',
    });
    assert.equal(masterTree.includes('content-freshness-snapshot.json'), false);

    // 3. Fresh clone pulls all 4 files including tools/content-freshness-snapshot.json
    const work2 = path.join(root, 'work2');
    execFileSync('git', ['clone', bare, work2], { stdio: 'ignore' });
    const pulled = pullStatsFromBranch(work2);
    assert.equal(pulled.pulled, true);
    assert.equal(pulled.files.length, 4);
    assert.equal(pulled.files.includes('tools/content-freshness-snapshot.json'), true);
    const pulledSnap = JSON.parse(
      fs.readFileSync(path.join(work2, 'tools/content-freshness-snapshot.json'), 'utf8'),
    );
    assert.deepEqual(pulledSnap, sampleFreshnessSnap);

    // 4. Malformed optional snapshot is rejected by validateStatsPayloads before push
    fs.writeFileSync(freshnessSnapPath, JSON.stringify({ checkedAt: 'bad' }) + '\n', 'utf8');
    assert.throws(() => validateStatsPayloads(work), /Invalid content-freshness-snapshot\.json/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('all STATS_FILES localRelPaths are ignored by repository .gitignore so master is never dirtied', () => {
  const repoRoot = path.resolve(import.meta.dirname, '..');
  const gitignorePath = path.join(repoRoot, '.gitignore');
  const ignoredEntries = new Set(
    fs
      .readFileSync(gitignorePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#')),
  );

  for (const entry of STATS_FILES) {
    assert.equal(
      ignoredEntries.has(entry.localRelPath),
      true,
      `Expected ${entry.localRelPath} to be listed in .gitignore`,
    );
  }
});
