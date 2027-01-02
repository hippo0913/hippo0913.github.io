import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  analyzePostContent,
  buildFeishuFreshnessCard,
  buildLinkCheckSnapshot,
  checkLinksConcurrently,
  classifyHttpStatus,
  classifyNetworkError,
  computeFreshnessAge,
  detectVolatileSignals,
  extractOutboundUrls,
  isPlaceholderOrInternalUrl,
  loadLinkCheckSnapshot,
  probeUrl,
  sanitizeUrlForDisplay,
  scanPostsDirectory,
  validateLinkCheckSnapshot,
  walkMarkdownSafe,
  writeLinkCheckSnapshot,
} from '../tools/lib/content-freshness.mjs';
import {
  DEFAULT_SNAPSHOT_PATH,
  formatHumanReport,
  formatUsage,
  parseArgs,
  runFreshnessCheck,
} from '../tools/check-content-freshness.mjs';

const CLI_PATH = path.resolve(import.meta.dirname, '..', 'tools', 'check-content-freshness.mjs');

function writePost(root, relPath, content) {
  const full = path.join(root, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  return full;
}

test('extractOutboundUrls extracts structured and bare URLs with exact line numbers while ignoring code blocks, inline code, comments, and placeholders', () => {
  const md = [
    '---', // 1
    'title: Link Extraction Test', // 2
    'date: 2026-01-01 10:00:00', // 3
    'canonical: https://ignored-in-frontmatter.org/foo', // 4
    '---', // 5
    '', // 6
    'See [Anthropic Docs](https://docs.anthropic.com/en/docs#intro "Docs") and [Wiki](https://en.wikipedia.org/wiki/Bash_(Unix_shell)).', // 7
    'Own site [Home](https://hippo0913.com/stats/) and [GH](https://hippo0913.github.io/).', // 8
    'Bold bare link: **https://github.com/hippo0913/dotfiles**，以及表格 |https://openai.com/index/harness-engineering/|。', // 9
    'HTML link <a href="https://martinfowler.com/articles/harness-engineering.html">MF</a>.', // 10
    'Inline code `curl https://inline-code-ignored.org/api` and ``https://double-tick-ignored.org``.', // 11
    '<!-- https://comment-ignored.org/single -->', // 12
    '<!--', // 13
    'https://comment-ignored.org/multi', // 14
    '-->', // 15
    '```bash', // 16
    'curl https://codeblock-ignored.org/v1', // 17
    'curl http://localhost:3000/health', // 18
    '```', // 19
    '~~~yaml', // 20
    'url: https://tilde-fence-ignored.org/cfg', // 21
    '~~~', // 22
    'Placeholders: https://example.com/a http://127.0.0.1:8080/b http://localhost/c https://your-domain.com/d', // 23
    '[ref-doc]: https://arxiv.org/abs/2602.11988#top', // 24
    'Duplicate same line: https://arxiv.org/abs/2602.11988 and https://arxiv.org/abs/2602.11988#sec2', // 25
  ].join('\n');

  const urls = extractOutboundUrls(md);
  assert.deepEqual(urls, [
    { url: 'https://docs.anthropic.com/en/docs', line: 7 },
    { url: 'https://en.wikipedia.org/wiki/Bash_(Unix_shell)', line: 7 },
    { url: 'https://github.com/hippo0913/dotfiles', line: 9 },
    { url: 'https://openai.com/index/harness-engineering/', line: 9 },
    { url: 'https://martinfowler.com/articles/harness-engineering.html', line: 10 },
    { url: 'https://arxiv.org/abs/2602.11988', line: 24 },
    { url: 'https://arxiv.org/abs/2602.11988', line: 25 },
  ]);
});

test('isPlaceholderOrInternalUrl filters localhost, private/loopback IPs, example domains, templates, credentials, and non-HTTP protocols', () => {
  const blockedSamples = [
    'http://localhost:3000/api',
    'http://127.0.0.1:8080/test',
    'http://0.0.0.0:9000/',
    'http://[::1]:3000/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fe80::1]/',
    'http://[fd00::1]/',
    'http://10.0.0.5/internal',
    'http://172.16.0.1/admin',
    'http://192.168.1.10/router',
    'http://169.254.169.254/latest/meta-data/',
    'https://example.com/guide',
    'https://sub.example.org/path',
    'https://foo.local/api',
    'https://service.internal/v1',
    'https://demo.test/page',
    'https://your-domain.com/blog',
    'https://hippo0913.com/2026/12/01/demo/',
    'https://www.hippo0913.com/',
    'https://api.github.com/repos/{owner}/{repo}',
    'https://docs.site.com/<slug>',
    'https://user:secret@github.com/org/repo',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'ftp://files.example.org/a.tar.gz',
    'http://intranet/docs',
  ];

  for (const sample of blockedSamples) {
    assert.equal(isPlaceholderOrInternalUrl(sample), true, `Expected filtered: ${sample}`);
  }

  const allowedSamples = [
    'https://github.com/hippo0913/dotfiles',
    'https://docs.anthropic.com/en/docs',
    'https://arxiv.org/abs/2602.11988',
    'http://gitforwindows.org/',
  ];
  for (const sample of allowedSamples) {
    assert.equal(isPlaceholderOrInternalUrl(sample), false, `Expected allowed: ${sample}`);
  }
});

test('sanitizeUrlForDisplay redacts sensitive query params while preserving non-sensitive params', () => {
  const sanitized = sanitizeUrlForDisplay(
    'https://api.vendor.dev/v1/docs?page=2&api_key=secret123&token=abc&ref=blog'
  );
  assert.match(sanitized, /page=2/);
  assert.match(sanitized, /ref=blog/);
  assert.doesNotMatch(sanitized, /secret123/);
  assert.doesNotMatch(sanitized, /token=abc/);
  assert.match(sanitized, /api_key=%3Credacted%3E/);
  assert.match(sanitized, /token=%3Credacted%3E/);
});

test('computeFreshnessAge and detectVolatileSignals accurately gate 90-day high-volatility evergreen posts', () => {
  const now = new Date('2027-01-02T12:00:00+08:00');

  // Published 150d ago, updated 10d ago -> NOT stale
  const refreshed = computeFreshnessAge(
    { date: '2026-08-01 10:00:00', updated: '2026-12-23 10:00:00' },
    now,
    90
  );
  assert.equal(refreshed.effectiveField, 'updated');
  assert.equal(refreshed.ageDays, 10);
  assert.equal(refreshed.isStale, false);

  // Boundary: exactly 90 days -> NOT stale; 91 days -> stale
  const day90 = computeFreshnessAge({ date: '2026-10-04 12:00:00' }, now, 90);
  assert.equal(day90.ageDays, 90);
  assert.equal(day90.isStale, false);

  const day91 = computeFreshnessAge({ date: '2026-10-03 11:00:00' }, now, 90);
  assert.equal(day91.ageDays, 91);
  assert.equal(day91.isStale, true);

  // Stale evergreen post with CLI + version + config -> needsRefresh = true
  const techPost = analyzePostContent(
    [
      '---',
      'title: MCP Inspector CLI 实战',
      'date: 2026-09-01 10:00:00',
      '---',
      '基于 `@modelcontextprotocol/inspector@2.21.0` 和 `settings.json` 配置：',
      '```bash',
      'npx @modelcontextprotocol/inspector@2.21.0 --cli --strict',
      '```',
      '```json',
      '{"mcpServers": {}}',
      '```',
    ].join('\n'),
    'source/_posts/tech.md',
    { now, staleDays: 90 }
  );
  assert.equal(techPost.needsRefresh, true);
  assert.deepEqual(techPost.signals, ['cli', 'version', 'config']);

  // Stale non-volatile essay (no CLI / version / config; only IP address) -> needsRefresh = false
  const essay = analyzePostContent(
    [
      '---',
      'title: 写作思考随笔',
      'date: 2026-06-01 10:00:00',
      '---',
      '这是一篇关于技术写作节奏和复盘习惯的随笔。内网地址如 192.168.1.1 不算软件版本。',
    ].join('\n'),
    'source/_posts/essay.md',
    { now, staleDays: 90 }
  );
  assert.equal(essay.isStale, true);
  assert.equal(essay.isHighVolatility, false);
  assert.equal(essay.needsRefresh, false);
  assert.deepEqual(detectVolatileSignals('纯文本随笔，127.0.0.1 仅示例。').signals, []);
});

test('classifyHttpStatus and classifyNetworkError separate broken (404/410/DNS) from blocked (403/429) and timeout/warn', () => {
  assert.equal(classifyHttpStatus(200).status, 'ok');
  assert.equal(classifyHttpStatus(204).status, 'ok');
  assert.equal(classifyHttpStatus(404).status, 'broken');
  assert.equal(classifyHttpStatus(410).status, 'broken');
  assert.equal(classifyHttpStatus(403).status, 'blocked');
  assert.equal(classifyHttpStatus(429).status, 'blocked');
  assert.equal(classifyHttpStatus(401).status, 'blocked');
  assert.equal(classifyHttpStatus(500).status, 'warn');
  assert.equal(classifyHttpStatus(503).status, 'warn');

  const dnsErr = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
  assert.equal(classifyNetworkError(dnsErr).status, 'broken');
  assert.equal(classifyNetworkError(dnsErr).reason, 'dns_error');

  const timeoutErr = new DOMException('Request timeout', 'TimeoutError');
  assert.equal(classifyNetworkError(timeoutErr).status, 'timeout');

  const connResetErr = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
  assert.equal(classifyNetworkError(connResetErr).status, 'warn');
});

test('probeUrl falls back from HEAD to GET, respects timeouts, and blocks SSRF redirect targets', async () => {
  // 1. HEAD 405 -> GET 200 => ok
  const methodsSeen = [];
  const res1 = await probeUrl('https://docs.example-real.org/guide', {
    fetchImpl: async (_url, init) => {
      methodsSeen.push(init.method);
      if (init.method === 'HEAD') return { status: 405, headers: new Headers() };
      return { status: 200, headers: new Headers(), body: { cancel: async () => {} } };
    },
  });
  assert.deepEqual(methodsSeen, ['HEAD', 'GET']);
  assert.equal(res1.status, 'ok');
  assert.equal(res1.method, 'GET');
  assert.equal(res1.fallbackFromHead, true);

  // 2. HEAD 200 -> does NOT issue GET
  const methodsSeen2 = [];
  const res2 = await probeUrl('https://docs.example-real.org/fast', {
    fetchImpl: async (_url, init) => {
      methodsSeen2.push(init.method);
      return { status: 200, headers: new Headers() };
    },
  });
  assert.deepEqual(methodsSeen2, ['HEAD']);
  assert.equal(res2.status, 'ok');
  assert.equal(res2.method, 'HEAD');

  // 3. HEAD 403 -> GET 403 => blocked (NOT broken)
  const res3 = await probeUrl('https://protected.real-site.io/page', {
    fetchImpl: async () => ({ status: 403, headers: new Headers() }),
  });
  assert.equal(res3.status, 'blocked');
  assert.equal(res3.httpStatus, 403);

  // 4. HEAD 429 -> GET 429 => blocked (NOT broken)
  const res4 = await probeUrl('https://ratelimited.real-site.io/page', {
    fetchImpl: async () => ({ status: 429, headers: new Headers() }),
  });
  assert.equal(res4.status, 'blocked');
  assert.equal(res4.httpStatus, 429);

  // 5. HEAD 404 -> GET 410 => broken
  const res5 = await probeUrl('https://gone.real-site.io/old', {
    fetchImpl: async (_url, init) => ({
      status: init.method === 'HEAD' ? 404 : 410,
      headers: new Headers(),
    }),
  });
  assert.equal(res5.status, 'broken');
  assert.equal(res5.httpStatus, 410);

  // 6. DNS ENOTFOUND => broken immediately on HEAD
  const dnsCalls = [];
  const res6 = await probeUrl('https://nonexistent.invalid-real-domain.xyz/', {
    fetchImpl: async (_url, init) => {
      dnsCalls.push(init.method);
      const err = new TypeError('fetch failed');
      err.cause = { code: 'ENOTFOUND' };
      throw err;
    },
  });
  assert.deepEqual(dnsCalls, ['HEAD']);
  assert.equal(res6.status, 'broken');
  assert.equal(res6.reason, 'dns_error');

  // 7. Redirect to loopback/cloud-metadata IP => blocked as unsafe_redirect_target (SSRF protection)
  const redirectTargets = [];
  const res7 = await probeUrl('https://public-redirector.real-site.io/go', {
    fetchImpl: async (u) => {
      redirectTargets.push(u);
      return {
        status: 302,
        headers: new Headers({ location: 'http://169.254.169.254/latest/meta-data/' }),
      };
    },
  });
  assert.deepEqual(redirectTargets, ['https://public-redirector.real-site.io/go']);
  assert.equal(res7.status, 'warn');
  assert.equal(res7.reason, 'unsafe_redirect_target');

  // 8. Timeout triggers AbortSignal and classifies as timeout
  const res8 = await probeUrl('https://slow.real-site.io/hang', {
    timeoutMs: 30,
    fetchImpl: async (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason));
      }),
  });
  assert.equal(res8.status, 'timeout');
});

