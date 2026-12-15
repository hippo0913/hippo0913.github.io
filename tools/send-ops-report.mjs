#!/usr/bin/env node
/**
 * Unified 4-channel natural-language weekly ops report sender:
 *   1. Ubuntu GNOME desktop notification (notify-send)
 *   2. Feishu interactive card via self-built app bot (open_id)
 *   3. Gmail HTML archive report via local `gws` CLI
 *   4. `/stats/` dashboard reads the same tools/optimization-experiments.json directly
 *
 * Usage:
 *   node tools/send-ops-report.mjs [--dry-run] [--only=desktop,feishu,gmail]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  createFeishuClient,
  getEffectiveOwnerOpenId,
  sendFeishuCard,
} from './feishu-common.mjs';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const DATA_JSON = path.join(REPO, 'source/stats/data.json');
const EXP_JSON = path.join(REPO, 'tools/optimization-experiments.json');
const GWS_BIN = path.join(os.homedir(), '.local/bin/gws');
const RECIPIENT_EMAIL = 'ohe009528@gmail.com';
const STATS_URL = 'https://hippo0913.com/stats/';
const REPO_COMMITS_URL = 'https://github.com/hippo0913/hippo0913.github.io/commits/master';

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    only: new Set(['desktop', 'feishu', 'gmail']),
    failure: false,
    reason: '',
    logPath: '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--failure') opts.failure = true;
    else if (arg.startsWith('--reason=')) opts.reason = arg.slice(9).trim();
    else if (arg === '--reason' && i + 1 < argv.length) opts.reason = argv[++i].trim();
    else if (arg.startsWith('--log=')) opts.logPath = arg.slice(6).trim();
    else if (arg === '--log' && i + 1 < argv.length) opts.logPath = argv[++i].trim();
    else if (arg.startsWith('--only=') || (arg === '--only' && i + 1 < argv.length)) {
      const raw = arg.startsWith('--only=') ? arg.slice(7) : argv[++i];
      const parsed = raw.split(',').map((s) => s.trim()).filter(Boolean);
      if (parsed.length === 0) throw new Error('Invalid empty --only channel list');
      opts.only = new Set(parsed);
    }
  }
  return opts;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatLocale(loc) {
  const map = {
    'zh-cn': '中文',
    en: '英文',
    es: '西语',
    ja: '日语',
    ko: '韩语',
    'zh-tw': '繁中',
    fr: '法语',
    ru: '俄语',
  };
  return map[String(loc || '').toLowerCase()] || loc;
}

function todayCstDate() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function buildReportModel(ledger, stats) {
  const runs = Array.isArray(ledger.weeklyRuns) ? ledger.weeklyRuns : [];
  const cstDate = todayCstDate();
  const latestRun = runs[0] || {
    id: `run-${cstDate}`,
    date: cstDate,
    label: `${Number(cstDate.slice(5, 7))} 月运营快报`,
    status: 'ok',
    gatesPassed: true,
    optimizedIds: [],
    reviewedIds: [],
    newPostIds: [],
    newPostNote: '本周暂未触发自动新文写作（仅执行存量精调首期上线）。',
    issues: [],
  };

  const expById = new Map((ledger.experiments || []).map((e) => [e.id, e]));
  const postById = new Map((ledger.autoPosts || []).map((p) => [p.id, p]));

  const optimized = (latestRun.optimizedIds || []).map((id) => expById.get(id)).filter(Boolean);
  const reviewed = (latestRun.reviewedIds || []).map((id) => expById.get(id)).filter(Boolean);
  const newPosts = (latestRun.newPostIds || []).map((id) => postById.get(id)).filter(Boolean);
  const reverted = reviewed.filter((e) => e.status === 'reverted');
  const won = reviewed.filter((e) => e.status === 'won');
  const observingExps = (ledger.experiments || []).filter((e) => e.status === 'observing');
  const observingCount = observingExps.length;
  const earliestObservingDue = observingExps
    .map((e) => e.cooldownUntil)
    .filter(Boolean)
    .sort()[0] || '';

  const hasWarning =
    latestRun.status !== 'ok' ||
    latestRun.gatesPassed === false ||
    reverted.length > 0 ||
    (latestRun.issues && latestRun.issues.length > 0);

  const ov = stats?.overview || {};
  const delta = stats?.deltas?.weekly || stats?.deltas?.daily || null;

  // Natural-language one-liner summary
  const doneParts = [];
  if (optimized.length > 0) doneParts.push(`给 ${optimized.length} 篇“搜得到但没人点”的旧文做了微调`);
  if (newPosts.length > 0) doneParts.push(`新写了 ${newPosts.length} 篇实测文章并发布`);
  if (reviewed.length > 0) doneParts.push(`复盘了 ${reviewed.length} 篇满 3 周的旧实验`);
  const actionLine = doneParts.length ? doneParts.join('，') : '巡检了一遍全站数据，暂无需要急改的页面';

  let healthLine = '所有校验检查全部通过，已经推上线并催了搜索引擎来抓。';
  if (latestRun.gatesPassed === false) {
    healthLine = '这次有门禁检查没过，已经自动拦下没有强推，需要你留意一下日志。';
  } else if (reverted.length > 0) {
    healthLine = `有 ${reverted.length} 篇旧文改完 3 周效果反而变差，已经自动帮你退回原版，其余改动正常在线。`;
  }

  const rawViewsDiff = typeof delta?.totalViews === 'object' ? delta?.totalViews?.diff : delta?.totalViews;
  const viewsDiffNum = Number(rawViewsDiff || 0);
  const viewsNote =
    Number.isFinite(viewsDiffNum) && viewsDiffNum !== 0
      ? `全网累计阅读 ${ov.totalViews ?? 0}（近期 ${viewsDiffNum > 0 ? '+' : ''}${viewsDiffNum}）`
      : `全网累计阅读 ${ov.totalViews ?? 0}`;
  const platformCount = Array.isArray(stats?.platforms) && stats.platforms.length > 0 ? stats.platforms.length : 9;
  const summaryParagraph = `这周博客整体情况：${viewsNote}，Google 曝光 ${ov.breakdownImpressions?.gsc ?? 0} 次，${platformCount} 平台已同步 ${ov.totalPublishedAcrossPlatforms ?? 0} 篇。后台一共帮你${actionLine}。${healthLine}`;

  // Desktop notification (2 crisp lines)
  const desktopTitle = hasWarning
    ? '小河马博客 · 本周运营有情况需要看一下'
    : '小河马博客 · 本周运营已跑完';
  const desktopBody = hasWarning
    ? `${actionLine}。${healthLine} 详情已发到你飞书和 Gmail。`
    : `帮你${actionLine}，检查全过已上线。详细对照和链接已发到你飞书和 Gmail。`;

  // Email subject
  const shortDate = (latestRun.date || '').slice(5).replace('-', '/');
  const subjParts = [];
  if (optimized.length > 0) subjParts.push(`优化 ${optimized.length} 篇旧文`);
  if (newPosts.length > 0) subjParts.push(`新发 ${newPosts.length} 篇实测`);
  if (reverted.length > 0) subjParts.push(`自动回滚 ${reverted.length} 篇`);
  const subjCore = subjParts.join(' + ') || '例行巡检';
  const emailSubject = `${hasWarning ? '[需留意] ' : ''}[小河马博客周报] ${shortDate}：${subjCore}｜${latestRun.gatesPassed === false ? '门禁拦截未发布' : '检查全过已上线'}`;

  return {
    latestRun,
    optimized,
    reviewed,
    newPosts,
    reverted,
    won,
    observingCount,
    earliestObservingDue,
    hasWarning,
    ov,
    summaryParagraph,
    desktopTitle,
    desktopBody,
    emailSubject,
  };
}

function buildFeishuCard(m) {
  const elements = [
    {
      tag: 'markdown',
      content: `**一句话总结**\n${m.summaryParagraph}`,
    },
    { tag: 'hr' },
  ];

  // Section 1: Optimized existing posts
  if (m.optimized.length > 0) {
    const lines = [`**一、帮 ${m.optimized.length} 篇“有曝光没人点”的旧文动了小手术**`];
    for (const item of m.optimized) {
      const b = item.baseline || {};
      const link = item.url ? ` [看线上页面](${item.url})` : '';
      lines.push(
        `• **《${item.title}》**（${formatLocale(item.locale)}）：改前排第 ${b.position ?? '-'} 名、曝光 ${b.impressions ?? 0} 次却 ${b.clicks ?? 0} 点击。${item.humanReason || item.hypothesis} → ${item.humanAction || item.changesSummary}${link}`
      );
    }
    lines.push(`*以上 ${m.optimized.length} 篇已进入 21 天观察期，到期自动对比真实点击变化。*`);
    elements.push({ tag: 'markdown', content: lines.join('\n') });
  } else {
    elements.push({
      tag: 'markdown',
      content: '**一、存量旧文优化**\n本周所有重点页面都在 21 天观察期内或表现正常，暂未动旧文。',
    });
  }

  // Section 2: Auto new post
  if (m.newPosts.length > 0) {
    const lines = [`**二、新写并发布了 ${m.newPosts.length} 篇 AI 工程实测文**`];
    for (const p of m.newPosts) {
      const link = p.url ? ` [点开审阅](${p.url})` : '';
      lines.push(
        `• **《${p.title}》**：${p.humanSummary || p.topic}。已对照官方文档并在本机跑通验证，独立审稿打分 **${p.reviewScore ?? '-'} / 100**，封面图已配齐上线，后续会自动同步全部 8 语种与外部平台。${link}`
      );
    }
    elements.push({ tag: 'markdown', content: lines.join('\n') });
  } else {
    elements.push({
      tag: 'markdown',
      content: `**二、本周实测新文**\n${m.latestRun.newPostNote || '本周没遇到值得实测的硬核热点，宁缺毋滥，没有硬凑新文。'}`,
    });
  }

  // Section 3: 21-day reviews
  if (m.reviewed.length > 0) {
    const lines = ['**三、满 21 天的旧实验交卷结果**'];
    for (const r of m.reviewed) {
      const b = r.baseline || {};
      const a = r.after || {};
      const badge = r.status === 'won' ? '✅ 有效，保留' : r.status === 'reverted' ? '❌ 变差，已退回原版' : '➖ 持平';
      lines.push(
        `• **《${r.title}》**（${formatLocale(r.locale)}）：点击 ${b.clicks ?? 0} → ${a.clicks ?? 0}，排名 #${b.position ?? '-'} → #${a.position ?? '-'}（${badge}）`
      );
    }
    elements.push({ tag: 'markdown', content: lines.join('\n') });
  } else {
    const nextDue = m.earliestObservingDue || m.optimized[0]?.cooldownUntil || '';
    elements.push({
      tag: 'markdown',
      content: `**三、21 天效果复盘**\n本周暂无到期项目（目前共 ${m.observingCount} 篇正在观察期${nextDue ? `，最近一批将在 **${nextDue}** 自动交卷` : ''}）。`,
    });
  }

  if (m.latestRun.issues && m.latestRun.issues.length > 0) {
    elements.push({
      tag: 'markdown',
      content: `**需要留意的异常**\n${m.latestRun.issues.map((x) => `• ${x}`).join('\n')}`,
    });
  }

  elements.push({ tag: 'hr' });
  elements.push({
    tag: 'action',
    actions: [
      {
        tag: 'button',
        text: { tag: 'plain_text', content: '打开 /stats/ 数据看板' },
        type: 'primary',
        url: STATS_URL,
      },
      {
        tag: 'button',
        text: { tag: 'plain_text', content: '查看本周 Git 改动' },
        type: 'default',
        url: REPO_COMMITS_URL,
      },
    ],
  });
  elements.push({
    tag: 'note',
    elements: [
      {
        tag: 'plain_text',
        content: '直接回复这个聊天框就能跟我继续聊，比如让我把某篇标题再改短，或者提前回滚某项实验。',
      },
    ],
  });

  return {
    config: { wide_screen_mode: true },
    header: {
      template: m.hasWarning ? 'orange' : 'blue',
      title: {
        tag: 'plain_text',
        content: `小河马博客周报｜${m.latestRun.label || m.latestRun.date}`,
      },
    },
    elements,
  };
}

function buildEmailHtml(m) {
  const optimizedRows = m.optimized
    .map((item) => {
      const b = item.baseline || {};
      const bf = item.before || {};
      const af = item.afterEdit || {};
      return `
      <tr>
        <td style="padding:12px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top;">
          <a href="${escapeHtml(item.url || STATS_URL)}" style="color:#2563eb;font-weight:600;text-decoration:none;">${escapeHtml(item.title)}</a>
          <div style="color:#6b7280;font-size:12px;margin-top:4px;">${escapeHtml(formatLocale(item.locale))} · 改前第 ${escapeHtml(b.position ?? '-')} 名 / ${escapeHtml(b.impressions ?? 0)} 曝光 / ${escapeHtml(b.clicks ?? 0)} 点击</div>
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top;font-size:13px;line-height:1.6;">
          ${bf.title && af.title && bf.title !== af.title ? `<div><span style="color:#9ca3af;">原标题：</span>${escapeHtml(bf.title)}</div><div><span style="color:#059669;font-weight:600;">新标题：</span>${escapeHtml(af.title)}</div>` : ''}
          ${bf.description && af.description && bf.description !== af.description ? `<div style="margin-top:6px;"><span style="color:#9ca3af;">原简介：</span>${escapeHtml(bf.description)}</div><div><span style="color:#059669;font-weight:600;">新简介：</span>${escapeHtml(af.description)}</div>` : ''}
          <div style="margin-top:6px;color:#374151;"><strong>动刀说明：</strong>${escapeHtml(item.humanAction || item.changesSummary)}</div>
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top;font-size:12px;color:#4b5563;white-space:nowrap;">
          ${escapeHtml(item.cooldownUntil)} 交卷
        </td>
      </tr>`;
    })
    .join('');

  const newPostsHtml = m.newPosts.length
    ? m.newPosts
        .map(
          (p) => `
      <li style="margin-bottom:8px;">
        <a href="${escapeHtml(p.url || STATS_URL)}" style="color:#2563eb;font-weight:600;text-decoration:none;">《${escapeHtml(p.title)}》</a>
        — ${escapeHtml(p.humanSummary || p.topic)}（独立审稿 <strong>${escapeHtml(p.reviewScore ?? '-')}</strong>/100）
      </li>`
        )
        .join('')
    : `<p style="color:#4b5563;margin:6px 0;">${escapeHtml(m.latestRun.newPostNote || '本周暂未发布自动新文。')}</p>`;

  const reviewedHtml = m.reviewed.length
    ? `<ul>${m.reviewed
        .map((r) => {
          const b = r.baseline || {};
          const a = r.after || {};
          const tag = r.status === 'won' ? '✅ 有效保留' : r.status === 'reverted' ? '❌ 变差已回滚' : '➖ 持平';
          return `<li style="margin-bottom:6px;"><strong>《${escapeHtml(r.title)}》</strong>（${escapeHtml(formatLocale(r.locale))}）：点击 ${escapeHtml(b.clicks ?? 0)} → ${escapeHtml(a.clicks ?? 0)}，排名 #${escapeHtml(b.position ?? '-')} → #${escapeHtml(a.position ?? '-')}（${tag}）</li>`;
        })
        .join('')}</ul>`
    : `<p style="color:#4b5563;margin:6px 0;">本周暂无到期项目，目前共 ${m.observingCount} 篇正在 21 天观察期内。</p>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<body style="margin:0;padding:24px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;color:#111827;">
  <div style="max-width:740px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:${m.hasWarning ? '#d97706' : '#1d4ed8'};color:#ffffff;padding:20px 24px;">
      <div style="font-size:12px;opacity:0.9;">hippo0913.com · 博客自动化运营周报</div>
      <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">${escapeHtml(m.latestRun.label || m.latestRun.date)}</h1>
    </div>
    <div style="padding:24px;">
      <p style="margin:0 0 18px;font-size:15px;line-height:1.7;color:#1f2937;background:#f8fafc;padding:14px 16px;border-radius:8px;border-left:4px solid ${m.hasWarning ? '#d97706' : '#2563eb'};">
        ${escapeHtml(m.summaryParagraph)}
      </p>

      <h2 style="font-size:16px;margin:22px 0 10px;color:#111827;">一、存量旧文“改前 vs 改后”明细</h2>
      ${
        optimizedRows
          ? `<table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;">
              <thead>
                <tr style="background:#f9fafb;text-align:left;font-size:12px;color:#6b7280;">
                  <th style="padding:10px;border-bottom:1px solid #e5e7eb;width:28%;">文章与现状</th>
                  <th style="padding:10px;border-bottom:1px solid #e5e7eb;">改前 vs 改后</th>
                  <th style="padding:10px;border-bottom:1px solid #e5e7eb;width:15%;">复盘时间</th>
                </tr>
              </thead>
              <tbody>${optimizedRows}</tbody>
            </table>`
          : '<p style="color:#4b5563;">本周暂未改动存量旧文。</p>'
      }

      <h2 style="font-size:16px;margin:22px 0 10px;color:#111827;">二、本周 AI 工程实测新文</h2>
      ${m.newPosts.length ? `<ul>${newPostsHtml}</ul>` : newPostsHtml}

      <h2 style="font-size:16px;margin:22px 0 10px;color:#111827;">三、21 天实验效果复盘</h2>
      ${reviewedHtml}

      <div style="margin-top:26px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:13px;">
        <a href="${STATS_URL}" style="display:inline-block;background:#1d4ed8;color:#ffffff;padding:9px 16px;border-radius:6px;text-decoration:none;font-weight:600;margin-right:10px;">打开 /stats/ 完整看板</a>
        <a href="${REPO_COMMITS_URL}" style="display:inline-block;background:#f3f4f6;color:#374151;padding:9px 16px;border-radius:6px;text-decoration:none;font-weight:600;">查看 Git 提交记录</a>
      </div>
      <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">
        如果对哪篇改动不顺眼，直接在飞书找「Hippo · 博客运营官」发一句大白话就能立刻调整或回滚。
      </p>
    </div>
  </div>
</body>
</html>`;
}

async function sendDesktop(m, dryRun) {
  if (dryRun) {
    console.log('[DRY-RUN desktop]', m.desktopTitle, '=>', m.desktopBody);
    return { ok: true, skipped: true };
  }
  const env = { ...process.env };
  if (!env.DISPLAY) env.DISPLAY = ':1';
  if (!env.DBUS_SESSION_BUS_ADDRESS) env.DBUS_SESSION_BUS_ADDRESS = `unix:path=/run/user/${process.getuid()}/bus`;
  const urgency = m.hasWarning ? 'critical' : 'normal';
  await execFileAsync('/usr/bin/notify-send', ['-u', urgency, m.desktopTitle, m.desktopBody], { env, timeout: 5000 });
  return { ok: true };
}

async function sendFeishu(m, dryRun) {
  const card = buildFeishuCard(m);
  if (dryRun) {
    console.log('[DRY-RUN feishu]', JSON.stringify(card, null, 2));
    return { ok: true, skipped: true };
  }
  const ownerOpenId = getEffectiveOwnerOpenId();
  if (!ownerOpenId) {
    return {
      ok: false,
      reason: 'Feishu owner not bound yet (send "你好" to Hippo · 博客运营官 in Feishu first)',
    };
  }
  const client = createFeishuClient();
  const res = await sendFeishuCard(client, ownerOpenId, card, 'open_id');
  if (res?.code && res.code !== 0) {
    throw new Error(`Feishu API error ${res.code}: ${res.msg}`);
  }
  return { ok: true, messageId: res?.data?.message_id || '' };
}

async function sendGmail(m, dryRun) {
  const html = buildEmailHtml(m);
  if (dryRun) {
    console.log('[DRY-RUN gmail] Subject:', m.emailSubject, 'HTML bytes:', Buffer.byteLength(html));
    return { ok: true, skipped: true };
  }
  const encodedSubject = `=?UTF-8?B?${Buffer.from(m.emailSubject, 'utf8').toString('base64')}?=`;
  const mime = [
    `To: ${RECIPIENT_EMAIL}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(html, 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n');
  const raw = Buffer.from(mime, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const { stdout } = await execFileAsync(
    GWS_BIN,
    ['gmail', 'users', 'messages', 'send', '--params', '{"userId":"me"}', '--json', JSON.stringify({ raw })],
    { timeout: 25000 }
  );
  const parsed = JSON.parse(stdout.trim().split('\n').filter((l) => !l.startsWith('Using keyring')).join('\n'));
  return { ok: true, id: parsed?.id || '' };
}

function buildFailureCard(reason, logPath) {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date()) + ' CST';

  let tailSnippet = '';
  if (logPath && fs.existsSync(logPath)) {
    try {
      const lines = fs.readFileSync(logPath, 'utf8').trim().split(/\r?\n/).slice(-8);
      tailSnippet = lines.join('\n').slice(-600);
    } catch {
      tailSnippet = '';
    }
  }

  const elements = [
    {
      tag: 'markdown',
      content: `**触发时间**：${today}\n**失败原因**：${reason || '每周双轨运营任务未正常跑通，已拦截旧周报防误报。'}${logPath ? `\n**日志文件**：\`${logPath}\`` : ''}`,
    },
  ];
  if (tailSnippet) {
    const safeTail = tailSnippet.replace(/```/g, "'''");
    elements.push({ tag: 'hr' });
    elements.push({
      tag: 'markdown',
      content: `**日志尾部摘要**\n\`\`\`\n${safeTail}\n\`\`\``,
    });
  }
  elements.push({ tag: 'hr' });
  elements.push({
    tag: 'action',
    actions: [
      {
        tag: 'button',
        text: { tag: 'plain_text', content: '打开 /stats/ 看板' },
        type: 'primary',
        url: STATS_URL,
      },
      {
        tag: 'button',
        text: { tag: 'plain_text', content: '查看仓库提交' },
        type: 'default',
        url: REPO_COMMITS_URL,
      },
    ],
  });
  elements.push({
    tag: 'note',
    elements: [
      {
        tag: 'plain_text',
        content: '已自动阻止发送上周旧周报；待本机解锁或修复后下次将自动补跑。',
      },
    ],
  });

  return {
    config: { wide_screen_mode: true },
    header: {
      template: 'red',
      title: {
        tag: 'plain_text',
        content: '🚨 小河马博客 · 每周自动运营执行失败',
      },
    },
    elements,
  };
}

async function sendFailureAlert(opts) {
  const card = buildFailureCard(opts.reason, opts.logPath);
  const results = {};

  if (opts.dryRun) {
    console.log('[DRY-RUN failure feishu]', JSON.stringify(card, null, 2));
    return { mode: 'failure', results: { feishu: { ok: true, skipped: true } } };
  }

  // 1. Primary: Feishu self-built app direct message to owner
  if (opts.only.has('feishu')) {
    try {
      const ownerOpenId = getEffectiveOwnerOpenId();
      if (!ownerOpenId) {
        results.feishu = { ok: false, reason: 'Feishu owner not bound' };
      } else {
        const client = createFeishuClient();
        const res = await sendFeishuCard(client, ownerOpenId, card, 'open_id');
        if (res?.code && res.code !== 0) {
          throw new Error(`Feishu API error ${res.code}: ${res.msg}`);
        }
        results.feishu = { ok: true, messageId: res?.data?.message_id || '' };
      }
    } catch (err) {
      results.feishu = { ok: false, reason: err.message };
    }
  }

  // 2. Desktop critical toast if DISPLAY available
  if (opts.only.has('desktop')) {
    try {
      await sendDesktop(
        {
          hasWarning: true,
          desktopTitle: '小河马博客 · 每周自动运营失败',
          desktopBody: `${opts.reason || '请检查 optimize 日志'}（已推飞书告警）`,
        },
        false
      );
      results.desktop = { ok: true };
    } catch (err) {
      results.desktop = { ok: false, reason: err.message };
    }
  }

  return { mode: 'failure', results };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.failure) {
    const out = await sendFailureAlert(opts);
    console.log(JSON.stringify(out, null, 2));
    if (!opts.dryRun) {
      const vals = Object.values(out.results || {});
      if (vals.length > 0 && vals.every((v) => !v?.ok)) process.exitCode = 1;
    }
    return;
  }

  const ledger = readJson(EXP_JSON);
  const stats = fs.existsSync(DATA_JSON) ? readJson(DATA_JSON) : {};
  const model = buildReportModel(ledger, stats);

  const results = {};
  if (opts.only.has('desktop')) {
    try {
      results.desktop = await sendDesktop(model, opts.dryRun);
    } catch (err) {
      results.desktop = { ok: false, reason: err.message };
    }
  }
  if (opts.only.has('feishu')) {
    try {
      results.feishu = await sendFeishu(model, opts.dryRun);
    } catch (err) {
      results.feishu = { ok: false, reason: err.message };
    }
  }
  if (opts.only.has('gmail')) {
    try {
      results.gmail = await sendGmail(model, opts.dryRun);
    } catch (err) {
      results.gmail = { ok: false, reason: err.message };
    }
  }
  console.log(JSON.stringify({ runId: model.latestRun.id, results }, null, 2));
  if (!opts.dryRun) {
    const vals = Object.values(results);
    if (vals.length > 0 && vals.every((v) => !v?.ok)) process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('send-ops-report failed:', err);
  process.exit(1);
});
