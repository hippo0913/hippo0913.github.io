import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AWESOME_TRACKED_PRS,
  AWESOME_WATCH_LISTS,
  fetchAwesomePrsStatus,
  fetchAwesomeWatchListsStatus,
} from '../tools/lib/dashboard-fetchers.mjs';
import { buildCard } from '../tools/notify-feishu-stats.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function makeJsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function makeBaseCardData(ecosystem = {}) {
  const freshTs = new Date().toISOString();
  return {
    updatedAt: '2027-01-02 21:00 CST',
    periodLabel: '2026-12-06 ~ 2027-01-02',
    overview: {
      basePosts: 89,
      localizedPages: 712,
      totalViews: 12000,
      totalImpressions: 60000,
      activeUsers: 350,
      totalInteractions: 240,
      totalPublishedAcrossPlatforms: 250,
      gscIndexed: 600,
      gscClicks: 22,
      gscAvgPosition: 13.5,
      breakdownViews: { blog: 700, zhihu: 6000, juejin: 5300 },
      breakdownImpressions: { gsc: 1500, juejin: 58500 },
      breakdownInteractions: { likes: 120, collects: 90, comments: 30 },
    },
    deltas: { daily: {}, weekly: {} },
    searchEngines: {
      google: { indexedPages: 600, indexedPagesUpdatedAt: freshTs, indexedPagesReused: false },
      bing: { impressions: 220, clicks: 12, sitemapsDiscoveredUrls: 712, avgPosition: 9.2, queries: [] },
    },
    freshness: {
      zhihuCapturedAt: freshTs,
      juejinCapturedAt: freshTs,
    },
    platforms: [],
    articles: [],
    ecosystem,
  };
}