test('checkLinksConcurrently enforces concurrency cap and preserves deterministic order', async () => {
  const links = Array.from({ length: 10 }, (_, idx) => ({
    url: `https://site-${idx}.real-domain.org/page`,
    occurrences: [{ file: `source/_posts/p${idx}.md`, line: idx + 1, title: `Post ${idx}` }],
  }));

  let inFlight = 0;
  let maxInFlight = 0;
  const mockFetch = async (url, init) => {
    inFlight++;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    await new Promise((r) => setTimeout(r, 10));
    inFlight--;
    if (url.includes('site-2')) return { status: 404, headers: new Headers() };
    if (url.includes('site-4')) return { status: 429, headers: new Headers() };
    if (url.includes('site-6') && init.method === 'HEAD') return { status: 405, headers: new Headers() };
    return { status: 200, headers: new Headers() };
  };

  const report = await checkLinksConcurrently(links, {
    concurrency: 3,
    fetchImpl: mockFetch,
  });

  assert.ok(maxInFlight <= 3, `Expected max concurrency <= 3, got ${maxInFlight}`);
  assert.equal(report.counts.total, 10);
  assert.equal(report.counts.ok, 8);
  assert.equal(report.counts.broken, 1);
  assert.equal(report.counts.blocked, 1);
  assert.equal(report.broken[0].url, 'https://site-2.real-domain.org/page');
  assert.equal(report.broken[0].occurrences[0].file, 'source/_posts/p2.md');
  assert.equal(report.broken[0].occurrences[0].line, 3);
  assert.deepEqual(
    report.results.map((r) => r.url),
    links.map((l) => l.url)
  );
});

