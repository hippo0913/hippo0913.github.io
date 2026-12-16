import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSlugResolver,
  fetchJuejinCreatorArticles,
  fetchZhihuCreatorArticles,
  mergeLocalSnapshot,
  normalizePlatformUrl,
} from '../tools/lib/local-stats.mjs';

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
