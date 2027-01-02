import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseUpdatedAtMs,
  evaluateStatsFreshness,
  pickNewestStatsPayload,
  formatOpsHealthReport,
} from '../tools/lib/ops-health.mjs';
import {
  getCstParts,
  fetchWorkflowRunsViaGh,
  fetchWorkflowRunsViaRest,
  checkCloudSync,
} from '../tools/blog-health.mjs';

test('pickNewestStatsPayload selects highest updatedAt across stale CDN and fresh snapshots', () => {
  const picked = pickNewestStatsPayload([
    null,
    { updatedAt: '2026-12-16 15:28 CST', overview: { totalViews: 9356 } },
    { updatedAt: '2026-12-16 18:53 CST', overview: { totalViews: 9563 } },
  ]);
  assert.equal(picked.overview.totalViews, 9563);
});

test('parseUpdatedAtMs handles CST display timestamp and ISO strings', () => {
  const cstMs = parseUpdatedAtMs('2026-12-16 18:53 CST');
  const isoMs = Date.parse('2026-12-16T18:53:00+08:00');
  assert.equal(cstMs, isoMs);
  assert.equal(parseUpdatedAtMs(''), null);
});

test('evaluateStatsFreshness flags stale snapshots over 30h', () => {
  const now = Date.parse('2026-12-16T20:00:00+08:00');
  const fresh = evaluateStatsFreshness({ updatedAt: '2026-12-16 18:53 CST' }, now);
  assert.equal(fresh.ok, true);
  assert.equal(fresh.stale, false);
  assert.match(fresh.label, /1\.1h 前 ✅/);

  const stale = evaluateStatsFreshness({ updatedAt: '2026-12-15 10:00 CST' }, now);
  assert.equal(stale.ok, false);
  assert.equal(stale.stale, true);
  assert.match(stale.label, /超 30h 未刷新/);
});

test('formatOpsHealthReport renders green healthy report with db summary', () => {
  const now = Date.parse('2026-12-16T20:00:00+08:00');
  const text = formatOpsHealthReport({
    hostname: 'hippo-stock',
    isCloud: true,
    gitHead: 'cbeb2d8',
    unitStatuses: [
      { unit: 'hippo-blog-feishu-bot.service', label: '飞书机器人（24×7）', state: 'active' },
      { unit: 'hippo-blog-scheduler.timer', label: '5 路准点调度器', state: 'active' },
    ],
    failedUnits: [],
    statsData: { updatedAt: '2026-12-16 18:53 CST', overview: { totalViews: 9563 } },
    workflowRows: [
      { wf: { label: '统计同步' }, dueSlots: ['11:13'], todayActive: [{}], todayFailures: [] },
    ],
    dbStats: {
      publish_queue: { zhihu: { pending: 34, done: 54 }, juejin: { pending: 34, done: 54 } },
      task_runs: 5,
      comment_events: 1,
      experiments: 16,
    },
    nowMs: now,
  });

  assert.match(text, /🟢 运维健康巡检正常/);
  assert.match(text, /hippo-stock · cbeb2d8/);
  assert.match(text, /全网阅读 9563/);
  assert.match(text, /zhihu 34待发\/54已发/);
});

test('formatOpsHealthReport surfaces red banner when unit inactive, failed, or stats stale', () => {
  const now = Date.parse('2026-12-18T20:00:00+08:00');
  const text = formatOpsHealthReport({
    hostname: 'hippo-stock',
    isCloud: true,
    unitStatuses: [
      { unit: 'hippo-blog-comments.timer', label: '海外评论巡检', state: 'inactive' },
    ],
    failedUnits: ['hippo-blog-translate.service'],
    statsData: { updatedAt: '2026-12-16 18:53 CST' },
    workflowRows: [
      { wf: { label: '统计同步' }, dueSlots: ['11:13'], todayActive: [], todayFailures: [{}] },
    ],
    nowMs: now,
  });

  assert.match(text, /🔴 运维巡检发现 4 项异常/);
  assert.match(text, /hippo-blog-translate\.service/);
  assert.match(text, /失败 1/);
});

