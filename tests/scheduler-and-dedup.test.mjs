import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  findCoveringRun,
  isIgnoredTitle as isDedupIgnoredTitle,
  matchesLang,
  parseArgs,
} from '../tools/check-schedule-dedup.mjs';
import { evaluateCloudDispatcherLiveness } from '../tools/check-cloud-node-external.mjs';
import {
  WORKFLOWS,
  detectDevtoRunLang,
  getCstParts,
  isIgnoredTitle as isSchedulerIgnoredTitle,
  pickMissingDevtoSlot,
} from '../tools/cloud-scheduler.mjs';
import { CLOUD_WORKFLOW_SCHEDULES, getHealthWorkflowConfigs, resolveRepoLockPath } from '../tools/lib/schedules.mjs';
import { loadSecret, parseEnvText } from '../tools/lib/secrets.mjs';
import {
  buildFailureSignature,
  buildUnitRecoveryCard,
  buildWatchdogRecoveryCard,
  clearActiveAlert,
  evaluateNodeHealth,
  extractFailureSummary,
  formatDuration,
  hasRecentSelfReportedFeishuAlert,
  markActiveAlert,
  readTaskLogTail,
  shouldSuppressAlert,
} from '../tools/notify-feishu-node-alert.mjs';

test('check-schedule-dedup: parseArgs parses workflow, hours, and lowercase lang', () => {
  const opts = parseArgs(['--workflow', 'sync-devto.yml', '--hours', '4', '--lang', 'FR']);
  assert.deepEqual(opts, { workflow: 'sync-devto.yml', hours: 4, lang: 'fr' });
});

test('check-schedule-dedup: ignores dry-run and skip-notify titles', () => {
  assert.equal(isDedupIgnoredTitle('Sync Stats Dashboard [skip-notify]'), true);
  assert.equal(isDedupIgnoredTitle('Sync Qiita (JA) [dry-run]'), true);
  assert.equal(isDedupIgnoredTitle('Sync Stats Dashboard (live)'), false);
});

test('check-schedule-dedup: matchesLang filters Dev.to language runs accurately', () => {
  assert.equal(matchesLang('Sync Dev.to (en)', 'en'), true);
  assert.equal(matchesLang('Sync Dev.to lang=fr', 'fr'), true);
  assert.equal(matchesLang('Sync Dev.to (es)', 'en'), false);
  assert.equal(matchesLang('Any title', ''), true);
});

test('check-schedule-dedup: findCoveringRun ignores self, failures, dry-runs, and expired runs', () => {
  const nowMs = Date.parse('2026-12-16T15:43:00Z');
  const runs = [
    // Current run itself must never self-dedup
    { id: 100, status: 'in_progress', display_title: 'Sync Stats', created_at: '2026-12-16T15:42:00Z' },
    // Daytime skip-notify test must NOT suppress evening digest
    { id: 99, status: 'completed', conclusion: 'success', display_title: 'Sync Stats [skip-notify]', created_at: '2026-12-16T12:00:00Z' },
    // Failed run must NOT suppress backup
    { id: 98, status: 'completed', conclusion: 'failure', display_title: 'Sync Stats', created_at: '2026-12-16T15:13:00Z' },
    // Expired run outside 8h window
    { id: 97, status: 'completed', conclusion: 'success', display_title: 'Sync Stats', created_at: '2026-12-16T05:00:00Z' },
  ];
  assert.equal(findCoveringRun(runs, { curRunId: 100, hours: 8, nowMs }), null);

  // Adding a real successful run inside the window must trigger dedup
  runs.push({
    id: 101,
    status: 'completed',
    conclusion: 'success',
    display_title: 'Sync Stats Dashboard',
    created_at: '2026-12-16T15:13:00Z',
  });
  const hit = findCoveringRun(runs, { curRunId: 100, hours: 8, nowMs });
  assert.equal(hit?.id, 101);
});

