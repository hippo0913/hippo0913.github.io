#!/usr/bin/env node
/**
 * External dead-man's-switch running on GitHub Actions (independent of hippo-stock).
 *
 * Detects silent cloud-node outages by inspecting recent runs of the 5 managed
 * sync workflows (`CLOUD_WORKFLOW_SCHEDULES`):
 *   - While `hippo-stock` is healthy, `cloud-scheduler.timer` dispatches these
 *     workflows via `workflow_dispatch` at their primary CST slots.
 *   - If `hippo-stock` goes offline or its systemd session stalls, GitHub's
 *     +30m backup `schedule` crons silently take over, causing `workflow_dispatch`
 *     counts to drop to 0 while `schedule` fallback runs accumulate.
 *
 * When that happens, this script sends a red Feishu alert card via Webhook.
 *
 * Usage:
 *   node tools/check-cloud-node-external.mjs [--dry-run] [--window-hours 14]
 */

import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_WORKFLOW_SCHEDULES } from './lib/schedules.mjs';
import { loadSecret } from './lib/secrets.mjs';

const REPO = process.env.GITHUB_REPOSITORY || 'hippo0913/hippo0913.github.io';
const DEFAULT_WINDOW_HOURS = 14;
const MIN_FALLBACK_RUNS_TO_ALERT = 2;

export function evaluateCloudDispatcherLiveness(runs, { nowMs = Date.now(), windowHours = DEFAULT_WINDOW_HOURS } = {}) {
  const cutoffMs = nowMs - windowHours * 3600 * 1000;
  let dispatchCount = 0;
  let scheduleCount = 0;
  let latestDispatchAt = null;
  let latestScheduleAt = null;

  for (const run of runs || []) {
    const ts = Date.parse(run?.created_at || '');
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    if (run.event === 'workflow_dispatch') {
      dispatchCount += 1;
      if (!latestDispatchAt || ts > Date.parse(latestDispatchAt)) {
        latestDispatchAt = run.created_at;
      }
    } else if (run.event === 'schedule') {
      scheduleCount += 1;
      if (!latestScheduleAt || ts > Date.parse(latestScheduleAt)) {
        latestScheduleAt = run.created_at;
      }
    }
  }

  const healthy = dispatchCount > 0 || scheduleCount < MIN_FALLBACK_RUNS_TO_ALERT;
  return {
    healthy,
    windowHours,
    dispatchCount,
    scheduleCount,
    latestDispatchAt,
    latestScheduleAt,
    reason: healthy
      ? 'OK'
      : `过去 ${windowHours} 小时内 0 次来自 hippo-stock 的 workflow_dispatch，但已有 ${scheduleCount} 次完全依赖 GitHub Actions 备用 Cron 兜底，疑似云端调度节点失联。`,
  };
}

function nowCst() {
  return (
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date()) + ' CST'
  );
}

function signFeishu(timestamp, secret) {
  return crypto.createHmac('sha256', `${timestamp}\n${secret}`).digest('base64');
}

async function fetchRecentManagedRuns(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hippo-blog-external-watchdog/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const allRuns = [];
  for (const wf of CLOUD_WORKFLOW_SCHEDULES) {
    const url = `https://api.github.com/repos/${REPO}/actions/workflows/${wf.file}/runs?per_page=10`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) {
      throw new Error(`GitHub API ${res.status} for ${wf.file}`);
    }
    const data = await res.json();
    for (const run of data.workflow_runs || []) {
      allRuns.push({
        workflow: wf.file,
        id: run.id,
        event: run.event,
        status: run.status,
        conclusion: run.conclusion,
        created_at: run.created_at,
      });
    }
  }
  return allRuns;
}

async function sendFeishuAlert(result, dryRun) {
  const webhookUrl = loadSecret('FEISHU_WEBHOOK_URL', '');
  const webhookSecret = loadSecret('FEISHU_WEBHOOK_SECRET', '');
  const card = {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template: 'red',
      title: { tag: 'plain_text', content: '🚨 外部死人开关告警 · hippo-stock 云端调度失联' },
    },
    elements: [
      {
        tag: 'markdown',
        content: [
          `**巡检时间**：${nowCst()}`,
          `**巡检来源**：GitHub Actions 独立外部守卫（不依赖 \`hippo-stock\`）`,
          `**诊断结论**：${result.reason}`,
          `**统计窗口**：最近 ${result.windowHours} 小时（\`workflow_dispatch=${result.dispatchCount}\`，\`schedule=${result.scheduleCount}\`）`,
          '',
          '**建议排查命令**：',
          '```bash',
          'ssh hippo-stock "systemctl --user status hippo-blog-scheduler.timer hippo-blog-feishu-bot.service"',
          '```',
        ].join('\n'),
      },
      { tag: 'hr' },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: '仅在云端节点长期未主动调度时告警，防止本机 Watchdog 随节点一起失声。',
          },
        ],
      },
    ],
  };

  if (dryRun) {
    console.log(JSON.stringify({ alert: true, result, card }, null, 2));
    return;
  }
  if (!webhookUrl) {
    throw new Error('FEISHU_WEBHOOK_URL is not configured; cannot deliver external watchdog alert.');
  }

  const payload = { msg_type: 'interactive', card };
  if (webhookSecret) {
    const ts = String(Math.floor(Date.now() / 1000));
    payload.timestamp = ts;
    payload.sign = signFeishu(ts, webhookSecret);
  }
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Feishu webhook HTTP ${res.status}: ${text}`);
  console.log('[external-watchdog] Sent Feishu red alert card.');
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const winIdx = args.indexOf('--window-hours');
  const windowHours = winIdx !== -1 ? Number(args[winIdx + 1]) || DEFAULT_WINDOW_HOURS : DEFAULT_WINDOW_HOURS;

  const token = loadSecret('GITHUB_TOKEN', '') || loadSecret('GH_BLOG_DISPATCH_TOKEN', '');
  const runs = await fetchRecentManagedRuns(token);
  const result = evaluateCloudDispatcherLiveness(runs, { windowHours });

  console.log(
    `[external-watchdog] healthy=${result.healthy} window=${result.windowHours}h dispatch=${result.dispatchCount} schedule=${result.scheduleCount}`
  );
  if (!result.healthy) {
    await sendFeishuAlert(result, dryRun);
    if (!dryRun) process.exit(1);
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((err) => {
    console.error(`[external-watchdog] Fatal: ${err?.message || err}`);
    process.exit(1);
  });
}