test('blog-health checkCloudSync uses gh CLI in live mode without hitting REST API', async () => {
  const now = getCstParts(new Date('2026-12-16T12:00:00+08:00'));
  let ghCalls = 0;
  let fetchCalls = 0;

  const result = await checkCloudSync(now, {
    offline: false,
    execFn: () => {
      ghCalls += 1;
      return {
        ok: true,
        stdout: JSON.stringify([
          {
            databaseId: 101,
            status: 'completed',
            conclusion: 'success',
            createdAt: '2026-12-16T01:00:00Z',
            event: 'schedule',
          },
          {
            databaseId: 102,
            status: 'completed',
            conclusion: 'success',
            createdAt: '2026-12-16T03:00:00Z',
            event: 'workflow_dispatch',
          },
        ]),
      };
    },
    fetchFn: async () => {
      fetchCalls += 1;
      throw new Error('should not call REST API when gh succeeds');
    },
    env: {},
  });

  assert.equal(result.mode, 'live');
  assert.equal(result.workflows.length, 5);
  assert.equal(ghCalls, 5);
  assert.equal(fetchCalls, 0);
  assert.equal(result.workflows[0].source, 'gh');
  assert.equal(result.workflows[0].todayCount, 2);
  assert.equal(result.workflows[0].latestRunAt, '2026-12-16 11:00 CST');
});

test('blog-health checkCloudSync falls back to GitHub public REST API when gh is not logged in', async () => {
  const now = getCstParts(new Date('2026-12-16T12:00:00+08:00'));
  let ghCalls = 0;
  const requestedUrls = [];

  const result = await checkCloudSync(now, {
    offline: false,
    execFn: () => {
      ghCalls += 1;
      return {
        ok: false,
        error: 'To get started with GitHub CLI, please run:  gh auth login',
      };
    },
    fetchFn: async (url, init) => {
      requestedUrls.push({ url, headers: init.headers });
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          workflow_runs: [
            {
              id: 201,
              status: 'completed',
              conclusion: 'success',
              created_at: '2026-12-16T02:15:00Z',
              event: 'workflow_dispatch',
            },
          ],
        }),
      };
    },
    env: {},
  });

  assert.equal(result.mode, 'rest-fallback');
  assert.equal(ghCalls, 1);
  assert.equal(requestedUrls.length, 5);
  assert.equal(result.workflows.length, 5);
  assert.match(
    requestedUrls[0].url,
    /^https:\/\/api\.github\.com\/repos\/hippo0913\/hippo0913\.github\.io\/actions\/workflows\/sync-.*\.yml\/runs\?per_page=20$/,
  );
  assert.equal(requestedUrls[0].headers.Authorization, undefined);
  for (const wf of result.workflows) {
    assert.equal(wf.source, 'rest');
    assert.equal(wf.todayCount, 1);
    assert.equal(wf.latestRunAt, '2026-12-16 10:15 CST');
    assert.equal(wf.latestConclusion, 'success');
  }
});

test('blog-health REST fallback retries anonymously when stale GH_TOKEN returns 401', async () => {
  const seenAuth = [];
  const res = await fetchWorkflowRunsViaRest('sync-qiita.yml', {
    env: { GH_TOKEN: 'test-stale-token-fixture' },
    fetchFn: async (_url, init) => {
      seenAuth.push(Boolean(init.headers.Authorization));
      if (init.headers.Authorization) {
        return { ok: false, status: 401, headers: new Headers() };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          workflow_runs: [
            { id: 301, status: 'completed', conclusion: 'success', created_at: '2026-12-16T01:00:00Z' },
          ],
        }),
      };
    },
  });

  assert.equal(res.ok, true);
  assert.deepEqual(seenAuth, [true, false]);
  assert.equal(res.runs.length, 1);
});

