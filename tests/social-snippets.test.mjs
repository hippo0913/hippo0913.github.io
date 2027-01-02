import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { walkMarkdown } from '../tools/lib/post-adapter.mjs';
import {
  X_MAX_WEIGHTED_CHARS,
  fitTweetText,
  generateSocialSnippets,
  measureXWeightedLength,
  parsePostForSocial,
  sanitizeSensitiveText,
  validateSocialBundle,
} from '../tools/lib/social-snippets.mjs';
import {
  OUTPUT_FILE_NAMES,
  REPO_ROOT,
  parseCliArgs,
  resolveSafeInputPath,
  resolveSafeOutDir,
  writeSocialBundle,
} from '../tools/generate-social-snippets.mjs';

const CLI_PATH = path.join(REPO_ROOT, 'tools', 'generate-social-snippets.mjs');
const POSTS_ROOT = path.join(REPO_ROOT, 'source', '_posts');

test('parsePostForSocial extracts frontmatter, conclusions, commands, code, tables, and companion kit across 3 pillars', () => {
  const cases = [
    {
      rel: 'antigravity/adv-01-agyr-launcher-isolation-and-notifications.md',
      expectedSeries: 'antigravity-advanced',
      expectedKit: 'hippo0913/agy-multi-session-kit',
      expectCommands: true,
    },
    {
      rel: 'ai-tools/claude-code-hooks-guard-workflow.md',
      expectedSeries: 'claude-code-advanced',
      expectedKit: 'hippo0913/agent-harness-starter',
      expectCommands: false,
    },
    {
      rel: 'linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance.md',
      expectedSeries: 'ubuntu-gnome',
      expectedKit: 'hippo0913/ubuntu-dev-workstation-kit',
      expectCommands: true,
    },
  ];

  for (const tc of cases) {
    const abs = path.join(POSTS_ROOT, tc.rel);
    const raw = fs.readFileSync(abs, 'utf8');
    const parsed = parsePostForSocial(raw, { relPath: tc.rel });

    assert.ok(parsed.meta.title.length > 5, `${tc.rel} title`);
    assert.ok(parsed.meta.description.length > 10, `${tc.rel} description`);
    assert.equal(parsed.meta.seriesKey, tc.expectedSeries, `${tc.rel} seriesKey`);
    assert.equal(parsed.meta.companionKit?.fullName, tc.expectedKit, `${tc.rel} companionKit`);
    assert.match(parsed.meta.canonicalUrl, /^https:\/\/hippo0913\.com\/\d{4}\/\d{2}\/\d{2}\//);
    assert.ok(parsed.extracted.conclusions.length >= 2, `${tc.rel} conclusions`);
    assert.ok(parsed.extracted.tables.length >= 1, `${tc.rel} tables`);
    assert.ok(parsed.extracted.codeSnippets.length >= 1, `${tc.rel} codeSnippets`);
    if (tc.expectCommands) {
      assert.ok(parsed.extracted.commands.length >= 1, `${tc.rel} commands`);
    }
  }
});

test('generateSocialSnippets satisfies all 4 platform format constraints on every real Chinese post', () => {
  const allPosts = walkMarkdown(POSTS_ROOT);
  assert.ok(allPosts.length >= 50, `Expected real posts under source/_posts, found ${allPosts.length}`);

  for (const abs of allPosts) {
    const rel = path.relative(POSTS_ROOT, abs).replace(/\\/g, '/');
    const raw = fs.readFileSync(abs, 'utf8');
    const bundle = generateSocialSnippets(raw, { relPath: rel });

    assert.equal(
      bundle.validation.ok,
      true,
      `Validation failed for ${rel}: ${bundle.validation.errors.join('; ')}`
    );

    // Xiaohongshu: 4-5 image cards, zero bare URLs
    const xhs = bundle.drafts.xiaohongshu;
    assert.ok(xhs.cards.length >= 4 && xhs.cards.length <= 5, `${rel} xhs cards=${xhs.cards.length}`);
    assert.equal(/https?:\/\//i.test(xhs.markdown), false, `${rel} xhs must not contain bare URL`);

    // X Thread: strictly 5 tweets, each <= 280 weighted chars
    const xDraft = bundle.drafts.x;
    assert.equal(xDraft.tweets.length, 5, `${rel} x tweets length`);
    for (let i = 0; i < 5; i++) {
      const tw = xDraft.tweets[i];
      assert.ok(tw.text.startsWith(`${i + 1}/5`), `${rel} tweet ${i + 1} prefix`);
      assert.ok(
        measureXWeightedLength(tw.text) <= X_MAX_WEIGHTED_CHARS,
        `${rel} tweet ${i + 1} weight=${tw.weightedLength}`
      );
    }

    // Reddit: zero bare URLs, self-contained engineering sections
    const reddit = bundle.drafts.reddit;
    assert.equal(/https?:\/\//i.test(reddit.body), false, `${rel} reddit body bare URL`);
    assert.equal(/https?:\/\//i.test(reddit.markdown), false, `${rel} reddit markdown bare URL`);
    assert.ok(reddit.body.includes('## Context & Problem'), `${rel} reddit context section`);
    assert.ok(reddit.body.includes('## Trade-offs & Caveats'), `${rel} reddit caveats section`);

    // Zhihu Q&A: suggested questions + direct answer, no Mermaid, no 谢邀
    const zhihu = bundle.drafts.zhihu;
    assert.ok(zhihu.suggestedQuestions.length >= 2, `${rel} zhihu questions`);
    assert.ok(zhihu.body.startsWith('先说结论：'), `${rel} zhihu direct answer opening`);
    assert.equal(/```mermaid|\{%\s*mermaid/i.test(zhihu.markdown), false, `${rel} zhihu no mermaid`);
  }
});

test('generateSocialSnippets degrades cleanly on minimal post without tables, code blocks, or companion kit', () => {
  const minimalMd = [
    '---',
    'title: 精简排障记录：修复本地构建端口冲突',
    'date: 2026-12-20 09:00:00',
    'description: 排查本地静态站点预览端口被占用后的最小修复思路，避免反复手杀进程。',
    'tags:',
    '  - 工作流与入门',
    'categories:',
    '  - Linux 工具',
    '---',
    '',
    '本地调试时经常遇到端口已经被残留进程占用的情况。',
    '',
    '## 定位思路',
    '',
    '先确认监听进程再决定释放端口，不要直接强杀整个终端会话。',
    '',
    '- 检查当前监听端口的 PID 与命令行参数',
    '- 仅在确认是旧预览进程时发送终止信号',
  ].join('\n');

  const bundle = generateSocialSnippets(minimalMd, { relPath: 'misc/minimal-port-fix.md' });
  assert.equal(bundle.meta.companionKit, null);
  assert.equal(bundle.extracted.tables.length, 0);
  assert.equal(bundle.extracted.codeSnippets.length, 0);
  assert.equal(bundle.drafts.xiaohongshu.cards.length, 4);
  assert.equal(bundle.drafts.x.tweets.length, 5);
  assert.equal(bundle.validation.ok, true, bundle.validation.errors.join('; '));
});

test('anti-AI voice, anti-hard-ad, secret redaction, and validator rejection work reliably', () => {
  // Construct synthetic secret patterns dynamically so tests stay clean of literal credentials
  const fakeSk = 'sk-' + 'ProjDummyValue1234567890abcd';
  const fakeGhp = 'ghp_' + 'DummyTokenValue1234567890abcd';
  const fakeHook = 'https://open.feishu.cn/open-apis/bot/v2/hook/' + 'dummy-hook-token-12345';

  const noisyPost = [
    '---',
    'title: 自动化脚本配置排查记录',
    'date: 2026-12-22 10:00:00',
    'description: 在当今快速发展的AI时代，赋能重塑工作流，整理可复现的脚本排查步骤。',
    'tags:',
    '  - 工程化实战',
    'categories:',
    '  - AI 工具系列',
    '---',
    '',
    '话不多说，欢迎关注我的主页一键三连，配置文件位于 /home/alice/secrets/app.conf 和 /Users/bob/.env。',
    '',
    '<!-- more -->',
    '',
    '## 关键命令',
    '',
    '```bash',
    `export OPENAI_API_KEY="${fakeSk}"`,
    `export GH_TOKEN="${fakeGhp}"`,
    `curl -X POST ${fakeHook} -d '{"msg":"ok"}'`,
    'node tools/lint-content.mjs',
    '```',
  ].join('\n');

  const bundle = generateSocialSnippets(noisyPost, { relPath: 'ai-tools/noisy-sample.md' });
  assert.equal(bundle.validation.ok, true, bundle.validation.errors.join('; '));

  const combined = [
    bundle.drafts.xiaohongshu.markdown,
    bundle.drafts.x.markdown,
    bundle.drafts.reddit.markdown,
    bundle.drafts.zhihu.markdown,
  ].join('\n');

  assert.equal(combined.includes(fakeSk), false);
  assert.equal(combined.includes(fakeGhp), false);
  assert.equal(combined.includes('dummy-hook-token-12345'), false);
  assert.equal(combined.includes('/home/alice'), false);
  assert.equal(combined.includes('/Users/bob'), false);
  assert.equal(combined.includes('一键三连'), false);
  assert.equal(combined.includes('赋能'), false);

  // Verify sanitizeSensitiveText directly handles paths with and without trailing slash
  assert.equal(sanitizeSensitiveText('cd /home/alice && cat /home/alice/.env'), 'cd ~ && cat ~/.env');
  assert.equal(sanitizeSensitiveText('keep /home/user/.ssh intact'), 'keep /home/user/.ssh intact');

  // Verify validateSocialBundle catches injected violations cleanly
  const poisoned = structuredClone(bundle);
  poisoned.drafts.reddit.body += '\nhttps://example.com/spam';
  poisoned.drafts.x.tweets[0].text = '1/5 ' + '测'.repeat(160);
  poisoned.drafts.xiaohongshu.cards = poisoned.drafts.xiaohongshu.cards.slice(0, 2);
  poisoned.drafts.zhihu.markdown += '\n谢邀，一键三连赋能重塑！\n<!-- more -->';
  const v = validateSocialBundle(poisoned);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes('reddit: must not contain bare')));
  assert.ok(v.errors.some((e) => e.includes('x: tweet 1/5 exceeds')));
  assert.ok(v.errors.some((e) => e.includes('xiaohongshu: expected 4-5 cards')));
  assert.ok(v.errors.some((e) => e.includes('zhihu: residual Hexo tag')));
  assert.ok(v.errors.some((e) => e.includes('zhihu: hard-sell template')));
  assert.ok(v.errors.some((e) => e.includes('zhihu: AI cliché')));
});

test('measureXWeightedLength and fitTweetText strictly enforce 280 weighted-char limit even with long tails', () => {
  assert.equal(measureXWeightedLength('hello https://hippo0913.com/very/long/path/with/query?utm_source=x'), 6 + 23);
  assert.equal(measureXWeightedLength('中文AB'), 2 * 2 + 2);

  const longBody = '1/5 ' + '这是一个非常长的中文工程复盘句子用来测试推文裁剪边界。'.repeat(12);
  const longTail = [
    '完整笔记：https://hippo0913.com/2026/12/01/test/?utm_source=x',
    '开源脚本：https://github.com/hippo0913/agent-harness-starter?utm_source=x',
    '#TagOne #TagTwo',
  ].join('\n');
  const fitted = fitTweetText(longBody, { tail: longTail });
  assert.ok(measureXWeightedLength(fitted) <= X_MAX_WEIGHTED_CHARS);
  assert.ok(fitted.includes('https://hippo0913.com/2026/12/01/test/?utm_source=x'));

  // Regression P0-2: short URL (<23 ASCII chars) weighted as 23 must never overflow 280
  const shortUrlTweet = fitTweetText(`3/5 ${'a'.repeat(258)} http://a.co ${'b'.repeat(20)}`);
  assert.ok(
    measureXWeightedLength(shortUrlTweet) <= X_MAX_WEIGHTED_CHARS,
    `Expected <= 280, got ${measureXWeightedLength(shortUrlTweet)}`
  );
  assert.equal(/https?:\/\/[^\s]*…$/.test(shortUrlTweet), false);

  const multiShortUrls = fitTweetText(
    `3/5 实测 http://127.0.0.1:80 与 http://a.co 代理链路 ${'测试'.repeat(90)}`,
    { tail: 'https://hippo0913.com/demo/' }
  );
  assert.ok(measureXWeightedLength(multiShortUrls) <= X_MAX_WEIGHTED_CHARS);
});

test('Xiaohongshu strips bare URLs from title and parsePostForSocial sanitizes tags and categories', () => {
  const fakeSk = 'sk-' + 'TagLeakDummy1234567890abcdef';
  const postWithUrlTitle = [
    '---',
    'title: 本地调试 http://localhost:4000 端口冲突排障记录',
    'date: 2026-12-25 10:00:00',
    'description: 排查本地 http://localhost:4000 端口被占用的快速定位方法。',
    'tags:',
    `  - ${fakeSk}`,
    '  - /home/alice/dev-tag',
    '  - http://localhost:4000',
    '  - Linux 环境',
    'categories:',
    '  - Linux 工具 /home/alice/cat',
    '---',
    '',
    '本地起预览服务时经常遇到端口占用导致启动失败。',
    '',
    '## 快速排查',
    '',
    '```bash',
    'curl -I http://localhost:4000/',
    '```',
  ].join('\n');

  const bundle = generateSocialSnippets(postWithUrlTitle, { relPath: 'linux-tools/local-port-debug.md' });
  assert.equal(bundle.validation.ok, true, bundle.validation.errors.join('; '));
  assert.equal(/https?:\/\//i.test(bundle.drafts.xiaohongshu.markdown), false);
  assert.equal(bundle.drafts.xiaohongshu.titles.some((t) => /https?:\/\//i.test(t)), false);
  assert.equal(bundle.meta.tags.some((t) => t.includes(fakeSk) || t.includes('/home/alice')), false);
  assert.equal(bundle.meta.categories.some((c) => c.includes('/home/alice')), false);
});

test('CLI supports --out directory writing and --json structured output end-to-end', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-social-cli-'));
  const outDir = path.join(tmpDir, 'out-bundle');
  const sampleRel = 'source/_posts/antigravity/adv-01-agyr-launcher-isolation-and-notifications.md';

  try {
    // 1) --json only (no files written)
    const jsonOnlyRaw = execFileSync(process.execPath, [CLI_PATH, sampleRel, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    const jsonOnly = JSON.parse(jsonOnlyRaw);
    assert.equal(jsonOnly.meta.slug, 'adv-01-agyr-launcher-isolation-and-notifications');
    assert.equal(jsonOnly.validation.ok, true);
    assert.equal(jsonOnly.drafts.x.tweets.length, 5);
    assert.equal(fs.existsSync(outDir), false);

    // 2) --out + --json
    const writtenRaw = execFileSync(process.execPath, [CLI_PATH, sampleRel, '--out', outDir, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    const writtenPayload = JSON.parse(writtenRaw);
    assert.equal(writtenPayload.validation.ok, true);
    assert.deepEqual(
      writtenPayload.output.files.sort(),
      Object.values(OUTPUT_FILE_NAMES).sort()
    );

    for (const fileName of Object.values(OUTPUT_FILE_NAMES)) {
      const p = path.join(outDir, fileName);
      assert.ok(fs.existsSync(p), `Missing generated file ${fileName}`);
      assert.ok(fs.statSync(p).size > 100, `Unexpectedly tiny file ${fileName}`);
    }

    const redditDisk = fs.readFileSync(path.join(outDir, OUTPUT_FILE_NAMES.reddit), 'utf8');
    assert.equal(/https?:\/\//i.test(redditDisk), false);

    const manifestDisk = JSON.parse(fs.readFileSync(path.join(outDir, OUTPUT_FILE_NAMES.manifest), 'utf8'));
    assert.equal(manifestDisk.meta.companionKit.fullName, 'hippo0913/agy-multi-session-kit');

    // 3) --help exits 0
    const helpText = execFileSync(process.execPath, [CLI_PATH, '--help'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.match(helpText, /--out <dir>/);
    assert.match(helpText, /--json/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('security guardrails block path traversal, symlink escapes, protected --out dirs, and bad CLI flags', () => {
  // 1) Input path traversal & non-md rejection
  assert.throws(
    () => resolveSafeInputPath('source/_posts/../../README.md'),
    /escapes allowed posts root/
  );
  assert.throws(
    () => resolveSafeInputPath('package.json'),
    /must be a \.md file/
  );
  assert.throws(
    () => resolveSafeInputPath('source/_posts/antigravity/adv-01.md\0.txt'),
    /null byte/
  );

  // 2) Symlink input file & symlink parent directory escape
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-social-sec-'));
  const fakePostsRoot = path.join(tmpBase, 'posts');
  const outsideDir = path.join(tmpBase, 'outside');
  fs.mkdirSync(fakePostsRoot, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  const secretMd = path.join(outsideDir, 'secret.md');
  fs.writeFileSync(secretMd, '---\ntitle: Secret\n---\nbody\n', 'utf8');
  const symlinkFile = path.join(fakePostsRoot, 'escape-file.md');
  fs.symlinkSync(secretMd, symlinkFile);

  const symlinkDir = path.join(fakePostsRoot, 'escape-dir');
  fs.symlinkSync(outsideDir, symlinkDir);

  const outSymlinkDir = path.join(tmpBase, 'out-link');
  fs.symlinkSync(outsideDir, outSymlinkDir);

  const outWithPoisonedFile = path.join(tmpBase, 'out-poison');
  fs.mkdirSync(outWithPoisonedFile, { recursive: true });
  fs.symlinkSync(secretMd, path.join(outWithPoisonedFile, OUTPUT_FILE_NAMES.xiaohongshu));

  // Regression P0-1: dangling symlinks (pointing to non-existent targets outside outDir)
  const danglingInFile = path.join(fakePostsRoot, 'dangling-in.md');
  fs.symlinkSync(path.join(outsideDir, 'does-not-exist-in.md'), danglingInFile);

  const danglingOutDir = path.join(tmpBase, 'dangling-out-dir');
  fs.symlinkSync(path.join(outsideDir, 'nonexistent-dir'), danglingOutDir);

  const danglingParentDir = path.join(tmpBase, 'dangling-parent');
  fs.symlinkSync(path.join(REPO_ROOT, 'tools', 'nonexistent-sub'), danglingParentDir);

  const outWithDanglingFile = path.join(tmpBase, 'out-dangling-file');
  fs.mkdirSync(outWithDanglingFile, { recursive: true });
  const outsidePwnedFile = path.join(outsideDir, 'outside-pwned.md');
  fs.symlinkSync(outsidePwnedFile, path.join(outWithDanglingFile, OUTPUT_FILE_NAMES.xiaohongshu));

  try {
    assert.throws(
      () => resolveSafeInputPath(symlinkFile, { repoRoot: tmpBase, postsRoot: fakePostsRoot }),
      /Refusing symlink input file/
    );
    assert.throws(
      () => resolveSafeInputPath(danglingInFile, { repoRoot: tmpBase, postsRoot: fakePostsRoot }),
      /Refusing symlink input file/
    );
    assert.throws(
      () => resolveSafeInputPath(path.join(symlinkDir, 'secret.md'), { repoRoot: tmpBase, postsRoot: fakePostsRoot }),
      /escapes allowed posts root/
    );

    // 3) Protected --out directories & symlink targets (existing + dangling)
    assert.throws(() => resolveSafeOutDir('.', { repoRoot: REPO_ROOT }), /repository root/);
    assert.throws(() => resolveSafeOutDir('source/_posts/tmp', { repoRoot: REPO_ROOT }), /protected repository directory/);
    assert.throws(() => resolveSafeOutDir('tools/out', { repoRoot: REPO_ROOT }), /protected repository directory/);
    assert.throws(() => resolveSafeOutDir('.evolve/out', { repoRoot: REPO_ROOT }), /protected repository directory/);
    assert.throws(() => resolveSafeOutDir('.git/out', { repoRoot: REPO_ROOT }), /protected repository directory/);
    assert.throws(() => resolveSafeOutDir('/etc/social-out', { repoRoot: REPO_ROOT }), /protected system directory/);
    assert.throws(() => resolveSafeOutDir(outSymlinkDir, { repoRoot: REPO_ROOT }), /Refusing symlink output directory/);
    assert.throws(() => resolveSafeOutDir(danglingOutDir, { repoRoot: REPO_ROOT }), /Refusing symlink output directory/);
    assert.throws(
      () => resolveSafeOutDir(path.join(danglingParentDir, 'nested'), { repoRoot: REPO_ROOT }),
      /Refusing dangling symlink in output path/
    );

    const samplePost = path.join(POSTS_ROOT, 'ai-tools/claude-code-hooks-guard-workflow.md');
    const bundle = generateSocialSnippets(fs.readFileSync(samplePost, 'utf8'), {
      relPath: 'ai-tools/claude-code-hooks-guard-workflow.md',
    });
    assert.throws(
      () => writeSocialBundle(outWithPoisonedFile, bundle, { repoRoot: REPO_ROOT }),
      /Refusing to overwrite symlink/
    );
    assert.throws(
      () => writeSocialBundle(outWithDanglingFile, bundle, { repoRoot: REPO_ROOT }),
      /Refusing to overwrite symlink/
    );
    assert.equal(fs.existsSync(outsidePwnedFile), false, 'Dangling symlink target must not be created');

    // 4) Strict CLI flag validation
    assert.throws(() => parseCliArgs(['--unknown-flag', 'post.md']), /Unknown option/);
    assert.throws(() => parseCliArgs(['--out']), /Missing value for --out/);
    assert.throws(() => parseCliArgs(['a.md', 'b.md']), /single input post path/);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});