test('AWESOME_TRACKED_PRS includes ai-boost#1063 and AWESOME_WATCH_LISTS tracks hesreallyhim/awesome-claude-code', () => {
  const aiBoost = AWESOME_TRACKED_PRS.find((pr) => pr.id === 'ai-boost#1063');
  assert.ok(aiBoost, 'expected ai-boost#1063 in AWESOME_TRACKED_PRS');
  assert.deepEqual(aiBoost, {
    id: 'ai-boost#1063',
    owner: 'ai-boost',
    repo: 'awesome-harness-engineering',
    number: 1063,
    kit: 'agent-harness-starter',
    listLabel: 'awesome-harness-engineering',
  });
  assert.ok(AWESOME_TRACKED_PRS.some((pr) => pr.id === 'biTQ-m#116'));
  assert.ok(AWESOME_TRACKED_PRS.some((pr) => pr.id === 'webpro#111'));
  assert.ok(AWESOME_TRACKED_PRS.some((pr) => pr.id === 'slavakurilyak#1328'));

  const watch = AWESOME_WATCH_LISTS.find((w) => w.id === 'hesreallyhim/awesome-claude-code');
  assert.ok(watch, 'expected hesreallyhim/awesome-claude-code in AWESOME_WATCH_LISTS');
  assert.equal(watch.owner, 'hesreallyhim');
  assert.equal(watch.repo, 'awesome-claude-code');
  assert.equal(watch.kit, 'agent-harness-starter');
  assert.equal(watch.submitUrl, 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose');
  assert.equal(watch.baselineIssueNumber, 4247);
  assert.equal(watch.baselineCreatedAt, '2026-12-31T00:20:05Z');
});

test('fetchAwesomePrsStatus offline returns ai-boost#1063 alongside existing tracked PRs', async () => {
  const prs = await fetchAwesomePrsStatus(true, []);
  const ids = prs.map((p) => p.id);
  assert.ok(ids.includes('ai-boost#1063'));
  const aiBoost = prs.find((p) => p.id === 'ai-boost#1063');
  assert.equal(aiBoost.url, 'https://github.com/ai-boost/awesome-harness-engineering/pull/1063');
  assert.equal(aiBoost.kit, 'agent-harness-starter');
  assert.equal(aiBoost.state, 'open');
  assert.equal(aiBoost.merged, false);
});

test('fetchAwesomeWatchListsStatus uses GraphQL channel when token is present (restricted & open)', async () => {
  const calls = [];
  const restrictedFetch = async (url, init) => {
    calls.push({ url, init });
    assert.equal(url, 'https://api.github.com/graphql');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.Authorization, 'Bearer ghp_test_token');
    const parsedBody = JSON.parse(init.body);
    assert.equal(parsedBody.variables.owner, 'hesreallyhim');
    assert.equal(parsedBody.variables.name, 'awesome-claude-code');
    return makeJsonResponse({
      data: {
        repository: {
          interactionAbility: {
            limit: 'COLLABORATORS_ONLY',
            origin: 'REPOSITORY',
            expiresAt: '2027-01-07T00:20:05Z',
          },
        },
      },
    });
  };

  const restricted = await fetchAwesomeWatchListsStatus(false, null, {
    token: 'ghp_test_token',
    fetchImpl: restrictedFetch,
    now: '2027-01-02T12:00:00Z',
  });
  assert.equal(calls.length, 1);
  assert.equal(restricted.length, 1);
  assert.equal(restricted[0].id, 'hesreallyhim/awesome-claude-code');
  assert.equal(restricted[0].status, 'restricted');
  assert.equal(restricted[0].limit, 'COLLABORATORS_ONLY');
  assert.equal(restricted[0].origin, 'REPOSITORY');
  assert.equal(restricted[0].expiresAt, '2027-01-07T00:20:05Z');
  assert.equal(restricted[0].source, 'graphql');
  assert.equal(restricted[0].checkedAt, '2027-01-02T12:00:00.000Z');

  // Non-COLLABORATORS_ONLY (NO_LIMIT) -> open
  const openNoLimit = await fetchAwesomeWatchListsStatus(false, null, {
    token: 'ghp_test_token',
    fetchImpl: async () => makeJsonResponse({
      data: {
        repository: {
          interactionAbility: {
            limit: 'NO_LIMIT',
            origin: 'REPOSITORY',
            expiresAt: null,
          },
        },
      },
    }),
  });
  assert.equal(openNoLimit[0].status, 'open');
  assert.equal(openNoLimit[0].limit, 'NO_LIMIT');
  assert.equal(openNoLimit[0].expiresAt, null);
  assert.equal(openNoLimit[0].source, 'graphql');

  // Null interactionAbility (no active limit) -> open
  const openNullIa = await fetchAwesomeWatchListsStatus(false, null, {
    token: 'ghp_test_token',
    fetchImpl: async () => makeJsonResponse({
      data: {
        repository: {
          interactionAbility: null,
        },
      },
    }),
  });
  assert.equal(openNullIa[0].status, 'open');
  assert.equal(openNullIa[0].limit, 'NO_LIMIT');
  assert.equal(openNullIa[0].source, 'graphql');
});

