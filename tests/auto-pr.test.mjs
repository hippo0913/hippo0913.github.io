import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrFeishuCard,
  buildPrMetadata,
  createOrUpdatePullRequest,
} from '../tools/lib/auto-pr.mjs';

test('buildPrMetadata sets autoMerge true for translate and false for optimize', () => {
  const tr = buildPrMetadata({ kind: 'translate', branch: 'auto/translate-2026-12-16-20' });
  assert.equal(tr.label, 'auto-translate');
  assert.equal(tr.autoMerge, true);
  assert.match(tr.body, /自动 squash 合并/);

  const opt = buildPrMetadata({ kind: 'optimize', branch: 'auto/optimize-2026-W51', commitsSummary: 'abc1234 refine post' });
  assert.equal(opt.label, 'auto-optimize');
  assert.equal(opt.autoMerge, false);
  assert.match(opt.body, /不会自动合并/);
  assert.match(opt.body, /abc1234 refine post/);
});

test('createOrUpdatePullRequest creates PR and labels it when none exists, or updates existing PR', async () => {
  const calls = [];
  const mockFetch = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
    if (url.includes('/pulls?state=open')) {
      return { ok: true, status: 200, text: async () => '[]' };
    }
    if (url.endsWith('/pulls') && opts.method === 'POST') {
      return { ok: true, status: 201, text: async () => JSON.stringify({ number: 42, html_url: 'https://github.com/hippo0913/hippo0913.github.io/pull/42' }) };
    }
    if (url.endsWith('/labels')) {
      return { ok: true, status: 201, text: async () => '{}' };
    }
    return { ok: true, status: 200, text: async () => '{}' };
  };

  const res = await createOrUpdatePullRequest(
    { branch: 'auto/translate-2026-12-16', kind: 'translate', token: 'ghp_test' },
    mockFetch,
  );
  assert.equal(res.created, true);
  assert.equal(res.number, 42);
  assert.equal(res.label, 'auto-translate');
  assert.ok(calls.some((c) => c.url.endsWith('/issues/42/labels')));

  const card = buildPrFeishuCard(res, { branch: 'auto/translate-2026-12-16' });
  assert.equal(card.header.template, 'green');
  assert.match(card.elements[0].content, /pull\/42/);
});
