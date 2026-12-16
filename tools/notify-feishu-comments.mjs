#!/usr/bin/env node
/**
 * Send a concise Feishu interactive receipt card for handled comments & bug feedback.
 *
 * Input JSON schema (via --file=<path> or stdin):
 * {
 *   "source": "cloud" | "local",
 *   "handled": [
 *     {
 *       "platform": "qiita",
 *       "articleTitle": "...",
 *       "author": "sandscale",
 *       "commentUrl": "https://...",
 *       "category": "discussion" | "verified_bug" | "not_a_bug" | "needs_review" | "escalate",
 *       "commentZh": "读者评论中文摘要",
 *       "replyText": "实际发出的回复原文（或空）",
 *       "replyZh": "回复中文意思",
 *       "bugAction": "已实测核实并自动修复回访" | "冷静期排队（2026-12-30 解封自动修）" | "需你拍板" | ""
 *     }
 *   ]
 * }
 *
 * Usage:
 *   node tools/notify-feishu-comments.mjs --file=/tmp/report.json [--dry-run]
 */

import fs from 'node:fs';

function escapeMd(s) {
  return String(s || '').replace(/([\[\]()*`])/g, '\\$1');
}

function truncate(s, max = 140) {
  const clean = String(s || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

const CATEGORY_LABEL = {
  discussion: '💬 讨论回复',
  verified_bug: '🐛 实测确认 Bug',
  not_a_bug: '✅ 核实非 Bug',
  needs_review: '⚠️ 需你拍板',
  escalate: '🚨 跳过转人工',
};

export function buildCommentsCard(payload) {
  const handled = Array.isArray(payload?.handled) ? payload.handled : [];
  const sourceLabel = payload?.source === 'local' ? '本机浏览器巡检' : '云端 24×7 巡检';
  const needsAttention = handled.some((h) => h.category === 'needs_review' || h.category === 'escalate');
  const hasBug = handled.some((h) => h.category === 'verified_bug');

  const template = needsAttention ? 'orange' : hasBug ? 'blue' : 'green';
  const title = needsAttention
    ? `⚠️ 博客评论回执 · ${handled.length} 条（有需拍板项）`
    : `💬 博客评论自动回执 · 处理 ${handled.length} 条`;

  const elements = [];
  handled.slice(0, 8).forEach((item, idx) => {
    if (idx > 0) elements.push({ tag: 'hr' });
    const badge = CATEGORY_LABEL[item.category] || '💬 评论处理';
    const titlePart = item.commentUrl
      ? `[${escapeMd(truncate(item.articleTitle || item.platform, 40))}](${item.commentUrl})`
      : escapeMd(truncate(item.articleTitle || item.platform, 40));

    const lines = [
      `**${idx + 1}. ${badge} · ${escapeMd(String(item.platform || '').toUpperCase())}** — ${titlePart}`,
      `• **读者（${escapeMd(item.author || '匿名')}）**：${escapeMd(truncate(item.commentZh || '', 150))}`,
    ];
    if (item.replyZh || item.replyText) {
      lines.push(`• **已发回复**：${escapeMd(truncate(item.replyZh || item.replyText, 150))}`);
    }
    if (item.bugAction) {
      lines.push(`• **闭环处理**：${escapeMd(truncate(item.bugAction, 120))}`);
    }
    elements.push({
      tag: 'markdown',
      content: lines.join('\n'),
    });
  });

  if (handled.length > 8) {
    elements.push({
      tag: 'note',
      elements: [{ tag: 'plain_text', content: `其余 ${handled.length - 8} 条详见日志` }],
    });
  }

  elements.push({
    tag: 'note',
    elements: [
      {
        tag: 'plain_text',
        content: `${sourceLabel} · 如有不满意的回复可点标题直达修改或删除`,
      },
    ],
  });

  return {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template,
      title: { tag: 'plain_text', content: title },
    },
    elements,
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const isDryRun = argv.includes('--dry-run');
  let filePath = '';
  for (const arg of argv) {
    if (arg.startsWith('--file=')) filePath = arg.slice('--file='.length);
  }

  const raw = filePath ? fs.readFileSync(filePath, 'utf8') : fs.readFileSync(0, 'utf8');
  const payload = JSON.parse(raw);
  const handled = Array.isArray(payload?.handled) ? payload.handled : [];
  if (handled.length === 0) {
    console.log('[notify-feishu-comments] No handled items, skipping notification.');
    return;
  }

  const card = buildCommentsCard(payload);
  if (isDryRun) {
    console.log(JSON.stringify(card, null, 2));
    return;
  }

  const {
    createFeishuClient,
    getEffectiveOwnerOpenId,
    sendFeishuCard,
  } = await import('./feishu-common.mjs');
  const ownerOpenId = getEffectiveOwnerOpenId();
  if (!ownerOpenId) {
    throw new Error('Missing FEISHU_BLOG_OWNER_OPEN_ID');
  }
  const client = createFeishuClient();
  const res = await sendFeishuCard(client, ownerOpenId, card, 'open_id');
  if (res?.code && res.code !== 0) {
    throw new Error(`Feishu card send error code=${res.code}: ${res.msg || 'unknown'}`);
  }
  console.log(`[notify-feishu-comments] Sent Feishu receipt card (${handled.length} item(s)).`);
}

if (process.argv[1] && process.argv[1].endsWith('notify-feishu-comments.mjs')) {
  main().catch((err) => {
    console.error('[notify-feishu-comments] failed:', err.message);
    process.exit(1);
  });
}
