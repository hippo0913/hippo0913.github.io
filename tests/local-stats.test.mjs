import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildSlugResolver,
  fetchJuejinCreatorArticles,
  fetchZhihuCreatorArticles,
  mergeLocalSnapshot,
  normalizePlatformUrl,
} from '../tools/lib/local-stats.mjs';
import {
  isTransientNetworkError,
  runLocalPlatformStats,
} from '../tools/fetch-local-platform-stats.mjs';

test('normalizePlatformUrl normalizes /spost/ to /post/ and strips query/hash/trailing slash', () => {
  assert.equal(
    normalizePlatformUrl('https://juejin.cn/spost/7719360294460719119/?utm_source=test#top'),
    'https://juejin.cn/post/7719360294460719119',
  );
  assert.equal(
    normalizePlatformUrl('https://zhuanlan.zhihu.com/p/123456/'),
    'https://zhuanlan.zhihu.com/p/123456',
  );
});

test('buildSlugResolver resolves by normalized URL, exact title, and fuzzy title', () => {
  const resolve = buildSlugResolver({
    publishQueue: [
      {
        slug: '02-harness-daily-workflow',
        title: 'Agent Harness 日常工作流教程',
        juejin: { url: 'https://juejin.cn/spost/7719360294460719119' },
        zhihu: { url: 'https://zhuanlan.zhihu.com/p/2116468406560080952' },
      },
    ],
    existingSnapshot: {
      zhihu: [
        {
          slug: 'vimplus-setup',
          title: 'Ubuntu vimplus 安装配置指南',
          url: 'https://zhuanlan.zhihu.com/p/999',
        },
      ],
    },
  });

  assert.equal(resolve('https://juejin.cn/post/7719360294460719119', 'Renamed Title'), '02-harness-daily-workflow');
  assert.equal(resolve('https://zhuanlan.zhihu.com/p/999', 'Other'), 'vimplus-setup');
  assert.equal(resolve('https://juejin.cn/post/unknown', 'Agent Harness 日常工作流教程！'), '02-harness-daily-workflow');
});

test('fetchZhihuCreatorArticles paginates even when server caps page size below requested limit and fails fast on 401', async () => {
  let calls = 0;
  const mockFetch = async (url) => {
    calls += 1;
    if (url.includes('offset=0')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          paging: { is_end: false, totals: 2 },
          data: [
            {
              data: { id: '111', url_token: '111', title: 'Test Zhihu 1' },
              reaction: { read_count: 88, vote_up_count: 5, collect_count: 3, comment_count: 1 },
            },
          ],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        paging: { is_end: true, totals: 2 },
        data: [
          {
            data: { id: '222', url_token: '222', title: 'Test Zhihu 2' },
            reaction: { read_count: 12, vote_up_count: 1, collect_count: 0, comment_count: 0 },
          },
        ],
      }),
    };
  };
  const rows = await fetchZhihuCreatorArticles('z_c0=abc', () => 'test-slug', mockFetch);
  assert.equal(calls, 2);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    slug: 'test-slug',
    title: 'Test Zhihu 1',
    url: 'https://zhuanlan.zhihu.com/p/111',
    views: 88,
    likes: 5,
    collects: 3,
    comments: 1,
  });

  await assert.rejects(
    () => fetchZhihuCreatorArticles('z_c0=expired', () => '', async () => ({ ok: false, status: 401 })),
    /expired|blocked/i,
  );
});