test('fetchAwesomeWatchListsStatus falls back to public REST when token is absent or GraphQL fails', async () => {
  const seenUrls = [];
  const restOpenFetch = async (url, init) => {
    seenUrls.push({ url, auth: init?.headers?.Authorization });
    assert.equal(
      url,
      'https://api.github.com/repos/hesreallyhim/awesome-claude-code/issues?state=all&per_page=10'
    );
    assert.equal(init?.headers?.Authorization, undefined);
    return makeJsonResponse([
      // PR from external user should be ignored
      {
        number: 4255,
        created_at: '2027-01-02T05:00:00Z',
        author_association: 'NONE',
        pull_request: { url: 'https://api.github.com/repos/hesreallyhim/awesome-claude-code/pulls/4255' },
      },
      // Collaborator issue after baseline should be ignored
      {
        number: 4254,
        created_at: '2027-01-02T04:00:00Z',
        author_association: 'COLLABORATOR',
      },
      // Genuine external non-PR issue strictly after baseline -> triggers open
      {
        number: 4251,
        created_at: '2027-01-02T01:00:00Z',
        author_association: 'NONE',
        html_url: 'https://github.com/hesreallyhim/awesome-claude-code/issues/4251',
      },
    ]);
  };

  const resOpen = await fetchAwesomeWatchListsStatus(false, null, {
    token: '',
    fetchImpl: restOpenFetch,
  });
  assert.equal(seenUrls.length, 1);
  assert.equal(resOpen[0].status, 'open');
  assert.equal(resOpen[0].source, 'rest');
  assert.deepEqual(resOpen[0].evidenceIssue, {
    number: 4251,
    createdAt: '2027-01-02T01:00:00Z',
    url: 'https://github.com/hesreallyhim/awesome-claude-code/issues/4251',
  });

  // Strict boundary cases in REST fallback -> must remain restricted
  const resRestricted = await fetchAwesomeWatchListsStatus(false, null, {
    token: '',
    fetchImpl: async () => makeJsonResponse([
      // Exact baseline number (not > 4247)
      { number: 4247, created_at: '2027-01-02T01:00:00Z', author_association: 'NONE' },
      // Exact baseline timestamp (not > 2026-12-31T00:20:05Z)
      { number: 4248, created_at: '2026-12-31T00:20:05Z', author_association: 'NONE' },
      // PR with NONE association
      { number: 4249, created_at: '2027-01-01T10:00:00Z', author_association: 'NONE', pull_request: {} },
      // Owner / Collaborator issue
      { number: 4250, created_at: '2027-01-01T11:00:00Z', author_association: 'OWNER' },
      { number: 4251, created_at: '2027-01-01T12:00:00Z', author_association: 'MEMBER' },
    ]),
  });
  assert.equal(resRestricted[0].status, 'restricted');
  assert.equal(resRestricted[0].source, 'rest');
  assert.equal(resRestricted[0].evidenceIssue, null);

  // GraphQL error / HTTP 500 with token -> transparently falls back to public REST without bad Auth header
  const fallbackOrder = [];
  const gqlFailThenRest = async (url, init) => {
    fallbackOrder.push({ url, hasAuth: Boolean(init?.headers?.Authorization) });
    if (url.includes('/graphql')) {
      return makeJsonResponse({ errors: [{ message: 'Bad credentials' }] }, { ok: false, status: 401 });
    }
    return makeJsonResponse([
      { number: 4260, created_at: '2027-01-02T08:00:00Z', author_association: 'NONE' },
    ]);
  };
  const resAfterGqlFail = await fetchAwesomeWatchListsStatus(false, null, {
    token: 'expired_token',
    fetchImpl: gqlFailThenRest,
  });
  assert.equal(fallbackOrder.length, 2);
  assert.equal(fallbackOrder[0].url, 'https://api.github.com/graphql');
  assert.equal(fallbackOrder[0].hasAuth, true);
  assert.ok(fallbackOrder[1].url.includes('/repos/hesreallyhim/awesome-claude-code/issues?state=all&per_page=10'));
  assert.equal(fallbackOrder[1].hasAuth, false);
  assert.equal(resAfterGqlFail[0].status, 'open');
  assert.equal(resAfterGqlFail[0].source, 'rest');
});

