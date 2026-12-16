import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CLOUD_OPS_UNITS = [
  ['hippo-blog-feishu-bot.service', '飞书机器人（24×7）'],
  ['hippo-blog-scheduler.timer', '5 路准点调度器'],
  ['hippo-blog-translate.timer', '8 语种增量翻译'],
  ['hippo-blog-optimize.timer', '每周双轨运营'],
  ['hippo-blog-comments.timer', '海外评论巡检'],
  ['hippo-blog-watchdog.timer', '云端健康守卫'],
];

export const WORKSTATION_OPS_UNITS = [
  ['hippo-blog-stats.timer', '每日数据采集'],
  ['hippo-blog-republish.timer', '知乎掘金分发'],
  ['hippo-blog-velog.timer', '韩语 Velog 分发'],
  ['hippo-blog-ithome.timer', '繁中 iT邦幫忙分发'],
  ['hippo-blog-comments.timer', '本机评论巡检'],
];

export const STATS_STALE_HOURS = 30;

/**
 * Parse timestamps like "2026-12-16 18:53 CST" or ISO-8601 strings to epoch ms.
 */
export function parseUpdatedAtMs(updatedAt) {
  if (!updatedAt || typeof updatedAt !== 'string') return null;
  const trimmed = updatedAt.trim();
  const cstMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?\s*CST$/i);
  if (cstMatch) {
    const sec = cstMatch[3] || '00';
    const ms = Date.parse(`${cstMatch[1]}T${cstMatch[2]}:${sec}+08:00`);
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function evaluateStatsFreshness(statsData, nowMs = Date.now(), staleHours = STATS_STALE_HOURS) {
  if (!statsData || !statsData.updatedAt) {
    return { ok: false, stale: true, ageHours: null, label: '未读到 stats-data 快照 ⚠️' };
  }
  const ts = parseUpdatedAtMs(statsData.updatedAt);
  if (ts === null) {
    return {
      ok: true,
      stale: false,
      ageHours: null,
      label: `${statsData.updatedAt}（无法计算时差）`,
    };
  }
  const ageHours = Math.max(0, (nowMs - ts) / 3600_000);
  const stale = ageHours > staleHours;
  const rounded = ageHours < 10 ? ageHours.toFixed(1) : Math.round(ageHours).toString();
  return {
    ok: !stale,
    stale,
    ageHours,
    label: `${statsData.updatedAt}（${rounded}h 前${stale ? ' ⚠️ 超 30h 未刷新' : ' ✅'}）`,
  };
}

export function pickNewestStatsPayload(candidates = []) {
  let best = null;
  let bestTs = -1;
  for (const item of candidates) {
    if (!item || typeof item !== 'object' || !item.overview) continue;
    const ts = parseUpdatedAtMs(item.updatedAt) ?? 0;
    if (!best || ts > bestTs) {
      best = item;
      bestTs = ts;
    }
  }
  return best;
}

export function findOpsDbPath(repoDir, homeDir = os.homedir()) {
  const candidates = [
    path.join(repoDir, 'republish/automation/blog-ops.db'),
    path.join(homeDir, 'hippo/blog/blog-ops-private/workstation/blog-ops.db'),
    path.join(homeDir, 'blog-ops-private/workstation/blog-ops.db'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Render a concise, mobile-friendly Feishu /ops health report from pre-collected checks.
 */
export function formatOpsHealthReport({
  hostname = os.hostname(),
  isCloud = false,
  gitHead = '',
  unitStatuses = [],
  failedUnits = [],
  statsData = null,
  workflowRows = null,
  workflowError = '',
  dbStats = null,
  nowMs = Date.now(),
} = {}) {
  const issues = [];

  const inactiveUnits = unitStatuses.filter((u) => u.state !== 'active');
  if (inactiveUnits.length > 0) {
    issues.push(`${inactiveUnits.length} 个服务未运行`);
  }
  if (failedUnits.length > 0) {
    issues.push(`${failedUnits.length} 个 failed 单元`);
  }

  const freshness = evaluateStatsFreshness(statsData, nowMs);
  if (!freshness.ok) {
    issues.push('stats-data 过旧或缺失');
  }

  const failedWfs = Array.isArray(workflowRows)
    ? workflowRows.filter((r) => Array.isArray(r.todayFailures) && r.todayFailures.length > 0)
    : [];
  if (failedWfs.length > 0) {
    issues.push(`${failedWfs.length} 路云端工作流失败`);
  }

  const hostLabel = isCloud ? `云端 ${hostname}` : `本机 ${hostname}`;
  const headPart = gitHead ? ` · ${gitHead}` : '';
  const banner =
    issues.length === 0
      ? `🟢 运维健康巡检正常（${hostLabel}${headPart}）`
      : `🔴 运维巡检发现 ${issues.length} 项异常：${issues.join(' / ')}（${hostLabel}${headPart}）`;

  const lines = [banner, ''];

  // 1. Services
  lines.push('⚙️ 后台服务与定时器：');
  for (const u of unitStatuses) {
    const icon = u.state === 'active' ? '✅' : '❌';
    lines.push(`• ${icon} ${u.label}：${u.state}`);
  }
  if (failedUnits.length > 0) {
    lines.push(`• 🚨 Failed 单元：${failedUnits.join(', ')}`);
  }

  // 2. stats-data freshness
  lines.push('', '📡 stats-data 数据新鲜度：');
  const totalViews = statsData?.overview?.totalViews;
  const viewsNote = typeof totalViews === 'number' ? ` · 全网阅读 ${totalViews}` : '';
  lines.push(`• ${freshness.label}${viewsNote}`);

  // 3. GitHub Actions workflows
  if (Array.isArray(workflowRows)) {
    lines.push('', '☁️ 今日云端 5 路工作流：');
    for (const { wf, dueSlots, todayActive, todayFailures } of workflowRows) {
      const failCount = todayFailures?.length || 0;
      const icon = failCount > 0 ? '⚠️' : todayActive.length >= dueSlots.length ? '✅' : '⏳';
      const failNote = failCount ? `（失败 ${failCount}）` : '';
      lines.push(`• ${icon} ${wf.label}：${todayActive.length}/${dueSlots.length} 到点${failNote}`);
    }
  } else if (workflowError) {
    lines.push('', `☁️ 云端工作流暂不可读：${workflowError}`);
  }

  // 4. SQLite ops DB summary
  lines.push('', '🗄️ 统一运维账本（blog-ops.db）：');
  if (dbStats && dbStats.publish_queue) {
    const parts = Object.entries(dbStats.publish_queue)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([plat, counts]) => `${plat} ${counts.pending ?? 0}待发/${counts.done ?? 0}已发`);
    lines.push(`• 外发队列：${parts.join(' · ')}`);
    lines.push(
      `• 台账记录：任务 ${dbStats.task_runs ?? 0} 条 · 评论 ${dbStats.comment_events ?? 0} 条 · 实验 ${dbStats.experiments ?? 0} 项`
    );
  } else {
    lines.push('• 本节点未挂载本地账本（本机每晚自动热备至 blog-ops-private）');
  }

  lines.push('', '看板：https://hippo0913.com/stats/');
  return lines.join('\n');
}
