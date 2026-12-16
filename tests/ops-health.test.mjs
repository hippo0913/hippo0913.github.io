import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseUpdatedAtMs,
  evaluateStatsFreshness,
  pickNewestStatsPayload,
  formatOpsHealthReport,
} from '../tools/lib/ops-health.mjs';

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