test('fetchAwesomeWatchListsStatus degrades cleanly offline and on network failures (prev history or unknown)', async () => {
  const prevRecord = {
    id: 'hesreallyhim/awesome-claude-code',
    status: 'restricted',
    limit: 'COLLABORATORS_ONLY',
    origin: 'REPOSITORY',
    expiresAt: '2027-01-07T00:20:05Z',
    source: 'graphql',
    checkedAt: '2027-01-01T12:00:00.000Z',
  };

  let fetchCalled = false;
  const neverFetch = async () => {
    fetchCalled = true;
    throw new Error('should not fetch offline');
  };

  // Offline with previous history -> preserves history
  const offlineWithPrev = await fetchAwesomeWatchListsStatus(true, [prevRecord], { fetchImpl: neverFetch });
  assert.equal(fetchCalled, false);
  assert.equal(offlineWithPrev[0].status, 'restricted');
  assert.equal(offlineWithPrev[0].expiresAt, '2027-01-07T00:20:05Z');
  assert.equal(offlineWithPrev[0].submitUrl, 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose');

  // Offline without previous history -> unknown
  const offlineCold = await fetchAwesomeWatchListsStatus(true, null, { fetchImpl: neverFetch });
  assert.equal(fetchCalled, false);
  assert.equal(offlineCold[0].status, 'unknown');
  assert.equal(offlineCold[0].source, 'offline');
  assert.equal(offlineCold[0].expiresAt, null);

  // Online dual-channel failure with previous history -> preserves history
  const failingFetch = async () => {
    throw new Error('network unreachable');
  };
  const failedWithPrev = await fetchAwesomeWatchListsStatus(false, [prevRecord], {
    token: 'ghp_test',
    fetchImpl: failingFetch,
  });
  assert.equal(failedWithPrev[0].status, 'restricted');
  assert.equal(failedWithPrev[0].expiresAt, '2027-01-07T00:20:05Z');

  // Online dual-channel failure without previous history -> unknown
  const failedCold = await fetchAwesomeWatchListsStatus(false, [], {
    token: 'ghp_test',
    fetchImpl: failingFetch,
  });
  assert.equal(failedCold[0].status, 'unknown');
  assert.equal(failedCold[0].source, 'unavailable');
});

test('update-dashboard-data CLI (--offline) writes ecosystem.awesomeWatchLists and includes ai-boost#1063', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-awesome-watch-'));
  const outFile = path.join(tmpDir, 'data.json');
  try {
    // Cold offline run
    execFileSync(
      process.execPath,
      [path.join(REPO_ROOT, 'tools', 'update-dashboard-data.mjs'), '--offline', '--no-history', '--out', outFile],
      { cwd: REPO_ROOT, stdio: 'pipe' }
    );
    const first = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.ok(Array.isArray(first.ecosystem?.awesomePrs));
    assert.ok(first.ecosystem.awesomePrs.some((p) => p.id === 'ai-boost#1063'));
    assert.ok(Array.isArray(first.ecosystem?.awesomeWatchLists));
    assert.equal(first.ecosystem.awesomeWatchLists.length, 1);
    assert.equal(first.ecosystem.awesomeWatchLists[0].id, 'hesreallyhim/awesome-claude-code');
    assert.equal(first.ecosystem.awesomeWatchLists[0].status, 'unknown');

    // Seed previous watch list state and re-run offline -> preserves prior state
    first.ecosystem.awesomeWatchLists[0].status = 'restricted';
    first.ecosystem.awesomeWatchLists[0].expiresAt = '2027-01-07T00:20:05Z';
    fs.writeFileSync(outFile, JSON.stringify(first, null, 2), 'utf8');

    execFileSync(
      process.execPath,
      [path.join(REPO_ROOT, 'tools', 'update-dashboard-data.mjs'), '--offline', '--no-history', '--out', outFile],
      { cwd: REPO_ROOT, stdio: 'pipe' }
    );
    const second = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(second.ecosystem.awesomeWatchLists[0].status, 'restricted');
    assert.equal(second.ecosystem.awesomeWatchLists[0].expiresAt, '2027-01-07T00:20:05Z');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('notify-feishu-stats: buildCard renders awesomeWatchLists open/restricted/unknown states and omits expired static milestone', () => {
  const getTodoBlock = (card) =>
    card.elements.find((e) => e.tag === 'markdown' && String(e.content || '').includes('待办与生态动态'))?.content || '';

  // 1. Open state -> prominent alert with submitUrl, no duplicate expired static 14d milestone
  const openCard = buildCard(
    makeBaseCardData({
      awesomePrs: [
        {
          id: 'ai-boost#1063',
          url: 'https://github.com/ai-boost/awesome-harness-engineering/pull/1063',
          state: 'open',
          merged: false,
          totalDiscussion: 0,
        },
      ],
      awesomeWatchLists: [
        {
          id: 'hesreallyhim/awesome-claude-code',
          owner: 'hesreallyhim',
          repo: 'awesome-claude-code',
          kit: 'agent-harness-starter',
          url: 'https://github.com/hesreallyhim/awesome-claude-code',
          submitUrl: 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose',
          status: 'open',
          limit: 'NO_LIMIT',
          expiresAt: null,
        },
      ],
    }),
    null
  );
  const openTodo = getTodoBlock(openCard);
  assert.ok(openTodo.includes('ai-boost#1063'));
  assert.ok(openTodo.includes('Awesome 投稿已解封'));
  assert.ok(openTodo.includes('hesreallyhim/awesome-claude-code'));
  assert.ok(openTodo.includes('https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose'));
  assert.ok(!openTodo.includes('满 14 天'), 'expired static awesome-claude-code-14d gate should be removed');
  assert.ok(!JSON.stringify(openCard).includes('COLLABORATORS_ONLY'));
  assert.ok(!JSON.stringify(openCard).includes('interactionAbility'));

  // 2. Restricted with expiresAt -> compact status including expected unlock time in CST
  const restrictedExpCard = buildCard(
    makeBaseCardData({
      awesomeWatchLists: [
        {
          id: 'hesreallyhim/awesome-claude-code',
          owner: 'hesreallyhim',
          repo: 'awesome-claude-code',
          kit: 'agent-harness-starter',
          url: 'https://github.com/hesreallyhim/awesome-claude-code',
          submitUrl: 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose',
          status: 'restricted',
          limit: 'COLLABORATORS_ONLY',
          expiresAt: '2027-01-07T00:20:05Z',
        },
      ],
    }),
    null
  );
  const restrictedExpTodo = getTodoBlock(restrictedExpCard);
  assert.ok(restrictedExpTodo.includes('Awesome 投稿门禁'));
  assert.ok(restrictedExpTodo.includes('hesreallyhim/awesome-claude-code'));
  assert.ok(restrictedExpTodo.includes('预计 2027-01-07 08:20 CST 解封'));
  assert.ok(!restrictedExpTodo.includes('Awesome 投稿已解封'));
  assert.ok(!JSON.stringify(restrictedExpCard).includes('COLLABORATORS_ONLY'));

  // 3. Restricted without expiresAt (e.g. REST fallback) -> compact ongoing watch hint
  const restrictedNoExpCard = buildCard(
    makeBaseCardData({
      awesomeWatchLists: [
        {
          id: 'hesreallyhim/awesome-claude-code',
          owner: 'hesreallyhim',
          repo: 'awesome-claude-code',
          url: 'https://github.com/hesreallyhim/awesome-claude-code',
          submitUrl: 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose',
          status: 'restricted',
          expiresAt: null,
        },
      ],
    }),
    null
  );
  const restrictedNoExpTodo = getTodoBlock(restrictedNoExpCard);
  assert.ok(restrictedNoExpTodo.includes('Awesome 投稿门禁'));
  assert.ok(restrictedNoExpTodo.includes('持续巡检中'));
  assert.ok(!restrictedNoExpTodo.includes('预计'));

  // 4. Unknown state -> honest compact status without false open alert
  const unknownCard = buildCard(
    makeBaseCardData({
      awesomeWatchLists: [
        {
          id: 'hesreallyhim/awesome-claude-code',
          owner: 'hesreallyhim',
          repo: 'awesome-claude-code',
          url: 'https://github.com/hesreallyhim/awesome-claude-code',
          submitUrl: 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose',
          status: 'unknown',
          expiresAt: null,
        },
      ],
    }),
    null
  );
  const unknownTodo = getTodoBlock(unknownCard);
  assert.ok(unknownTodo.includes('Awesome 投稿门禁'));
  assert.ok(unknownTodo.includes('状态暂不可用'));
  assert.ok(!unknownTodo.includes('Awesome 投稿已解封'));
});