test('cloud-scheduler: WORKFLOWS enforces expected daily slots and evening stats gate', () => {
  const byFile = Object.fromEntries(WORKFLOWS.map((w) => [w.file, w]));
  assert.equal(byFile['sync-qiita.yml'].slots.length, 2);
  assert.equal(byFile['sync-zenn.yml'].slots.length, 1);
  assert.equal(byFile['sync-cnblogs.yml'].slots.length, 2);
  assert.deepEqual(byFile['sync-devto.yml'].slots.map((s) => s.lang), ['en', 'fr', 'en', 'es']);
  assert.equal(byFile['sync-stats.yml'].minStartCst, 22.5);
});

test('cloud-scheduler: pickMissingDevtoSlot tracks per-language slots without double-firing', () => {
  const devto = WORKFLOWS.find((w) => w.file === 'sync-devto.yml');
  const due3 = devto.slots.slice(0, 3); // en, fr, en

  assert.equal(isSchedulerIgnoredTitle({ display_title: 'Sync Dev.to [dry-run]' }), true);
  assert.equal(detectDevtoRunLang({ display_title: 'Sync Dev.to (fr)' }), 'fr');

  // Only first EN ran -> next missing slot is FR
  const next1 = pickMissingDevtoSlot(due3, [{ display_title: 'Sync Dev.to (en)' }]);
  assert.equal(next1?.lang, 'fr');

  // EN + FR ran -> next missing slot is second EN
  const next2 = pickMissingDevtoSlot(due3, [
    { display_title: 'Sync Dev.to (en)' },
    { display_title: 'Sync Dev.to (fr)' },
  ]);
  assert.equal(next2?.lang, 'en');

  // All 3 due slots covered -> null
  const next3 = pickMissingDevtoSlot(due3, [
    { display_title: 'Sync Dev.to (en)' },
    { display_title: 'Sync Dev.to (fr)' },
    { display_title: 'Sync Dev.to lang=en' },
  ]);
  assert.equal(next3, null);
});

test('cloud-scheduler: getCstParts formats Asia/Shanghai date and hourFloat accurately', () => {
  const parts = getCstParts(new Date('2026-12-15T15:13:00Z')); // 23:13 CST
  assert.equal(parts.dateStr, '2026-12-15');
  assert.ok(Math.abs(parts.hourFloat - (23 + 13 / 60)) < 1e-6);
});

