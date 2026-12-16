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
    'tools/foo.mjs': ['const tok = "github_pat_1234567890abcdefghijklmnopqrstuvwx";'],
    'tests/fake.test.mjs': ['const fake = "sk-1234567890abcdefghijklmnop";'],
  });
  assert.equal(leaks.length, 1);
  assert.ok(leaks[0].includes('tools/foo.mjs'));
});