test('blog-health checkCloudSync falls back to offline-fallback when both gh and REST API fail and redacts tokens', async () => {
  const now = getCstParts(new Date('2026-12-16T12:00:00+08:00'));

  const fakeToken = ['ghp', 'fixture1234567890'].join('_');
  const result = await checkCloudSync(now, {
    offline: false,
    execFn: () => ({
      ok: false,
      error: `spawnSync gh ENOENT with Bearer ${fakeToken}`,
    }),
    fetchFn: async (url) => {
      if (url.includes('sync-qiita.yml')) {
        return {
          ok: false,
          status: 403,
          headers: new Headers({ 'x-ratelimit-remaining': '0' }),
        };
      }
      throw new Error('fetch failed: ECONNREFUSED');
    },
    env: {},
  });

  assert.equal(result.mode, 'offline-fallback');
  assert.equal(result.workflows.length, 5);
  for (const wf of result.workflows) {
    assert.equal(wf.status, 'unavailable');
    assert.doesNotMatch(wf.error, /fixture1234567890/);
    assert.match(wf.error, /\[REDACTED\]/);
  }
  assert.match(result.workflows[0].error, /HTTP 403 \(rate limited\)/);
  assert.match(result.workflows[1].error, /ECONNREFUSED/);
});

test('blog-health rejects invalid workflow or repo identifiers and respects offline mode', async () => {
  const badWf = await fetchWorkflowRunsViaRest('../etc/passwd', {
    fetchFn: async () => {
      throw new Error('should not fetch');
    },
  });
  assert.equal(badWf.ok, false);
  assert.match(badWf.error, /invalid repo or workflow identifier/);

  const badRepo = await fetchWorkflowRunsViaRest('sync-qiita.yml', {
    repoSlug: 'bad/repo/traversal',
    fetchFn: async () => {
      throw new Error('should not fetch');
    },
  });
  assert.equal(badRepo.ok, false);

  for (const traversalSlug of ['../users', 'owner/..', './repo', 'owner/.']) {
    const restBlocked = await fetchWorkflowRunsViaRest('sync-qiita.yml', {
      repoSlug: traversalSlug,
      fetchFn: async () => {
        throw new Error('should not fetch');
      },
    });
    assert.equal(restBlocked.ok, false);
    assert.match(restBlocked.error, /invalid repo or workflow identifier/);

    const ghBlocked = fetchWorkflowRunsViaGh('sync-qiita.yml', {
      repoSlug: traversalSlug,
      execFn: () => {
        throw new Error('should not exec');
      },
    });
    assert.equal(ghBlocked.ok, false);
    assert.match(ghBlocked.error, /invalid repo or workflow identifier/);
  }

  const now = getCstParts(new Date('2026-12-16T12:00:00+08:00'));
  const offlineRes = await checkCloudSync(now, {
    offline: true,
    execFn: () => {
      throw new Error('should not exec');
    },
    fetchFn: async () => {
      throw new Error('should not fetch');
    },
  });
  assert.deepEqual(offlineRes, { mode: 'offline', workflows: [] });
});

test('blog-health handles malformed JSON and non-array workflow_runs payloads cleanly', async () => {
  const ghBadJson = fetchWorkflowRunsViaGh('sync-qiita.yml', {
    execFn: () => ({ ok: true, stdout: '{not-json' }),
  });
  assert.equal(ghBadJson.ok, false);
  assert.match(ghBadJson.error, /invalid JSON from gh CLI/);

  const ghNonArray = fetchWorkflowRunsViaGh('sync-qiita.yml', {
    execFn: () => ({ ok: true, stdout: JSON.stringify({ workflow_runs: [] }) }),
  });
  assert.equal(ghNonArray.ok, false);
  assert.match(ghNonArray.error, /invalid JSON array from gh CLI/);

  const restBadPayload = await fetchWorkflowRunsViaRest('sync-qiita.yml', {
    fetchFn: async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({ workflow_runs: null }),
    }),
    env: {},
  });
  assert.equal(restBadPayload.ok, false);
  assert.match(restBadPayload.error, /invalid REST API payload/);

  const restBrokenJson = await fetchWorkflowRunsViaRest('sync-qiita.yml', {
    fetchFn: async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => {
        throw new SyntaxError('Unexpected end of JSON input');
      },
    }),
    env: {},
  });
  assert.equal(restBrokenJson.ok, false);
  assert.match(restBrokenJson.error, /Unexpected end of JSON input/);
});
