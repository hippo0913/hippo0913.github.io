#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency Feishu Webhook CI failure notifier for GitHub Actions workflows.
 *
 * Triggered ONLY via `if: failure()` in pages.yml / sync-*.yml so normal green runs
 * never spam Feishu.
 *
 * Environment variables:
 *   FEISHU_WEBHOOK_URL    - Required (gracefully skips if unset)
 *   FEISHU_WEBHOOK_SECRET - Optional HMAC-SHA256 signing secret
 *   GITHUB_WORKFLOW       - Workflow name
 *   GITHUB_JOB            - Job name
 *   GITHUB_REF_NAME       - Branch / ref
 *   GITHUB_SHA            - Commit SHA
 *   GITHUB_EVENT_NAME     - Trigger event (push / schedule / workflow_dispatch)
 *   GITHUB_SERVER_URL     - https://github.com
 *   GITHUB_REPOSITORY     - owner/repo
 *   GITHUB_RUN_ID         - Workflow run ID
 *   ALERT_CONTEXT         - Optional extra note (e.g. target platform or lang)
 *
 * Usage:
 *   node tools/notify-feishu-ci-alert.mjs [--dry-run]
 */

import crypto from 'node:crypto';

function signFeishu(timestamp, secret) {
  return crypto.createHmac('sha256', `${timestamp}\n${secret}`).digest('base64');
}

function nowCst() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date()) + ' CST';
}

function buildRunUrl() {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  if (GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID) {
    return `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
  }
  return 'https://github.com/hippo0913/hippo0913.github.io/actions';
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const webhookUrl = (process.env.FEISHU_WEBHOOK_URL || '').trim();
  const webhookSecret = (process.env.FEISHU_WEBHOOK_SECRET || '').trim();

  if (!dryRun && !webhookUrl) {
    console.log('[feishu-ci-alert] SKIP: FEISHU_WEBHOOK_URL is not configured.');
    return;
  }

  const workflow = process.env.GITHUB_WORKFLOW || 'GitHub Actions';
  const job = process.env.GITHUB_JOB || 'default';
  const event = process.env.GITHUB_EVENT_NAME || 'unknown';
  const ref = process.env.GITHUB_REF_NAME || 'master';
  const sha = (process.env.GITHUB_SHA || '').slice(0, 7);
  const extra = (process.env.ALERT_CONTEXT || '').trim();
  const runUrl = buildRunUrl();

  const lines = [
    `**告警时间**：${nowCst()}`,
    `**失败工作流**：\`${workflow}\`（Job: \`${job}\`）`,
    `**触发方式**：\`${event}\` ｜ 分支：\`${ref}\`${sha ? `（\`${sha}\`）` : ''}`,
  ];
  if (extra) {
    lines.push(`**附加说明**：${extra}`);
  }

  const card = {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template: 'red',
      title: {
        tag: 'plain_text',
        content: `🚨 小河马博客云端任务失败 · ${workflow}`,
      },
    },
    elements: [
      { tag: 'markdown', content: lines.join('\n') },
      { tag: 'hr' },
      {
        tag: 'action',
        actions: [
          {
            tag: 'button',
            text: { tag: 'plain_text', content: '查看失败日志' },
            type: 'danger',
            url: runUrl,
          },
          {
            tag: 'button',
            text: { tag: 'plain_text', content: '打开运营看板' },
            type: 'default',
            url: 'https://hippo0913.com/stats/',
          },
        ],
      },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: '仅在 GitHub Actions 失败时即时触发，成功构建不打扰。',
          },
        ],
      },
    ],
  };

  const payload = { msg_type: 'interactive', card };
  if (webhookSecret) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    payload.timestamp = timestamp;
    payload.sign = signFeishu(timestamp, webhookSecret);
  }

  if (dryRun) {
    console.log(JSON.stringify({ ...payload, sign: payload.sign ? '<redacted>' : undefined }, null, 2));
    return;
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Feishu webhook HTTP ${res.status}: ${text}`);
  }
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    // non-JSON 2xx fallback
  }
  const code = parsed?.code ?? parsed?.StatusCode;
  if (code !== undefined && code !== 0) {
    throw new Error(`Feishu webhook business error code=${code}: ${parsed?.msg || text}`);
  }
  console.log(`[feishu-ci-alert] Sent failure alert for workflow="${workflow}" job="${job}"`);
}

main().catch((err) => {
  console.error(`[feishu-ci-alert] Fatal: ${err.message}`);
  process.exit(1);
});
