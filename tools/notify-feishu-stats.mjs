#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency Feishu custom-bot interactive card notifier for hippo0913.com stats.
 *
 * Reads source/stats/data.json (and optional CLOUD_SUMMARY_PATH JSON) and sends a
 * compact daily operational digest card via Feishu Custom Bot Webhook.
 *
 * Environment variables:
 *   FEISHU_WEBHOOK_URL    - Required (unless --dry-run)
 *   FEISHU_WEBHOOK_SECRET - Optional HMAC-SHA256 signing secret
 *   CLOUD_SUMMARY_PATH    - Optional JSON written by fetch-cloud-analytics.mjs
 *   WORKFLOW_FAILED       - Optional "true" when an upstream CI step failed
 *   FAILED_STEPS          - Optional comma-separated failed step names
 *   STATS_COMMITTED       - Optional "true" | "false"
 *   DRY_RUN               - Optional "true" (tags card header; still sends unless --dry-run CLI flag)
 *   GITHUB_SERVER_URL / GITHUB_REPOSITORY / GITHUB_RUN_ID - Optional run link
 *
 * Usage:
 *   node tools/notify-feishu-stats.mjs
 *   node tools/notify-feishu-stats.mjs --dry-run
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarizeFeedbackQueue } from './lib/comments-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(REPO_ROOT, 'source', 'stats', 'data.json');
const FEEDBACK_QUEUE_PATH = path.join(REPO_ROOT, 'tools', 'comment-feedback-queue.json');
const DASHBOARD_URL = 'https://hippo0913.com/stats/';
const DEFAULT_ACTIONS_URL = 'https://github.com/hippo0913/hippo0913.github.io/actions/workflows/sync-stats.yml';
const LOCAL_STALE_THRESHOLD_HOURS = 48;

const MILESTONE_GATES = [
  {
    id: 'geeknews-ko-30d',
    date: '2027-01-13',
    title: 'GeekNews 注册满 30 天，手动发布韩语首篇（republish/01-harness-architecture-and-setup-handbook/geeknews-ko.md）',
    url: 'https://news.hada.io/write',
  },
];

function isSafeHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function formatWatchExpiresAt(iso) {
  if (!iso) return '';
  const ms = Date.parse(String(iso));
  if (!Number.isFinite(ms)) return String(iso).trim();
  const cst = new Date(ms + 8 * 3600 * 1000);
  return `${cst.toISOString().slice(0, 16).replace('T', ' ')} CST`;
}