test('fetchJuejinCreatorArticles maps /post/ URL and rejects err_no != 0', async () => {
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      err_no: 0,
      count: 1,
      data: [
        {
          article_info: {
            article_id: '7719715292876554274',
            title: 'Test Juejin',
            ctime: '1797417556',
            display_count: 500,
            view_count: 42,
            digg_count: 7,
            comment_count: 2,
            collect_count: 4,
          },
        },
      ],
    }),
  });
  const rows = await fetchJuejinCreatorArticles('sessionid=xyz', () => 'jj-slug', mockFetch);
  assert.equal(rows[0].url, 'https://juejin.cn/post/7719715292876554274');
  assert.equal(rows[0].impressions, 500);
  assert.equal(rows[0].views, 42);
  assert.equal(rows[0].slug, 'jj-slug');

  await assert.rejects(
    () =>
      fetchJuejinCreatorArticles(
        'sessionid=expired',
        () => '',
        async () => ({ ok: true, status: 200, json: async () => ({ err_no: 403, err_msg: 'must login' }) }),
      ),
    /err_no=403/,
  );
});

test('mergeLocalSnapshot updates succeeded platforms and preserves failed platforms + old timestamps', () => {
  const oldSnap = {
    zhihu: [{ slug: 'old', views: 10 }],
    juejin: [{ slug: 'old-j', views: 20 }],
    localSources: {
      zhihu: '2026-12-15T22:45:00+08:00',
      juejin: '2026-12-15T22:45:00+08:00',
    },
  };
  const merged = mergeLocalSnapshot(oldSnap, { zhihu: [{ slug: 'new', views: 99 }] }, '2026-12-16T22:45:00+08:00');
  assert.equal(merged.zhihu[0].views, 99);
  assert.equal(merged.localSources.zhihu, '2026-12-16T22:45:00+08:00');
  // Failed juejin keeps both old array and old timestamp so staleness alert still works
  assert.equal(merged.juejin[0].views, 20);
  assert.equal(merged.localSources.juejin, '2026-12-15T22:45:00+08:00');
});

function makeSilentLogger() {
  return { log() {}, warn() {}, error() {} };
}

function makeTempSnapshotFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-stats-test-'));
  const snapshotPath = path.join(dir, 'analytics-snapshot.json');
  const queuePath = path.join(dir, 'publish-queue.json');
  const initialSnapshot = {
    zhihu: [{ slug: 'old-zh', title: 'Old Zhihu', url: 'https://zhuanlan.zhihu.com/p/1', views: 10 }],
    juejin: [{ slug: 'old-jj', title: 'Old Juejin', url: 'https://juejin.cn/post/1', views: 20 }],
    localSources: {
      zhihu: '2026-12-15T22:45:00+08:00',
      juejin: '2026-12-15T22:45:00+08:00',
    },
  };
  fs.writeFileSync(snapshotPath, JSON.stringify(initialSnapshot, null, 2) + '\n', 'utf8');
  fs.writeFileSync(queuePath, '[]\n', 'utf8');
  return { dir, snapshotPath, queuePath, initialSnapshot };
}

test('isTransientNetworkError distinguishes transient fetch/CDP failures from auth/business errors', () => {
  assert.equal(isTransientNetworkError(new TypeError('fetch failed')), true);
  assert.equal(
    isTransientNetworkError(Object.assign(new TypeError('fetch failed'), { cause: { code: 'EAI_AGAIN' } })),
    true,
  );
  assert.equal(isTransientNetworkError(new Error('CDP WebSocket error: connection failed')), true);
  assert.equal(isTransientNetworkError(new Error('CDP Storage.getCookies timeout')), true);
  assert.equal(isTransientNetworkError(new Error('Zhihu session expired or blocked (HTTP 401)')), false);
  assert.equal(isTransientNetworkError(new Error('Juejin API err_no=403: must login')), false);
  assert.equal(isTransientNetworkError(new Error('Missing Zhihu cookies in Chrome session')), false);
});