test('walkMarkdownSafe blocks symlink escape outside posts root and survives cyclic symlinks', () => {
  const outerTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'freshness-symlink-'));
  try {
    const postsDir = path.join(outerTmp, 'posts');
    const secretFile = path.join(outerTmp, 'secret.md');
    fs.mkdirSync(postsDir, { recursive: true });
    fs.writeFileSync(secretFile, '---\ntitle: Secret\n---\nhttps://secret.real-domain.org', 'utf8');
    writePost(postsDir, 'ok.md', '---\ntitle: OK\n---\nHello');

    fs.symlinkSync(secretFile, path.join(postsDir, 'escape.md'));
    fs.symlinkSync(postsDir, path.join(postsDir, 'loop-dir'));

    const walked = walkMarkdownSafe(postsDir);
    assert.equal(walked.length, 1);
    assert.ok(walked[0].endsWith('ok.md'));
  } finally {
    fs.rmSync(outerTmp, { recursive: true, force: true });
  }
});

test('runFreshnessCheck end-to-end with mock fetch and mock Feishu card builder', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'freshness-e2e-'));
  try {
    const postsDir = path.join(tmp, 'source', '_posts');
    writePost(
      postsDir,
      'ai-tools/stale-cli.md',
      [
        '---',
        'title: Stale CLI Guide',
        'date: 2026-08-01 10:00:00',
        '---',
        'Use `claude --effort high` with [Broken Doc](https://dead.real-domain.org/404?token=secret999).',
        'Also check [AntiBot](https://cf.real-domain.org/rate-limit) and [Live](https://ok.real-domain.org/doc).',
      ].join('\n')
    );
    writePost(
      postsDir,
      'ai-tools/fresh-post.md',
      [
        '---',
        'title: Fresh Post',
        'date: 2026-12-28 10:00:00',
        '---',
        'Duplicate link to [Broken Doc](https://dead.real-domain.org/404?token=secret999).',
      ].join('\n')
    );

    let sentCard = null;
    const { report, feishu } = await runFreshnessCheck({
      dir: postsDir,
      repoRoot: tmp,
      staleDays: 90,
      now: new Date('2027-01-02T12:00:00+08:00'),
      checkLinks: true,
      concurrency: 2,
      feishu: true,
      feishuSender: async (card) => {
        sentCard = card;
      },
      fetchImpl: async (url) => {
        if (url.includes('dead.real-domain.org')) return { status: 404, headers: new Headers() };
        if (url.includes('cf.real-domain.org')) return { status: 403, headers: new Headers() };
        return { status: 200, headers: new Headers() };
      },
    });

    assert.equal(report.summary.totalPosts, 2);
    assert.equal(report.summary.staleHighVolatilityPosts, 1);
    assert.equal(report.summary.uniqueExternalUrls, 3);
    assert.equal(report.linkCheck.counts.ok, 1);
    assert.equal(report.linkCheck.counts.blocked, 1);
    assert.equal(report.linkCheck.counts.broken, 1);

    const brokenItem = report.linkCheck.broken[0];
    assert.equal(brokenItem.occurrences.length, 2);
    assert.deepEqual(
      brokenItem.occurrences.map((o) => `${o.file}:${o.line}`),
      ['source/_posts/ai-tools/fresh-post.md:5', 'source/_posts/ai-tools/stale-cli.md:5']
    );

    assert.equal(feishu.sent, true);
    assert.equal(sentCard.header.template, 'red');
    const cardJson = JSON.stringify(sentCard);
    assert.match(cardJson, /source\/_posts\/ai-tools\/stale-cli\.md:5/);
    assert.doesNotMatch(cardJson, /secret999/);
    assert.doesNotMatch(cardJson, new RegExp(tmp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

    const human = formatHumanReport(report);
    assert.match(human, /\[BROKEN\] \(1\)/);
    assert.match(human, /\[BLOCKED \/ Anti-bot\] \(1\)/);
    assert.doesNotMatch(human, /secret999/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('buildFeishuFreshnessCard sets green/orange/red header accurately', () => {
  const healthy = buildFeishuFreshnessCard({
    scannedAt: '2027-01-02T00:00:00.000Z',
    staleDays: 90,
    summary: { totalPosts: 5, staleHighVolatilityPosts: 0, uniqueExternalUrls: 3, totalUrlOccurrences: 4 },
    stalePosts: [],
    linkCheck: { checked: true, counts: { total: 3, ok: 3, broken: 0, blocked: 0, timeout: 0, warn: 0 }, broken: [], blocked: [], timeout: [] },
  });
  assert.equal(healthy.header.template, 'green');

  const staleOnly = buildFeishuFreshnessCard({
    scannedAt: '2027-01-02T00:00:00.000Z',
    staleDays: 90,
    summary: { totalPosts: 5, staleHighVolatilityPosts: 1, uniqueExternalUrls: 3, totalUrlOccurrences: 4 },
    stalePosts: [{ file: 'source/_posts/a.md', title: 'Old', ageDays: 120, signals: ['cli'] }],
    linkCheck: { checked: false, counts: { total: 3, ok: 0, broken: 0, blocked: 0, timeout: 0, warn: 0 }, broken: [], blocked: [], timeout: [] },
  });
  assert.equal(staleOnly.header.template, 'orange');
});

test('parseArgs validates flags strictly and CLI runs cleanly offline with --json and --feishu --dry-run', () => {
  const parsed = parseArgs([
    '--stale-days=45',
    '--check-links',
    '--concurrency',
    '4',
    '--timeout-ms=5000',
    '--json',
    '--feishu',
    '--dry-run',
  ]);
  assert.equal(parsed.staleDays, 45);
  assert.equal(parsed.checkLinks, true);
  assert.equal(parsed.concurrency, 4);
  assert.equal(parsed.timeoutMs, 5000);
  assert.equal(parsed.json, true);
  assert.equal(parsed.feishu, true);
  assert.equal(parsed.dryRun, true);

  assert.throws(() => parseArgs(['--stale-days', '0']), /Out-of-range/);
  assert.throws(() => parseArgs(['--stale-days', 'abc']), /Invalid/);
  assert.throws(() => parseArgs(['--concurrency', '99']), /Out-of-range/);
  assert.throws(() => parseArgs(['--timeout-ms', '50']), /Out-of-range/);
  assert.throws(() => parseArgs(['--dir', 'bad\0path']), /Invalid --dir/);
  assert.throws(() => parseArgs(['--bogus']), /Unknown argument/);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'freshness-cli-'));
  try {
    writePost(
      tmp,
      'demo.md',
      [
        '---',
        'title: CLI Demo',
        'date: 2026-01-01 00:00:00',
        '---',
        'Run `npm test` and visit [GitHub](https://github.com/hippo0913/dotfiles).',
      ].join('\n')
    );

    const okRun = spawnSync(
      process.execPath,
      [CLI_PATH, '--dir', tmp, '--stale-days', '30', '--json', '--feishu', '--dry-run'],
      { encoding: 'utf8' }
    );
    assert.equal(okRun.status, 0, okRun.stderr);
    const out = JSON.parse(okRun.stdout);
    assert.equal(out.summary.totalPosts, 1);
    assert.equal(out.summary.staleHighVolatilityPosts, 1);
    assert.equal(out.summary.uniqueExternalUrls, 1);
    assert.equal(out.feishu.dryRun, true);
    assert.equal(out.feishu.card.header.template, 'orange');

    const badRun = spawnSync(process.execPath, [CLI_PATH, '--stale-days', '-1'], {
      encoding: 'utf8',
    });
    assert.equal(badRun.status, 1);
    assert.match(badRun.stderr, /Invalid --stale-days/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('--write-snapshot CLI flag parsing supports default path, custom path, equals syntax, and strict validation', () => {
  assert.equal(parseArgs(['--check-links']).writeSnapshot, null);
  assert.equal(parseArgs(['--check-links', '--write-snapshot']).writeSnapshot, DEFAULT_SNAPSHOT_PATH);
  assert.equal(parseArgs(['--write-snapshot', '--check-links']).writeSnapshot, DEFAULT_SNAPSHOT_PATH);
  assert.equal(parseArgs(['--write-snapshot', '--check-links']).checkLinks, true);
  assert.equal(
    parseArgs(['--check-links', '--write-snapshot', 'tmp/custom-snap.json']).writeSnapshot,
    path.resolve('tmp/custom-snap.json')
  );
  assert.equal(
    parseArgs(['--write-snapshot=tmp/eq-snap.json', '--check-links']).writeSnapshot,
    path.resolve('tmp/eq-snap.json')
  );

  assert.throws(() => parseArgs(['--write-snapshot=']), /Invalid --write-snapshot/);
  assert.throws(() => parseArgs(['--write-snapshot', '']), /Invalid --write-snapshot/);
  assert.throws(() => parseArgs(['--write-snapshot', 'bad\0path']), /Invalid --write-snapshot/);
  assert.match(formatUsage(), /--write-snapshot \[path\]/);
});

test('buildLinkCheckSnapshot & runFreshnessCheck write lightweight snapshot on --check-links and skip without --check-links', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'freshness-snap-'));
  try {
    const postsDir = path.join(tmp, 'source', '_posts');
    writePost(
      postsDir,
      'ai-tools/post-a.md',
      [
        '---',
        'title: Post A',
        'date: 2026-08-01 10:00:00',
        '---',
        'Links: [Dead404](https://dead.real-domain.org/404?api_key=secret123) [DeadDNS](https://nx.nonexistent-real-domain.xyz/x) [Blocked](https://cf.real-domain.org/b) [Slow](https://slow.real-domain.org/s) [Warn500](https://err.real-domain.org/500) [Ok](https://ok.real-domain.org/good)',
      ].join('\n')
    );
    writePost(
      postsDir,
      'ai-tools/post-b.md',
      [
        '---',
        'title: Post B',
        'date: 2026-12-20 10:00:00',
        '---',
        'Same broken link: [Dead404](https://dead.real-domain.org/404?api_key=secret123)',
      ].join('\n')
    );

    const customSnapPath = path.join(tmp, 'out', 'custom-snapshot.json');
    const mockFetch = async (url, init) => {
      if (url.includes('dead.real-domain.org')) return { status: 404, headers: new Headers() };
      if (url.includes('nx.nonexistent-real-domain.xyz')) {
        const err = new TypeError('fetch failed');
        err.cause = { code: 'ENOTFOUND' };
        throw err;
      }
      if (url.includes('cf.real-domain.org')) return { status: 403, headers: new Headers() };
      if (url.includes('err.real-domain.org')) return { status: 503, headers: new Headers() };
      if (url.includes('slow.real-domain.org')) {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(init.signal.reason));
        });
      }
      return { status: 200, headers: new Headers() };
    };

    const now = new Date('2027-01-02T12:00:00+08:00');
    const { snapshot, snapshotPath } = await runFreshnessCheck({
      dir: postsDir,
      repoRoot: tmp,
      now,
      checkLinks: true,
      timeoutMs: 30,
      concurrency: 3,
      writeSnapshot: customSnapPath,
      fetchImpl: mockFetch,
    });

    assert.equal(snapshotPath, customSnapPath);
    assert.ok(fs.existsSync(customSnapPath), 'expected snapshot file to be written');

    const persisted = JSON.parse(fs.readFileSync(customSnapPath, 'utf8'));
    assert.deepEqual(persisted, snapshot);
    assert.deepEqual(Object.keys(persisted).sort(), ['broken', 'checkedAt', 'summary']);
    assert.equal(persisted.checkedAt, now.toISOString());
    assert.deepEqual(persisted.summary, {
      total: 6,
      ok: 1,
      broken: 2,
      blocked: 1,
      warn: 2, // 1 timeout + 1 http_503
    });
    assert.equal('ok' in persisted, false, 'must not contain redundant top-level ok URL list');
    assert.equal('results' in persisted, false);
    assert.equal(persisted.broken.length, 2);

    const broken404 = persisted.broken.find((b) => b.status === 404);
    assert.ok(broken404, 'expected 404 broken entry');
    assert.doesNotMatch(broken404.url, /secret123/);
    assert.match(broken404.url, /api_key=%3Credacted%3E/);
    assert.equal(broken404.error, 'http_404');
    assert.deepEqual(broken404.sources, [
      'source/_posts/ai-tools/post-a.md:5',
      'source/_posts/ai-tools/post-b.md:5',
    ]);

    const brokenDns = persisted.broken.find((b) => b.status === null);
    assert.ok(brokenDns, 'expected DNS broken entry');
    assert.equal(brokenDns.url, 'https://nx.nonexistent-real-domain.xyz/x');
    assert.equal(brokenDns.error, 'dns_error: ENOTFOUND');
    assert.deepEqual(brokenDns.sources, ['source/_posts/ai-tools/post-a.md:5']);

    // Default snapshot target resolves under repoRoot when writeSnapshot: true
    const defaultRes = await runFreshnessCheck({
      dir: postsDir,
      repoRoot: tmp,
      now,
      checkLinks: true,
      timeoutMs: 30,
      writeSnapshot: true,
      fetchImpl: async () => ({ status: 200, headers: new Headers() }),
    });
    const expectedDefault = path.join(tmp, 'tools', 'content-freshness-snapshot.json');
    assert.equal(defaultRes.snapshotPath, expectedDefault);
    assert.ok(fs.existsSync(expectedDefault));

    // Without --check-links, --write-snapshot MUST NOT overwrite existing snapshot and must warn
    const warnings = [];
    const beforeContent = fs.readFileSync(customSnapPath, 'utf8');
    const skippedRes = await runFreshnessCheck({
      dir: postsDir,
      repoRoot: tmp,
      checkLinks: false,
      writeSnapshot: customSnapPath,
      logger: { warn: (msg) => warnings.push(String(msg)) },
    });
    assert.equal(skippedRes.snapshot, null);
    assert.equal(skippedRes.snapshotPath, null);
    assert.equal(fs.readFileSync(customSnapPath, 'utf8'), beforeContent);
    assert.ok(warnings.some((w) => w.includes('--check-links')));

    // CLI subprocess: --write-snapshot without --check-links keeps --json stdout pure and warns on stderr
    const cliSkipped = spawnSync(
      process.execPath,
      [CLI_PATH, '--dir', postsDir, '--write-snapshot', customSnapPath, '--json'],
      { encoding: 'utf8' }
    );
    assert.equal(cliSkipped.status, 0, cliSkipped.stderr);
    assert.doesNotThrow(() => JSON.parse(cliSkipped.stdout));
    assert.match(cliSkipped.stderr, /Skipped --write-snapshot/);
    assert.equal(fs.readFileSync(customSnapPath, 'utf8'), beforeContent);

    // Direct helper guardrails
    assert.throws(() => buildLinkCheckSnapshot({ checked: false }), /--check-links/);
    assert.equal(validateLinkCheckSnapshot({ checkedAt: 'bad', summary: {}, broken: [] }).ok, false);
    assert.throws(() => writeLinkCheckSnapshot({}, customSnapPath), /Invalid link-check snapshot/);
    assert.equal(loadLinkCheckSnapshot(path.join(tmp, 'nonexistent.json')), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