function parseIsoMs(ts) {
  if (!ts) return null;
  const normalized = String(ts).replace(/\s+CST$/, '+08:00').replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

function diffDaysYmd(targetYmd, todayYmd) {
  const t1 = Date.parse(`${targetYmd}T00:00:00+08:00`);
  const t2 = Date.parse(`${todayYmd}T00:00:00+08:00`);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return null;
  return Math.round((t1 - t2) / 86400000);
}

function fmtNum(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '-';
  return n.toLocaleString('en-US');
}

function fmtDelta(deltaObj, compact = false) {
  if (!deltaObj || typeof deltaObj.diff !== 'number') return '';
  const sign = deltaObj.diff > 0 ? '+' : '';
  const diffStr = `${sign}${fmtNum(deltaObj.diff)}`;
  if (typeof deltaObj.pct === 'number' && deltaObj.pct !== 0) {
    const pctSign = deltaObj.pct > 0 ? '+' : '';
    return compact ? `${diffStr} / ${pctSign}${deltaObj.pct}%` : `${diffStr}（${pctSign}${deltaObj.pct}%）`;
  }
  return diffStr;
}

function escapeMd(text) {
  return String(text || '').replace(/([*_~`\[\]])/g, '\\$1');
}

function truncate(text, maxLen = 40) {
  const s = String(text || '').trim();
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

function signFeishu(timestamp, secret) {
  const stringToSign = `${timestamp}\n${secret}`;
  return crypto.createHmac('sha256', stringToSign).digest('base64');
}

function readJsonIfExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.warn(`[feishu-notify] WARN failed to parse ${filePath}: ${err.message}`);
    return null;
  }
}

function cstToday() {
  const now = new Date();
  const cst = new Date(now.getTime() + 8 * 3600 * 1000);
  return cst.toISOString().slice(0, 10);
}

function buildActionsUrl() {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  if (GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID) {
    return `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
  }
  return DEFAULT_ACTIONS_URL;
}

function buildGscAnomalyBanner(anomaly) {
  const summary = anomaly.summary || (() => {
    const recentRange = anomaly.recentRange
      ? `（${String(anomaly.recentRange).replace(/\s*~\s*/g, ' 至 ')}）`
      : '';
    const recentAvg = anomaly.recentAvgImpressions ?? '-';
    const baseDays = anomaly.baselineDays || 14;
    const baseAvg = anomaly.baselineAvgImpressions ?? '-';
    const dropPart = typeof anomaly.dropPct === 'number'
      ? `下跌 ${anomaly.dropPct}%`
      : '出现异常下滑';
    return `近 ${anomaly.recentDays || 3} 天${recentRange}日均曝光 ${recentAvg}，较前 ${baseDays} 天日均 ${baseAvg} ${dropPart}`;
  })();

  const lines = [
    '🚨 **Google 搜索曝光断崖告警**',
    `• **异常概况**：${escapeMd(summary)}`,
  ];
  if (Array.isArray(anomaly.recentDailyImpressions) && anomaly.recentDailyImpressions.length > 0) {
    const detail = anomaly.recentDailyImpressions
      .map(d => `${String(d.date || '').slice(5) || d.date}: ${fmtNum(Number(d.impressions || 0))}`)
      .join(' ｜ ');
    lines.push(`• **近 ${anomaly.recentDailyImpressions.length} 日曝光**：${detail}`);
  }
  lines.push('• **建议优先排查**：核查 Google Search Console 索引覆盖、手动操作与站点地图状态');
  return lines.join('\n');
}

function selectHighValueChannels(channelsMerged, limit = 3) {
  if (!Array.isArray(channelsMerged) || channelsMerged.length === 0) return [];
  const valid = channelsMerged.filter(ch => ch && Number(ch.sessions || 0) > 0);
  if (valid.length === 0) return [];
  const external = valid.filter(ch => ch.category !== 'direct' && ch.platform !== 'direct');
  const pool = external.length > 0 ? external : valid;
  return [...pool]
    .sort((a, b) => {
      const aEngaged = Number(
        a.engagedSessions ?? ((Number(a.sessions || 0) * Number(a.engagementRatePct || 0)) / 100)
      );
      const bEngaged = Number(
        b.engagedSessions ?? ((Number(b.sessions || 0) * Number(b.engagementRatePct || 0)) / 100)
      );
      if (bEngaged !== aEngaged) return bEngaged - aEngaged;
      const aDur = Number(a.avgDurationSec || 0);
      const bDur = Number(b.avgDurationSec || 0);
      if (bDur !== aDur) return bDur - aDur;
      return Number(b.sessions || 0) - Number(a.sessions || 0);
    })
    .slice(0, limit);
}

function buildFunnelAndChannelsBlock(ga4) {
  if (!ga4 || typeof ga4 !== 'object') return null;
  const hasEvents = Boolean(ga4.events && typeof ga4.events === 'object');
  const topChannels = selectHighValueChannels(ga4.channelsMerged, 3);
  if (!hasEvents && topChannels.length === 0) return null;

  const lines = ['**转化漏斗与高价值渠道（近 28 天）**'];

  if (hasEvents) {
    const ev = ga4.events;
    const read50 = Number(ev.read_depth_50 || 0);
    const read90 = Number(ev.read_depth_90 || 0);
    const readTotal = Number(ev.read_depth || 0);
    const codeCopy = Number(ev.code_copy || 0);
    const siteSearch = Number(ev.site_search || 0);
    const ghClick = Number(ev.github_cta_click || 0);
    const rssClick = Number(ev.rss_click || 0);
    const newsletter = Number(ev.newsletter_subscribe || 0);

    let readNote = '';
    if (read50 > 0) {
      const completionPct = Math.min(100, Number(((read90 / read50) * 100).toFixed(1)));
      readNote = `（深读留存 ${completionPct}%）`;
    } else if (readTotal > 0) {
      readNote = `（完读累计 ${fmtNum(readTotal)} 次）`;
    }

    lines.push(
      `• **阅读深度**：50% 完读 **${fmtNum(read50)}** 次 ｜ 90% 完读 **${fmtNum(read90)}** 次${readNote}`,
      `• **互动与转化**：代码复制 **${fmtNum(codeCopy)}** ｜ 站内搜索 **${fmtNum(siteSearch)}** ｜ GitHub 入口 **${fmtNum(ghClick)}** ｜ RSS 订阅 **${fmtNum(rssClick)}** ｜ 邮件订阅 **${fmtNum(newsletter)}**`
    );
  }

  if (topChannels.length > 0) {
    lines.push('• **高价值渠道（同平台合并）**：');
    topChannels.forEach((ch, idx) => {
      const name = escapeMd(truncate(String(ch.channel || ch.platform || '未知渠道').replace(/[\r\n]+/g, ' '), 28));
      const rateStr = ch.engagementRate != null
        ? String(ch.engagementRate)
        : `${Number(ch.engagementRatePct || 0)}%`;
      const durStr = ch.avgDuration || '0秒';
      lines.push(
        `  ${idx + 1}. **${name}** — ${fmtNum(Number(ch.sessions || 0))} 会话 · 参与率 ${escapeMd(rateStr)} · 均停 ${escapeMd(durStr)}`
      );
    });
  }

  return lines.join('\n');
}

export function buildCard(data, cloudSummary) {
  const ov = data?.overview || {};
  const daily = data?.deltas?.daily || {};
  const weekly = data?.deltas?.weekly || {};
  const bing = data?.searchEngines?.bing || {};
  const gh = data?.github?.totals || {};
  const bv = ov.breakdownViews || {};
  const bi = ov.breakdownInteractions || {};
  const top3 = Array.isArray(data?.articles) ? data.articles.slice(0, 3) : [];
  const today = cstToday();
  const experiments = Array.isArray(data?.ops?.experiments) ? data.ops.experiments : [];
  const cooldownUrls = new Set(
    experiments
      .filter(e => e?.status === 'observing' && (!e.cooldownUntil || e.cooldownUntil >= today))
      .map(e => String(e.url || '').replace(/\/+$/, ''))
      .filter(Boolean)
  );
  const allOpportunities = Array.isArray(data?.gsc?.opportunities) ? data.gsc.opportunities : [];
  const actionableOpportunities = allOpportunities
    .filter(item => !cooldownUrls.has(String(item?.url || '').replace(/\/+$/, '')))
    .slice(0, 3);
  const bingQueries = (Array.isArray(bing.queries) ? [...bing.queries] : [])
    .sort((a, b) => (b.clicks || 0) - (a.clicks || 0) || (b.impressions || 0) - (a.impressions || 0) || (a.avgPosition || 999) - (b.avgPosition || 999))
    .slice(0, 5);

  const workflowFailed = process.env.WORKFLOW_FAILED === 'true';
  const failedSteps = (process.env.FAILED_STEPS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const cloudFailed = Array.isArray(cloudSummary?.failed) ? cloudSummary.failed : [];
  const staleAlerts = [];
  const freshness = data?.freshness || {};
  const nowMs = Date.now();
  const zhMs = parseIsoMs(freshness.zhihuCapturedAt);
  const jjMs = parseIsoMs(freshness.juejinCapturedAt);
  const localChecks = [
    { label: '知乎', ms: zhMs, raw: freshness.zhihuCapturedAt },
    { label: '掘金', ms: jjMs, raw: freshness.juejinCapturedAt },
  ];
  const missingTsItems = localChecks.filter(c => c.ms == null).map(c => c.label);
  if (missingTsItems.length > 0) {
    staleAlerts.push(`${missingTsItems.join('/')}缺少本机采集时间戳，请确认每日 22:45 stats 任务正常运行`);
  }
  const staleItems = localChecks
    .filter(c => c.ms != null && (nowMs - c.ms) / 3600000 > LOCAL_STALE_THRESHOLD_HOURS)
    .map(c => ({
      label: c.label,
      ms: c.ms,
      days: Math.floor((nowMs - c.ms) / 86400000),
      hours: Math.round((nowMs - c.ms) / 3600000),
      date: String(c.raw || '').slice(0, 10),
    }));
  if (staleItems.length > 0) {
    const names = staleItems.map(x => x.label).join('/');
    const oldest = staleItems.reduce((a, b) => (a.ms <= b.ms ? a : b));
    staleAlerts.push(`${names}本机数据已超过 ${oldest.days >= 2 ? `${oldest.days} 天` : `${oldest.hours} 小时`}未更新（上次 ${oldest.date || '-'}），请检查桌面解锁与 Chrome 登录态`);
  }

  const gscAnomaly = data?.gscAnomaly || data?.gsc?.anomaly || null;
  const hasGscAnomaly = Boolean(gscAnomaly && gscAnomaly.detected !== false);
  const hasWarning = cloudFailed.length > 0 || staleAlerts.length > 0;
  const isDryRun = process.env.DRY_RUN === 'true';

  const dateStr = (data?.updatedAt || '').slice(0, 10) || cstToday();
  const prefix = isDryRun ? '[演练] ' : '';

  let template = 'blue';
  let title = `${prefix}小河马博客数据日报 · ${dateStr}`;
  if (workflowFailed) {
    template = 'red';
    title = `${prefix}小河马博客采集异常 · ${dateStr}`;
  } else if (hasGscAnomaly) {
    template = 'red';
    title = `${prefix}小河马博客数据日报（Google 曝光断崖告警）· ${dateStr}`;
  } else if (hasWarning) {
    template = 'orange';
    title = `${prefix}小河马博客数据日报（需留意告警）· ${dateStr}`;
  }

  const elements = [];

  if (hasGscAnomaly) {
    elements.push({
      tag: 'markdown',
      content: buildGscAnomalyBanner(gscAnomaly),
    });
    elements.push({ tag: 'hr' });
  }

  // Subtitle / window info
  elements.push({
    tag: 'markdown',
    content: `更新时间：**${data?.updatedAt || '-'}** ｜ 统计窗口：${data?.periodLabel || '-'}`,
  });

  // Alert banner on failure, partial cloud warning, or stale local snapshot
  if (workflowFailed || hasWarning) {
    const lines = [];
    if (workflowFailed) {
      lines.push(`• 失败步骤：${failedSteps.length ? failedSteps.join('、') : '详见 Actions 日志'}`);
    }
    for (const item of cloudFailed) {
      lines.push(`• 云端数据源告警：${escapeMd(item)}`);
    }
    for (const item of staleAlerts) {
      lines.push(`• 数据过期告警：${escapeMd(item)}`);
    }
    elements.push({
      tag: 'markdown',
      content: `⚠️ **异常提醒**\n${lines.join('\n')}`,
    });
  }

  elements.push({ tag: 'hr' });

  // Core KPI 2x2 grid
  const deltaLabel = daily.label || '较上次';
  const viewsDelta = fmtDelta(daily.totalViews) || fmtDelta(weekly.totalViews) || '持平';
  const impDelta = fmtDelta(daily.totalImpressions) || fmtDelta(weekly.totalImpressions) || '持平';
  const usersDelta = fmtDelta(daily.activeUsers);
  const pubDelta = fmtDelta(daily.totalPublished, true);

  elements.push({
    tag: 'div',
    fields: [
      {
        is_short: true,
        text: {
          tag: 'lark_md',
          content: `**全网累计阅读**\n**${fmtNum(ov.totalViews)}**\n${deltaLabel} ${viewsDelta}`,
        },
      },
      {
        is_short: true,
        text: {
          tag: 'lark_md',
          content: `**全网总曝光**\n**${fmtNum(ov.totalImpressions)}**\n${deltaLabel} ${impDelta}`,
        },
      },
      {
        is_short: true,
        text: {
          tag: 'lark_md',
          content: `**主站独立访客 / PV**\n**${fmtNum(ov.activeUsers)}** 人 / **${fmtNum(bv.blog)}** PV\n${usersDelta ? `访客${deltaLabel} ${usersDelta}` : `外部流量占比 ${ov.externalShare ?? '-'}%`}`,
        },
      },
      {
        is_short: true,
        text: {
          tag: 'lark_md',
          content: `**内容与分发规模**\n**${fmtNum(ov.basePosts)}** 篇 / **${fmtNum(ov.localizedPages)}** 语种页\n${(data?.platforms || []).length || 9} 平台已同步 ${fmtNum(ov.totalPublishedAcrossPlatforms)} 篇${pubDelta ? `（${pubDelta}）` : ''}`,
        },
      },
    ],
  });

  elements.push({ tag: 'hr' });

  // Search engines & GitHub & channel breakdown
  const gscImpDelta = fmtDelta(daily.gscImpressions, true);
  const gscClkDelta = fmtDelta(daily.gscClicks, true);
  const googleSe = data?.searchEngines?.google || {};
  const gscIdxReused = Boolean(googleSe.indexedPagesReused ?? data?.freshness?.gscIndexedPagesReused);
  const gscIdxDate = String(googleSe.indexedPagesUpdatedAt || data?.freshness?.gscIndexedPagesUpdatedAt || '').slice(0, 10);
  const gscIdxNote = gscIdxReused
    ? (gscIdxDate ? `（沿用 ${gscIdxDate}）` : '（沿用历史值）')
    : '';
  const yandex = data?.searchEngines?.yandex || {};
  const searchLines = [
    `**搜索与仓库动态**`,
    `• **Google**：曝光 ${fmtNum(ov.breakdownImpressions?.gsc)}${gscImpDelta ? `（${gscImpDelta}）` : ''} ｜ 点击 ${fmtNum(ov.gscClicks)}${gscClkDelta ? `（${gscClkDelta}）` : ''} ｜ 收录 ${fmtNum(ov.gscIndexed)} 页${gscIdxNote} ｜ 均排 ${ov.gscAvgPosition ?? '-'}`,
    `• **Bing**：曝光 ${fmtNum(bing.impressions)} ｜ 点击 ${fmtNum(bing.clicks)} ｜ Sitemap 发现 ${fmtNum(bing.sitemapsDiscoveredUrls)} URL ｜ 均排 ${bing.avgPosition ?? '-'}`,
  ];
  if (yandex.indexedPages != null || yandex.impressions != null) {
    searchLines.push(
      `• **Yandex**：收录 ${fmtNum(yandex.indexedPages)} 页 ｜ 曝光 ${fmtNum(yandex.impressions)} ｜ 点击 ${fmtNum(yandex.clicks)}${yandex.sqi != null ? ` ｜ SQI ${fmtNum(yandex.sqi)}` : ''}`
    );
  }
  searchLines.push(
    `• **GitHub（${fmtNum(gh.kitRepos ?? gh.repos)} 工具仓）**：Stars ${fmtNum(gh.stars)} ｜ 14 天浏览 ${fmtNum(gh.kitViews14d ?? gh.views14d)}（独立 ${fmtNum(gh.kitUniqueVisitors14d ?? gh.uniqueVisitors14d)}）｜ Clone ${fmtNum(gh.kitClones14d ?? gh.clones14d)}（独立 ${fmtNum(gh.kitUniqueCloners14d ?? gh.uniqueCloners14d)} 人）`,
    `• **阅读构成**：知乎 ${fmtNum(bv.zhihu)} · 掘金 ${fmtNum(bv.juejin)} · 独立站 ${fmtNum(bv.blog)} ｜ 互动 ${fmtNum(ov.totalInteractions)}（赞 ${fmtNum(bi.likes)} / 藏 ${fmtNum(bi.collects)} / 评 ${fmtNum(bi.comments)}）`
  );
  elements.push({
    tag: 'markdown',
    content: searchLines.join('\n'),
  });

  // Conversion funnel & high-value merged channels summary
  const funnelBlock = buildFunnelAndChannelsBlock(data?.ga4);
  if (funnelBlock) {
    elements.push({ tag: 'hr' });
    elements.push({
      tag: 'markdown',
      content: funnelBlock,
    });
  }

  // Top 3 articles
  if (top3.length > 0) {
    elements.push({ tag: 'hr' });
    const topLines = ['**热门文章 Top 3**'];
    top3.forEach((article, idx) => {
      topLines.push(`${idx + 1}. 《${escapeMd(truncate(article.title, 38))}》 — **${fmtNum(article.totalViews)}** 阅读`);
    });
    elements.push({
      tag: 'markdown',
      content: topLines.join('\n'),
    });
  }

  // Actionable high-impression / zero-click SEO opportunities (excluding active cooldown pages)
  if (actionableOpportunities.length > 0) {
    elements.push({ tag: 'hr' });
    const cooldownNote = cooldownUrls.size > 0 ? `（已跳过 ${cooldownUrls.size} 篇观察冷静期页面）` : '';
    const oppLines = [`**高曝光低点击待优化 Top 3**${cooldownNote}`];
    actionableOpportunities.forEach((opp, idx) => {
      const localeTag = opp.localeShort ? `[${escapeMd(opp.localeShort)}] ` : '';
      const label = escapeMd(truncate(opp.title, 32));
      const titlePart = opp.url ? `[${label}](${opp.url})` : `《${label}》`;
      const posStr = typeof opp.position === 'number' ? `第 ${opp.position} 位` : '-';
      oppLines.push(`${idx + 1}. ${localeTag}${titlePart} — 曝光 **${fmtNum(opp.impressions)}** · ${posStr} · 0 点击`);
    });
    elements.push({
      tag: 'markdown',
      content: oppLines.join('\n'),
    });
  }

  // Bing top queries
  if (bingQueries.length > 0) {
    elements.push({ tag: 'hr' });
    const bingLines = ['**Bing 热门搜索词（Top 5）**'];
    bingQueries.forEach(q => {
      const term = truncate(String(q.query || '').replace(/`/g, "'"), 44);
      const posStr = typeof q.avgPosition === 'number' ? `第 ${q.avgPosition} 位` : '-';
      bingLines.push(`• \`${term}\` — ${fmtNum(q.clicks)} 点击 / ${fmtNum(q.impressions)} 曝光 / ${posStr}`);
    });
    elements.push({
      tag: 'markdown',
      content: bingLines.join('\n'),
    });
  }

  // Todos, ecosystem PRs, Habr moderation & milestone gates (consolidated, non-spammy)
  const todoLines = [];
  const eco = data?.ecosystem || {};
  const prs = Array.isArray(eco.awesomePrs) ? eco.awesomePrs : [];
  if (prs.length > 0) {
    const highlights = [];
    const quietOpen = [];
    for (const pr of prs) {
      if (pr.merged || pr.state === 'merged') {
        highlights.push(`🎉 [${escapeMd(pr.id)}](${pr.url}) 已合并`);
      } else if (pr.state === 'closed') {
        highlights.push(`⚠️ [${escapeMd(pr.id)}](${pr.url}) 已关闭（${pr.totalDiscussion || 0} 评）`);
      } else if ((pr.totalDiscussion || 0) > 0) {
        highlights.push(`💬 [${escapeMd(pr.id)}](${pr.url}) 有 ${pr.totalDiscussion} 条评审讨论`);
      } else {
        quietOpen.push(`[${escapeMd(pr.id)}](${pr.url})`);
      }
    }
    if (highlights.length > 0) {
      todoLines.push(`• **Awesome PR 动态**：${highlights.join(' ｜ ')}`);
    }
    if (quietOpen.length > 0) {
      todoLines.push(`• **Awesome PR 待审**：${quietOpen.join(' · ')}（暂无新评论）`);
    }
  }

  // Awesome list submission gate watch (e.g. hesreallyhim/awesome-claude-code)
  const watchLists = Array.isArray(eco.awesomeWatchLists) ? eco.awesomeWatchLists : [];
  if (watchLists.length > 0) {
    const restrictedItems = [];
    const unknownItems = [];
    for (const wl of watchLists) {
      if (!wl || typeof wl !== 'object') continue;
      const label = String(wl.id || wl.listLabel || (wl.owner && wl.repo ? `${wl.owner}/${wl.repo}` : '')).trim();
      if (!label) continue;
      const safeRepoUrl = isSafeHttpUrl(wl.url) ? wl.url.trim() : '';
      const rawSubmitUrl = wl.submitUrl || (wl.owner && wl.repo ? `https://github.com/${wl.owner}/${wl.repo}/issues/new/choose` : safeRepoUrl);
      const safeSubmitUrl = isSafeHttpUrl(rawSubmitUrl) ? rawSubmitUrl.trim() : '';
      const repoLabel = safeRepoUrl ? `[${escapeMd(label)}](${safeRepoUrl})` : escapeMd(label);

      if (wl.status === 'open') {
        const kitHint = wl.kit ? `（可提交 ${escapeMd(wl.kit)}）` : '';
        const actionPart = safeSubmitUrl ? ` → [立即投稿](${safeSubmitUrl})` : '';
        todoLines.push(`• 🎉 **Awesome 投稿已解封**：${escapeMd(label)} 已开放外部提交${kitHint}${actionPart}`);
      } else if (wl.status === 'restricted') {
        const expStr = formatWatchExpiresAt(wl.expiresAt);
        const expHint = expStr ? `暂限协作者（预计 ${escapeMd(expStr)} 解封）` : '暂限协作者（持续巡检中）';
        restrictedItems.push(`${repoLabel} ${expHint}`);
      } else {
        unknownItems.push(`${repoLabel} 状态暂不可用（待下次巡检）`);
      }
    }
    if (restrictedItems.length > 0) {
      todoLines.push(`• 🔒 **Awesome 投稿门禁**：${restrictedItems.join(' ｜ ')}`);
    }
    if (unknownItems.length > 0) {
      todoLines.push(`• ⏳ **Awesome 投稿门禁**：${unknownItems.join(' ｜ ')}`);
    }
  }

  // Habr Sandbox moderation check
  const habrPlat = (data?.platforms || []).find(p => p.id === 'habr');
  const habrApproved = Boolean(eco.habrApproved || (habrPlat && habrPlat.published > 0));
  if (habrApproved) {
    todoLines.push(`• 🎉 **Habr 已过审上线（${habrPlat?.published || eco.habrPublishedCount || 1} 篇）**：请到 Habr 个人主页补挂 \`https://hippo0913.com/ru/\``);
  } else {
    const sbUrl = eco.habrSandboxUrl || 'https://habr.com/ru/sandbox/320162/';
    todoLines.push(`• **Habr 审核中**：[Sandbox #320162](${sbUrl})（过审后 RSS 自动亮灯提醒）`);
  }

  // Experiment cooldown maturities
  const observingByDue = new Map();
  for (const exp of experiments) {
    if (exp?.status !== 'observing' || !exp.cooldownUntil) continue;
    const list = observingByDue.get(exp.cooldownUntil) || [];
    list.push(exp);
    observingByDue.set(exp.cooldownUntil, list);
  }
  const sortedDueDates = Array.from(observingByDue.keys()).sort();
  for (const due of sortedDueDates) {
    const left = diffDaysYmd(due, today);
    const cnt = observingByDue.get(due).length;
    if (left !== null && left <= 0) {
      todoLines.push(`• 🔔 **实验冷静期已到期（${due}）**：${cnt} 篇观察页待自动复盘交卷`);
    } else if (left !== null && left <= 3) {
      todoLines.push(`• ⏳ **实验即将解封（${due}，剩 ${left} 天）**：${cnt} 篇观察页`);
    }
  }

  // Comment bug feedback closed-loop backlog
  const feedbackQueue = readJsonIfExists(FEEDBACK_QUEUE_PATH);
  if (feedbackQueue) {
    const fb = summarizeFeedbackQueue(feedbackQueue, today);
    if (fb.digestPendingCount > 0) {
      const parts = [];
      if (fb.open.length > 0) parts.push(`待自动修复 ${fb.open.length}`);
      if (fb.unlockedReady.length > 0) parts.push(`冷静期已解封 ${fb.unlockedReady.length}`);
      if (fb.needsReview.length > 0) parts.push(`需你拍板 ${fb.needsReview.length}`);
      if (fb.pendingFollowup.length > 0) parts.push(`待回访评论 ${fb.pendingFollowup.length}`);
      if (fb.waitingCooldown.length > 0) parts.push(`冷静期排队 ${fb.waitingCooldown.length}`);
      const headItem = fb.needsReview[0] || fb.open[0] || fb.unlockedReady[0] || fb.pendingFollowup[0] || fb.waitingCooldown[0];
      const headLabel = headItem
        ? (headItem.commentUrl
            ? `（[${escapeMd(truncate(headItem.summaryZh || headItem.articleTitle || headItem.id, 30))}](${headItem.commentUrl})）`
            : `（${escapeMd(truncate(headItem.summaryZh || headItem.id, 30))}）`)
        : '';
      todoLines.push(`• 🐛 **评论反馈闭环**：${parts.join(' · ')}${headLabel}`);
    }
  }

  // Milestone gates (show due/within 3 days prominently, or next upcoming gate compactly)
  let nextFutureGate = null;
  for (const gate of MILESTONE_GATES) {
    const left = diffDaysYmd(gate.date, today);
    if (left === null) continue;
    if (left <= 0 && left >= -7) {
      todoLines.push(`• 🔔 **里程碑已到期（${gate.date}）**：[${escapeMd(gate.title)}](${gate.url})`);
    } else if (left > 0 && left <= 3) {
      todoLines.push(`• ⏳ **里程碑倒计时 ${left} 天（${gate.date}）**：[${escapeMd(gate.title)}](${gate.url})`);
    } else if (left > 3 && !nextFutureGate) {
      nextFutureGate = { ...gate, left };
    }
  }
  const nextExpDue = sortedDueDates.find(d => (diffDaysYmd(d, today) ?? -1) > 3);
  const expHint = nextExpDue ? `下批实验解封 ${nextExpDue}（${observingByDue.get(nextExpDue).length} 篇）` : '';
  if (nextFutureGate) {
    todoLines.push(`• **下个节点**：${nextFutureGate.date}（${nextFutureGate.left} 天后）${escapeMd(truncate(nextFutureGate.title, 34))}${expHint ? ` ｜ ${expHint}` : ''}`);
  } else if (expHint) {
    todoLines.push(`• **下个节点**：${expHint}`);
  }

  if (todoLines.length > 0) {
    elements.push({ tag: 'hr' });
    elements.push({
      tag: 'markdown',
      content: `**待办与生态动态**\n${todoLines.join('\n')}`,
    });
  }

  // Action buttons
  elements.push({
    tag: 'action',
    actions: [
      {
        tag: 'button',
        text: { tag: 'plain_text', content: '打开实时看板' },
        type: 'primary',
        url: DASHBOARD_URL,
      },
      {
        tag: 'button',
        text: { tag: 'plain_text', content: '查看 Actions 日志' },
        type: 'default',
        url: buildActionsUrl(),
      },
    ],
  });

  // Footer note
  const commitNote =
    process.env.STATS_COMMITTED === 'true'
      ? '本次已自动提交数据并触发主站更新'
      : process.env.STATS_COMMITTED === 'false'
        ? '本次核心数据无变化，未产生新提交'
        : isDryRun
          ? '演练模式（未提交仓库）'
          : '由 GitHub Actions 自动推送';
  elements.push({
    tag: 'note',
    elements: [
      {
        tag: 'plain_text',
        content: `${commitNote} · 云端实采 GSC/GA4/Bing/Yandex/博客园/Dev.to/Qiita/Zenn/Velog/Habr/GitHub，知乎/掘金/iT邦幫忙自动刷新`,
      },
    ],
  });

  return {
    config: {
      wide_screen_mode: true,
      enable_forward: true,
    },
    header: {
      template,
      title: {
        tag: 'plain_text',
        content: title,
      },
    },
    elements,
  };
}

async function main() {
  const cliDryRun = process.argv.includes('--dry-run');
  const webhookUrl = (process.env.FEISHU_WEBHOOK_URL || '').trim();
  const webhookSecret = (process.env.FEISHU_WEBHOOK_SECRET || '').trim();

  if (!cliDryRun && !webhookUrl) {
    console.log('[feishu-notify] SKIP: FEISHU_WEBHOOK_URL is not configured.');
    return;
  }

  const data = readJsonIfExists(DATA_PATH);
  if (!data && process.env.WORKFLOW_FAILED !== 'true') {
    throw new Error(`Dashboard data file not found or invalid: ${DATA_PATH}`);
  }
  const cloudSummary = readJsonIfExists(process.env.CLOUD_SUMMARY_PATH);
  const card = buildCard(data || {}, cloudSummary);

  const payload = {
    msg_type: 'interactive',
    card,
  };

  if (webhookSecret) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    payload.timestamp = timestamp;
    payload.sign = signFeishu(timestamp, webhookSecret);
  }

  if (cliDryRun) {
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
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }

  if (!res.ok) {
    throw new Error(`Feishu webhook HTTP ${res.status}: ${text}`);
  }
  const code = body?.code ?? body?.StatusCode;
  if (code !== 0) {
    throw new Error(`Feishu webhook returned error (code=${code}): ${body?.msg || body?.StatusMessage || text}`);
  }

  console.log(`[feishu-notify] Sent Feishu daily stats card successfully (signed=${Boolean(webhookSecret)}, title="${card.header.title.content}")`);
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch(err => {
    console.error(`[feishu-notify] Fatal: ${err.message}`);
    process.exit(1);
  });
}