test('runLocalPlatformStats retries unreachable CDP with short backoff and succeeds once Chrome becomes ready', async () => {
  const { dir, snapshotPath, queuePath } = makeTempSnapshotFixture();
  try {
    let discoverCalls = 0;
    const sleeps = [];
    const result = await runLocalPlatformStats({
      args: { dryRun: false, noAlert: true, cdpUrl: 'http://127.0.0.1:9223' },
      repoRoot: dir,
      snapshotPath,
      queuePath,
      cdpRetryDelaysMs: [10, 20, 40],
      fetchRetryDelaysMs: [10, 20],
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      discoverCdp: async () => {
        discoverCalls += 1;
        if (discoverCalls < 3) return null;
        return { baseUrl: 'http://127.0.0.1:9223', wsUrl: 'ws://127.0.0.1:9223/devtools/browser/test' };
      },
      fetchCookies: async () => [
        { domain: '.zhihu.com', name: 'z_c0', value: 'ok' },
        { domain: '.juejin.cn', name: 'sessionid', value: 'ok' },
      ],
      fetchZhihu: async () => [{ slug: 'new-zh', title: 'New Zhihu', url: 'https://zhuanlan.zhihu.com/p/2', views: 55 }],
      fetchJuejin: async () => [{ slug: 'new-jj', title: 'New Juejin', url: 'https://juejin.cn/post/2', views: 66 }],
      fetchIthome: async () => {
        throw new Error('iThome HTML did not contain article list (likely Cloudflare challenge)');
      },
      sendAlert: async () => true,
      logger: makeSilentLogger(),
    });

    assert.equal(result.ok, true);
    assert.equal(discoverCalls, 3);
    assert.deepEqual(sleeps, [10, 20]);

    const saved = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
    assert.equal(saved.zhihu[0].views, 55);
    assert.equal(saved.juejin[0].views, 66);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runLocalPlatformStats preserves existing snapshot when CDP stays unreachable after backoff retries', async () => {
  const { dir, snapshotPath, queuePath, initialSnapshot } = makeTempSnapshotFixture();
  try {
    let discoverCalls = 0;
    const sleeps = [];
    const result = await runLocalPlatformStats({
      args: { dryRun: false, noAlert: true, cdpUrl: 'http://127.0.0.1:9223' },
      repoRoot: dir,
      snapshotPath,
      queuePath,
      cdpRetryDelaysMs: [10, 20],
      fetchRetryDelaysMs: [10, 20],
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      discoverCdp: async () => {
        discoverCalls += 1;
        return null;
      },
      sendAlert: async () => true,
      logger: makeSilentLogger(),
    });

    assert.equal(result.ok, false);
    assert.equal(discoverCalls, 3);
    assert.deepEqual(sleeps, [10, 20]);

    const saved = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
    assert.deepEqual(saved, initialSnapshot);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runLocalPlatformStats retries transient fetch failed and preserves old snapshot for platforms that still fail', async () => {
  const { dir, snapshotPath, queuePath, initialSnapshot } = makeTempSnapshotFixture();
  try {
    let zhihuCalls = 0;
    let juejinCalls = 0;
    let ithomeCalls = 0;
    const sleeps = [];

    const result = await runLocalPlatformStats({
      args: { dryRun: false, noAlert: true, cdpUrl: 'http://127.0.0.1:9223' },
      repoRoot: dir,
      snapshotPath,
      queuePath,
      cdpRetryDelaysMs: [10],
      fetchRetryDelaysMs: [15, 30],
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      discoverCdp: async () => ({ baseUrl: 'http://127.0.0.1:9223', wsUrl: 'ws://127.0.0.1:9223/devtools/browser/test' }),
      fetchCookies: async () => [
        { domain: '.zhihu.com', name: 'z_c0', value: 'ok' },
        { domain: '.juejin.cn', name: 'sessionid', value: 'ok' },
      ],
      fetchZhihu: async () => {
        zhihuCalls += 1;
        throw new TypeError('fetch failed');
      },
      fetchJuejin: async () => {
        juejinCalls += 1;
        if (juejinCalls === 1) throw new TypeError('fetch failed');
        return [{ slug: 'new-jj', title: 'New Juejin', url: 'https://juejin.cn/post/2', views: 88 }];
      },
      fetchIthome: async () => {
        ithomeCalls += 1;
        throw new Error('iThome HTML did not contain article list (likely Cloudflare challenge)');
      },
      sendAlert: async () => true,
      logger: makeSilentLogger(),
    });

    assert.equal(result.ok, true);
    // Zhihu failed 1 initial + 2 retries = 3 calls
    assert.equal(zhihuCalls, 3);
    // Juejin succeeded on 1st retry = 2 calls
    assert.equal(juejinCalls, 2);
    // iThome Cloudflare challenge is non-transient -> 1 call, no retry
    assert.equal(ithomeCalls, 1);
    assert.deepEqual(sleeps, [15, 30, 15]);

    const saved = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
    // Juejin updated
    assert.equal(saved.juejin[0].views, 88);
    assert.notEqual(saved.localSources.juejin, initialSnapshot.localSources.juejin);
    // Zhihu preserved old data and old timestamp without clobbering
    assert.deepEqual(saved.zhihu, initialSnapshot.zhihu);
    assert.equal(saved.localSources.zhihu, initialSnapshot.localSources.zhihu);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runLocalPlatformStats fails fast without retrying non-transient auth errors and keeps old snapshot intact', async () => {
  const { dir, snapshotPath, queuePath, initialSnapshot } = makeTempSnapshotFixture();
  try {
    let zhihuCalls = 0;
    let juejinCalls = 0;
    const sleeps = [];

    const result = await runLocalPlatformStats({
      args: { dryRun: false, noAlert: true, cdpUrl: 'http://127.0.0.1:9223' },
      repoRoot: dir,
      snapshotPath,
      queuePath,
      cdpRetryDelaysMs: [10],
      fetchRetryDelaysMs: [15, 30],
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      discoverCdp: async () => ({ baseUrl: 'http://127.0.0.1:9223', wsUrl: 'ws://127.0.0.1:9223/devtools/browser/test' }),
      fetchCookies: async () => [
        { domain: '.zhihu.com', name: 'z_c0', value: 'expired' },
        { domain: '.juejin.cn', name: 'sessionid', value: 'expired' },
      ],
      fetchZhihu: async () => {
        zhihuCalls += 1;
        throw new Error('Zhihu session expired or blocked (HTTP 401)');
      },
      fetchJuejin: async () => {
        juejinCalls += 1;
        throw new Error('Juejin API err_no=403: must login');
      },
      fetchIthome: async () => {
        throw new Error('iThome HTTP 403 (Cloudflare/rate-limit)');
      },
      sendAlert: async () => true,
      logger: makeSilentLogger(),
    });

    assert.equal(result.ok, false);
    assert.equal(zhihuCalls, 1);
    assert.equal(juejinCalls, 1);
    assert.deepEqual(sleeps, []);

    const saved = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
    assert.deepEqual(saved, initialSnapshot);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runLocalPlatformStats retries transient CDP cookie WebSocket errors and preserves old snapshot if exhausted', async () => {
  const { dir, snapshotPath, queuePath, initialSnapshot } = makeTempSnapshotFixture();
  try {
    let cookieCalls = 0;
    const sleeps = [];

    const failed = await runLocalPlatformStats({
      args: { dryRun: false, noAlert: true, cdpUrl: 'http://127.0.0.1:9223' },
      repoRoot: dir,
      snapshotPath,
      queuePath,
      cdpRetryDelaysMs: [10],
      fetchRetryDelaysMs: [12, 24],
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      discoverCdp: async () => ({ baseUrl: 'http://127.0.0.1:9223', wsUrl: 'ws://127.0.0.1:9223/devtools/browser/test' }),
      fetchCookies: async () => {
        cookieCalls += 1;
        throw new Error('CDP WebSocket error: connection failed');
      },
      sendAlert: async () => true,
      logger: makeSilentLogger(),
    });

    assert.equal(failed.ok, false);
    assert.equal(failed.reason, 'cdp-cookies-failed');
    assert.equal(cookieCalls, 3);
    assert.deepEqual(sleeps, [12, 24]);
    assert.deepEqual(JSON.parse(fs.readFileSync(snapshotPath, 'utf8')), initialSnapshot);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
