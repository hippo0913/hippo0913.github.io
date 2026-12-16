import test from 'node:test';
import assert from 'node:assert/strict';

import {
  checkAddedLinesForSecrets,
  checkCooldownLocks,
  checkForbiddenPaths,
} from '../tools/pre-commit-check.mjs';

test('pre-commit: blocks forbidden private paths and allows normal repo paths', () => {
  const bad = checkForbiddenPaths(['republish/publish-queue.json', '.env.secrets', 'tmp/foo.txt', 'tools/blog-health.mjs']);
  assert.equal(bad.length, 3);
  assert.deepEqual(checkForbiddenPaths(['tools/blog-health.mjs', 'source/_posts/demo.md']), []);
});

test('pre-commit: blocks editing posts under active SEO cooldown unless explicitly overridden', () => {
  const expDoc = {
    experiments: [
      {
        id: 'exp-1',
        status: 'observing',
        filePath: 'source/_posts/antigravity/02-agy-cli-daily-workflow.md',
        cooldownUntil: '2026-12-30',
      },
      {
        id: 'exp-2',
        status: 'won',
        filePath: 'source/_posts/antigravity/01-old.md',
        cooldownUntil: '2026-12-30',
      },
    ],
  };

  const blocked = checkCooldownLocks(['source/_posts/antigravity/02-agy-cli-daily-workflow.md'], expDoc, '2026-12-16', false);
  assert.equal(blocked.length, 1);
  assert.ok(blocked[0].includes('2026-12-30'));

  // Past cooldown date or non-observing status or explicit override should pass
  assert.deepEqual(checkCooldownLocks(['source/_posts/antigravity/02-agy-cli-daily-workflow.md'], expDoc, '2026-12-30', false), []);
  assert.deepEqual(checkCooldownLocks(['source/_posts/antigravity/01-old.md'], expDoc, '2026-12-16', false), []);
  assert.deepEqual(checkCooldownLocks(['source/_posts/antigravity/02-agy-cli-daily-workflow.md'], expDoc, '2026-12-16', true), []);
});

test('pre-commit: detects secret tokens in staged diff lines and ignores tests/', () => {
  const leaks = checkAddedLinesForSecrets({
    'tools/foo.mjs': [
      'const tok = "github_pat_1234567890abcdefghijklmnopqrstuvwx";',
      'const hook = "https://open.feishu.cn/open-apis/bot/v2/hook/12345678-1234-1234-1234-1234567890ab";',
      'const sa = "eyJ0eXBlIjoic2VydmljZV9hY2NvdW50IiwicHJvamVjdF9pZCI6ImRlbW8iLCJwcml2YXRlX2tleSI6ImFiYyJ9";',
      'QIITA_TOKEN="abcdef1234567890abcdef1234567890"',
    ],
    'docs/example.md': [
      'QIITA_TOKEN=YOUR_QIITA_TOKEN_PLACEHOLDER',
      'DEVTO_API_KEY: ${{ secrets.DEVTO_API_KEY }}',
      'FEISHU_WEBHOOK_SECRET=<feishu_webhook_secret_here>',
    ],
    'tests/fake.test.mjs': ['const fake = "sk-1234567890abcdefghijklmnop";'],
  });
  assert.equal(leaks.length, 4);
  assert.ok(leaks.every((msg) => msg.includes('tools/foo.mjs')));
});