test('notify-feishu-node-alert: evaluates node health and enforces alert cooldown', () => {
  assert.deepEqual(
    evaluateNodeHealth({
      unitStates: { 'hippo-blog-feishu-bot.service': 'active' },
      proxyReachable: true,
      diskUsedPct: 42,
    }),
    []
  );

  const issues = evaluateNodeHealth({
    unitStates: { 'hippo-blog-feishu-bot.service': 'failed' },
    proxyReachable: false,
    diskUsedPct: 91,
  });
  assert.equal(issues.length, 3);

  const now = 1_700_000_000_000;
  assert.equal(shouldSuppressAlert({ 'unit:a': now - 60_000 }, 'unit:a', 15 * 60_000, now), true);
  assert.equal(shouldSuppressAlert({ 'unit:a': now - 20 * 60_000 }, 'unit:a', 15 * 60_000, now), false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-alert-log-'));
  try {
    fs.writeFileSync(
      path.join(tmpDir, 'translate-2026-12-19-16.log'),
      '[2026-12-19T16:01:02+08:00] ERROR: You must verify your email address.\n',
      'utf8'
    );
    const tail = readTaskLogTail('hippo-blog-translate.service', tmpDir, 10, 60 * 60 * 1000, Date.now());
    assert.equal(tail?.file, 'translate-2026-12-19-16.log');
    assert.ok(tail?.tail.includes('ERROR: You must verify your email address.'));
    assert.equal(readTaskLogTail('other-unit.service', tmpDir), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const sig1 = buildFailureSignature(
    'hippo-blog-translate.service',
    '[2026-12-19T15:02:02+08:00] ERROR: You must verify your email address. 66a4559d'
  );
  const sig2 = buildFailureSignature(
    'hippo-blog-translate.service',
    '[2026-12-19T16:01:02+08:00] ERROR: You must verify your email address. e1fd0e0a'
  );
  const sig3 = buildFailureSignature(
    'hippo-blog-translate.service',
    '[2026-12-19T16:01:02+08:00] fatal: unable to access https://github.com/'
  );
  assert.equal(sig1, sig2);
  assert.notEqual(sig1, sig3);

  const selfReportedTail = [
    '[2026-12-20T23:21:50+08:00] [optimize] Sending FAILURE alert instead of stale weekly report: PR推送失败(exit=1)',
    '{',
    '  "mode": "failure",',
    '  "results": {',
    '    "feishu": {',
    '      "ok": true,',
    '      "messageId": "om_123"',
    '    }',
    '  }',
    '}',
  ].join('\n');
  assert.equal(hasRecentSelfReportedFeishuAlert(selfReportedTail), true);
  assert.equal(
    hasRecentSelfReportedFeishuAlert('{"mode": "failure", "results": {"feishu": {"ok": false}}}'),
    false
  );
  assert.equal(hasRecentSelfReportedFeishuAlert('plain error without alert'), false);
});

test('notify-feishu-node-alert: tracks active alerts, builds green recovery cards, and clears stale cooldowns', () => {
  assert.equal(formatDuration(20_000), '不足 1 分钟');
  assert.equal(formatDuration(42 * 60_000), '约 42 分钟');
  assert.equal(formatDuration((7 * 60 + 5) * 60_000), '约 7 小时 5 分钟');
  assert.equal(formatDuration((26 * 60 + 10) * 60_000), '约 1 天 2 小时');

  const summary = extractFailureSummary(
    'From github.com:hippo0913/hippo0913.github.io\nERROR: You must verify your email address.\nSee https://github.com/settings/emails.\n'
  );
  assert.equal(summary, 'ERROR: You must verify your email address.');

  const t1 = Date.parse('2026-12-22T03:02:00+08:00');
  const t2 = Date.parse('2026-12-22T06:02:00+08:00');
  const tRecover = Date.parse('2026-12-22T10:02:00+08:00');
  const state = {
    'unit:cloud:hippo-blog-translate.service': t1,
    'sig:cloud:hippo-blog-translate.service:bf92e10ccd94': t1,
    'unit:cloud:other.service': t1,
  };
  markActiveAlert(state, 'unit:cloud:hippo-blog-translate.service', { role: 'cloud', unit: 'hippo-blog-translate.service', summary }, t1);
  markActiveAlert(state, 'unit:cloud:hippo-blog-translate.service', { role: 'cloud', unit: 'hippo-blog-translate.service', summary }, t2);
  assert.equal(state.activeAlerts['unit:cloud:hippo-blog-translate.service'].firstAlertAt, t1);
  assert.equal(state.activeAlerts['unit:cloud:hippo-blog-translate.service'].lastAlertAt, t2);
  assert.equal(state.activeAlerts['unit:cloud:hippo-blog-translate.service'].alertCount, 2);

  const unitCard = buildUnitRecoveryCard({
    unit: 'hippo-blog-translate.service',
    role: 'cloud',
    host: 'hippo-stock-tick',
    activeAlert: state.activeAlerts['unit:cloud:hippo-blog-translate.service'],
    nowMs: tRecover,
  });
  assert.equal(unitCard.header.template, 'green');
  assert.equal(unitCard.header.title.content, '✅ 云端博客服务已恢复 · hippo-blog-translate.service');
  assert.ok(unitCard.elements[0].content.includes('约 7 小时'));
  assert.ok(unitCard.elements[0].content.includes('ERROR: You must verify your email address.'));

  const wsCard = buildUnitRecoveryCard({
    unit: 'hippo-blog-stats.service',
    role: 'workstation',
    host: 'hippo-OMEN-ubuntu',
    activeAlert: { firstAlertAt: t1, summary },
    nowMs: tRecover,
  });
  assert.equal(wsCard.header.template, 'green');
  assert.equal(wsCard.header.title.content, '✅ 本机博客服务已恢复 · hippo-blog-stats.service');

  const cleared = clearActiveAlert(state, 'unit:cloud:hippo-blog-translate.service', [
    'unit:cloud:hippo-blog-translate.service',
    'sig:cloud:hippo-blog-translate.service:',
  ]);
  assert.equal(cleared?.firstAlertAt, t1);
  assert.equal(state.activeAlerts['unit:cloud:hippo-blog-translate.service'], undefined);
  assert.equal(state['unit:cloud:hippo-blog-translate.service'], undefined);
  assert.equal(state['sig:cloud:hippo-blog-translate.service:bf92e10ccd94'], undefined);
  assert.equal(state['unit:cloud:other.service'], t1);

  const wdCard = buildWatchdogRecoveryCard({
    host: 'hippo-stock-tick',
    diskUsedPct: 45,
    activeAlert: { firstAlertAt: t1, issues: ['代理异常：`127.0.0.1:7890` 不可连接'] },
    nowMs: tRecover,
  });
  assert.equal(wdCard.header.template, 'green');
  assert.equal(wdCard.header.title.content, '✅ 云端节点健康巡检已恢复 · hippo-stock-tick');
  assert.ok(wdCard.elements[0].content.includes('代理异常'));
});

test('schedules SSOT: covers all sync-*.yml workflows and resolves unified repo lock path', () => {
  const wfDir = path.resolve('.github/workflows');
  const syncFiles = fs
    .readdirSync(wfDir)
    .filter((f) => /^sync-.*\.yml$/.test(f))
    .sort();
  const declaredFiles = CLOUD_WORKFLOW_SCHEDULES.map((w) => w.file).sort();
  assert.deepEqual(declaredFiles, syncFiles);

  const health = getHealthWorkflowConfigs();
  assert.equal(health.length, CLOUD_WORKFLOW_SCHEDULES.length);
  for (const item of health) {
    assert.ok(item.deadlinesCst.length >= 1);
  }

  assert.equal(resolveRepoLockPath({ HIPPO_BLOG_REPO_LOCK: '/tmp/custom.lock' }), '/tmp/custom.lock');
  assert.ok(resolveRepoLockPath({}).includes('hippo-blog-repo-'));
});

test('secrets loader: parses export/quotes cleanly and honors explicit scoped env files', () => {
  const parsed = parseEnvText(`
    # comment
    export FOO="bar_123"
    BAR='baz_456'
    PLAIN=hello
  `);
  assert.deepEqual(parsed, { FOO: 'bar_123', BAR: 'baz_456', PLAIN: 'hello' });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-secrets-test-'));
  const scopedFile = path.join(tmpDir, 'scoped.env');
  fs.writeFileSync(scopedFile, 'ONLY_SCOPED="secret_val"\n', 'utf8');
  try {
    assert.equal(loadSecret('ONLY_SCOPED', '', scopedFile), 'secret_val');
    assert.equal(loadSecret('UNRELATED_KEY', 'fallback', scopedFile), 'fallback');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('external cloud watchdog: detects silent cloud-node outage when only schedule fallbacks run', () => {
  const nowMs = Date.parse('2026-12-16T12:30:00Z');
  // Healthy: at least one recent workflow_dispatch from hippo-stock
  const ok = evaluateCloudDispatcherLiveness(
    [
      { event: 'workflow_dispatch', created_at: '2026-12-16T02:17:00Z' },
      { event: 'schedule', created_at: '2026-12-16T02:47:00Z' },
    ],
    { nowMs, windowHours: 14 }
  );
  assert.equal(ok.healthy, true);

  // Unhealthy: 0 workflow_dispatch + >=2 schedule fallback runs in window
  const dead = evaluateCloudDispatcherLiveness(
    [
      { event: 'schedule', created_at: '2026-12-16T02:47:00Z' },
      { event: 'schedule', created_at: '2026-12-16T07:49:00Z' },
      { event: 'workflow_dispatch', created_at: '2026-12-15T15:13:00Z' }, // outside 14h window
    ],
    { nowMs, windowHours: 14 }
  );
  assert.equal(dead.healthy, false);
  assert.equal(dead.dispatchCount, 0);
  assert.equal(dead.scheduleCount, 2);
});
