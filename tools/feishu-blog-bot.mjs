#!/usr/bin/env node
/**
 * Hippo Blog Feishu Bidirectional Long-Connection Bot
 * - Connects to Feishu Open Platform via official WebSocket (no public IP needed)
 * - Auto-binds first private message sender as sole owner (or respects FEISHU_BLOG_OWNER_OPEN_ID)
 * - Fast local answers for stats / experiments / status; delegates open-ended chat & ops tasks to local `agy`
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { collectWorkflowStatus } from './cloud-scheduler.mjs';
import { resolveRepoLockPath } from './lib/schedules.mjs';
import { STATS_BRANCH_CDN_URL, STATS_BRANCH_RAW_URL } from './lib/stats-branch.mjs';
import {
  CLOUD_OPS_UNITS,
  WORKSTATION_OPS_UNITS,
  findOpsDbPath,
  pickNewestStatsPayload,
  formatOpsHealthReport,
} from './lib/ops-health.mjs';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const DATA_JSON = path.join(REPO, 'source/stats/data.json');
const EXP_JSON = path.join(REPO, 'tools/optimization-experiments.json');
const LIVE_STATS_URLS = [
  STATS_BRANCH_RAW_URL,
  STATS_BRANCH_CDN_URL,
  'https://hippo0913.com/stats/data.json',
];
const AGY_BIN = process.env.AGY_BIN || path.join(os.homedir(), '.local/bin/agy');
const AGY_PROXY_URL = (process.env.AGY_PROXY_URL || '').trim();
const REPO_LOCK_FILE = resolveRepoLockPath();
const ALLOW_TOFU_BIND = process.env.FEISHU_ALLOW_TOFU_BIND === '1';
export const SEEN_MSG_MAX = 500;
const MAX_HISTORY_TURNS = 6;
const AGY_TIMEOUT_MS = 18 * 60 * 1000;

const seenMessageIds = new Set();
const chatHistory = [];
let activeQueue = Promise.resolve();
let pendingCount = 0;
let feishuCommonPromise = null;

function loadFeishuCommon() {
  if (!feishuCommonPromise) {
    feishuCommonPromise = import('./feishu-common.mjs');
  }
  return feishuCommonPromise;
}

function log(level, msg, extra = '') {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [${level}] ${msg}${extra ? ' ' + extra : ''}`);
}

export function rememberMessage(id, store = seenMessageIds, maxSize = SEEN_MSG_MAX) {
  if (!id || typeof id !== 'string') return false;
  if (store.has(id)) return true;
  if (maxSize <= 0) return false;
  store.add(id);
  while (store.size > maxSize) {
    const first = store.values().next().value;
    store.delete(first);
  }
  return false;
}

export function resetSeenMessages() {
  seenMessageIds.clear();
}

export function extractTextContent(message) {
  if (!message?.content || typeof message.content !== 'string') return '';
  try {
    const parsed = JSON.parse(message.content);
    let text = '';
    if (message.message_type === 'text' && typeof parsed?.text === 'string') {
      text = parsed.text;
    } else if (message.message_type === 'post' && Array.isArray(parsed?.content)) {
      text = parsed.content
        .flat()
        .map((node) => (node && typeof node.text === 'string' ? node.text : ''))
        .join(' ');
    }
    return text.replace(/@_user_\d+/g, '').trim();
  } catch {
    return '';
  }
}

export function parseBotCommand(text) {
  const normalized = typeof text === 'string' ? text.trim() : '';
  if (!normalized) return null;
  if (/^(帮助|help|\?|？|菜单|指令)$/i.test(normalized)) return 'help';
  if (/^(绑定|我是谁)$/i.test(normalized)) return 'whoami';
  if (/^(数据|统计|概览|看板|今天数据|最新数据)$/i.test(normalized)) return 'stats';
  if (/^(实验|台账|周报|优化进度)$/i.test(normalized)) return 'experiments';
  if (/^(状态|定时任务|服务状态)$/i.test(normalized)) return 'status';
  if (/^(\/?ops|运维|巡检|健康|运维巡检)$/i.test(normalized)) return 'ops';
  return null;
}

export function isTofuGreeting(text) {
  const normalized = typeof text === 'string' ? text.trim() : '';
  return /^(绑定|你好|hi|hello|start|在吗)$/i.test(normalized);
}

export function evaluateSenderAuthorization({
  openId = '',
  chatId = '',
  chatType = 'p2p',
  ownerOpenId = '',
  allowTofuBind = false,
  text = '',
  currentOwnerState = null,
} = {}) {
  const normalizedOpenId = typeof openId === 'string' ? openId.trim() : '';
  const normalizedOwnerId = typeof ownerOpenId === 'string' ? ownerOpenId.trim() : '';
  const normalizedChatId = typeof chatId === 'string' ? chatId : '';
  const normalizedChatType = chatType || 'p2p';

  if (!normalizedOwnerId) {
    if (!allowTofuBind) {
      return {
        allowed: false,
        action: 'reject_unconfigured',
        reply: '机器人尚未配置主人身份（FEISHU_BLOG_OWNER_OPEN_ID），请联系管理员在服务端显式配置后再使用。',
      };
    }
    if (!normalizedOpenId) {
      return {
        allowed: false,
        action: 'reject_missing_open_id',
        reply: '抱歉，无法识别发送者身份，我只响应博客主人的指令。',
      };
    }
    if (normalizedChatType !== 'p2p') {
      return {
        allowed: false,
        action: 'reject_group_tofu',
        reply: '请先私聊我发一句「绑定」，锁定你的主人身份后再在群里使用。',
      };
    }
    return {
      allowed: true,
      action: isTofuGreeting(text) ? 'bind_and_greet' : 'bind_and_continue',
      ownerOpenId: normalizedOpenId,
      shouldWriteOwnerState: true,
      nextOwnerState: { openId: normalizedOpenId, chatId: normalizedChatId },
    };
  }

  if (!normalizedOpenId || normalizedOpenId !== normalizedOwnerId) {
    return {
      allowed: false,
      action: normalizedOpenId ? 'reject_unauthorized' : 'reject_missing_open_id',
      reply: '抱歉，我只响应博客主人的指令。',
    };
  }

  const shouldRefreshChat =
    normalizedChatType === 'p2p' &&
    (!currentOwnerState || currentOwnerState.chatId !== normalizedChatId);
  return {
    allowed: true,
    action: 'authorized',
    ownerOpenId: normalizedOwnerId,
    shouldWriteOwnerState: shouldRefreshChat,
    nextOwnerState: shouldRefreshChat
      ? { openId: normalizedOpenId, chatId: normalizedChatId, boundAt: currentOwnerState?.boundAt }
      : null,
  };
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

async function fetchLatestStatsJson() {
  const local = readJsonSafe(DATA_JSON);
  const results = await Promise.allSettled(
    LIVE_STATS_URLS.map(async (url) => {
      const res = await fetch(`${url}?t=${Date.now()}`, {
        headers: { 'User-Agent': 'hippo0913-feishu-bot' },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return null;
      return await res.json();
    })
  );
  const candidates = results
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);
  if (local) candidates.push(local);
  return pickNewestStatsPayload(candidates);
}

export async function formatStatsSummary(statsData) {
  const data = statsData === undefined ? await fetchLatestStatsJson() : statsData;
  if (!data?.overview) {
    return '还没读到最新的统计数据文件，可以先等今晚 23:13 自动刷新。';
  }
  const ov = data.overview;
  const bv = ov.breakdownViews || {};
  const lines = [
    `📊 小河马博客最新数据（更新于 ${data.updatedAt || '未知'}）`,
    `• 全网总阅读：${ov.totalViews ?? 0}（知乎 ${bv.zhihu ?? 0} / 掘金 ${bv.juejin ?? 0} / 主站 ${bv.blog ?? 0}）`,
    `• 全网总曝光：${ov.totalImpressions ?? 0}（Google ${ov.breakdownImpressions?.gsc ?? 0} / 掘金 ${ov.breakdownImpressions?.juejin ?? 0}）`,
    `• 收藏与互动：${ov.totalInteractions ?? 0}（收藏 ${ov.breakdownInteractions?.collects ?? 0} / 点赞 ${ov.breakdownInteractions?.likes ?? 0}）`,
    `• Google 收录与搜索：${ov.gscIndexed ?? 0} 页已收录，点击 ${ov.gscClicks ?? 0} 次，平均第 ${ov.gscAvgPosition ?? '-'} 名`,
    `• ${(data.platforms || []).length || 9} 平台累计同步：${ov.totalPublishedAcrossPlatforms ?? 0} 篇`,
  ];
  const topInsight = Array.isArray(data.insights) && data.insights.length > 0 ? data.insights[data.insights.length - 1] : '';
  if (topInsight) {
    lines.push('', `💡 运营洞察：${topInsight}`);
  }
  lines.push('', '完整图表看板：https://hippo0913.com/stats/');
  return lines.join('\n');
}

export function formatExperimentsSummary(ledgerData) {
  const ledger = ledgerData === undefined ? readJsonSafe(EXP_JSON) : ledgerData;
  if (!ledger) {
    return '实验台账还没初始化，等首期优化跑完这里就会有完整记录。';
  }
  const exps = Array.isArray(ledger.experiments) ? ledger.experiments : [];
  const posts = Array.isArray(ledger.autoPosts) ? ledger.autoPosts : [];
  const observing = exps.filter((e) => e.status === 'observing');
  const won = exps.filter((e) => e.status === 'won');
  const reverted = exps.filter((e) => e.status === 'reverted');

  const lines = [
    `🧪 后台运营与实验台账（共 ${exps.length} 项存量实验 · ${posts.length} 篇自动新文）`,
    `• 观察中：${observing.length} 篇 ｜ 已生效：${won.length} 篇 ｜ 已回滚：${reverted.length} 篇`,
  ];
  if (observing.length > 0) {
    lines.push('', '正在 21 天观察期的文章：');
    for (const item of observing.slice(0, 6)) {
      const b = item.baseline || {};
      lines.push(`- ${item.title || item.slug}（${item.locale}）：改前第 ${b.position ?? '-'} 名 / ${b.impressions ?? 0} 曝光 / ${b.clicks ?? 0} 点击，${item.cooldownUntil} 交卷`);
    }
  }
  if (posts.length > 0) {
    lines.push('', '最近自动发布的实测新文：');
    for (const p of posts.slice(0, 3)) {
      const pubDate = p.publishedAt || p.date || '-';
      lines.push(`- ${p.title}（${pubDate}，审稿 ${p.reviewScore ?? '-'} 分）${p.url ? '\n  ' + p.url : ''}`);
    }
  }
  lines.push('', '看板详情：https://hippo0913.com/stats/');
  return lines.join('\n');
}

async function formatTimerStatus() {
  const isCloudSchedulerHost = fs.existsSync(
    path.join(os.homedir(), '.config/systemd/user/hippo-blog-scheduler.timer')
  );
  const units = isCloudSchedulerHost
    ? [
        ['hippo-blog-scheduler.timer', '云端 5 路准点调度器'],
        ['hippo-blog-feishu-bot.service', '飞书长连接机器人（24×7）'],
        ['hippo-blog-translate.timer', '8 语种云端增量翻译'],
        ['hippo-blog-optimize.timer', '每周云端双轨运营'],
      ]
    : [
        ['hippo-blog-stats.timer', '每日数据采集'],
        ['hippo-blog-optimize.timer', '每周双轨运营'],
        ['hippo-blog-republish.timer', '知乎掘金分发'],
        ['hippo-blog-velog.timer', '韩语 Velog 分发'],
        ['hippo-blog-ithome.timer', '繁中 iT邦幫忙分发'],
        ['hippo-blog-translate.timer', '8 语种增量翻译'],
        ['hippo-blog-cloud-sync.timer', '云端 5 路任务守卫'],
        ['hippo-blog-feishu-bot.service', '飞书长连接机器人'],
      ];
  const hostTag = isCloudSchedulerHost ? `云端节点 ${os.hostname()}` : `本机 ${os.hostname()}`;
  const lines = [`⚙️ 博客后台服务状态（${hostTag}）：`];
  for (const [unit, label] of units) {
    try {
      const { stdout } = await execFileAsync('systemctl', ['--user', 'is-active', unit], { timeout: 3000 });
      const st = stdout.trim();
      lines.push(`• ${label}：${st === 'active' ? '运行中 ✅' : st}`);
    } catch (err) {
      const st = (err.stdout || '').trim() || '未启用';
      lines.push(`• ${label}：${st}`);
    }
  }

  try {
    const { rows } = await collectWorkflowStatus();
    lines.push('', '☁️ 今日云端工作流执行进度：');
    for (const { wf, dueSlots, todayActive, todayFailures } of rows) {
      const icon = todayFailures.length > 0 ? '⚠️' : todayActive.length >= dueSlots.length ? '✅' : '⏳';
      const failNote = todayFailures.length ? `（失败 ${todayFailures.length}）` : '';
      lines.push(`• ${icon} ${wf.label}：${todayActive.length}/${dueSlots.length} 到点（全天 ${wf.slots.length} 槽）${failNote}`);
    }
  } catch (err) {
    lines.push('', `☁️ 云端工作流状态暂不可读：${err?.message || err}`);
  }
  return lines.join('\n');
}

async function formatOpsHealth() {
  const isCloud = fs.existsSync(
    path.join(os.homedir(), '.config/systemd/user/hippo-blog-scheduler.timer')
  );
  const units = isCloud ? CLOUD_OPS_UNITS : WORKSTATION_OPS_UNITS;

  const unitStatuses = [];
  for (const [unit, label] of units) {
    try {
      const { stdout } = await execFileAsync('systemctl', ['--user', 'is-active', unit], { timeout: 3000 });
      unitStatuses.push({ unit, label, state: stdout.trim() || 'unknown' });
    } catch (err) {
      unitStatuses.push({ unit, label, state: (err.stdout || '').trim() || 'inactive' });
    }
  }

  let failedUnits = [];
  try {
    const { stdout } = await execFileAsync(
      'systemctl',
      ['--user', 'list-units', '--state=failed', '--plain', '--no-legend'],
      { timeout: 3000 }
    );
    failedUnits = stdout
      .split('\n')
      .map((line) => line.trim().split(/\s+/)[0])
      .filter((name) => name && name.startsWith('hippo-blog-'));
  } catch {
    // Ignore when systemd user bus is unavailable
  }

  let gitHead = '';
  try {
    const { stdout } = await execFileAsync('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD'], { timeout: 3000 });
    gitHead = stdout.trim();
  } catch {}

  const statsData = await fetchLatestStatsJson();

  let workflowRows = null;
  let workflowError = '';
  try {
    const wf = await collectWorkflowStatus();
    workflowRows = wf.rows;
  } catch (err) {
    workflowError = err?.message || String(err);
  }

  let dbStats = null;
  const dbPath = findOpsDbPath(REPO);
  if (dbPath) {
    try {
      const { stdout } = await execFileAsync(
        'python3',
        [path.join(REPO, 'tools/ops_db.py'), '--db', dbPath, 'stats'],
        { timeout: 5000 }
      );
      dbStats = JSON.parse(stdout);
    } catch {}
  }

  return formatOpsHealthReport({
    hostname: os.hostname(),
    isCloud,
    gitHead,
    unitStatuses,
    failedUnits,
    statsData,
    workflowRows,
    workflowError,
    dbStats,
  });
}

export function formatHelp() {
  return [
    '👋 你好，我是小河马博客运营官，随时可以在这里跟我聊博客的事：',
    '',
    '【秒回快捷指令】',
    '• 发「数据」或「看板」：看最新全网阅读、曝光和头号机会',
    '• 发「实验」或「台账」：看正在观察期的旧文优化和自动新文',
    '• 发「状态」：看后台自动化服务与今日工作流进度',
    '• 发「/ops」或「巡检」：一键运维健康体检（服务、failed 单元、stats-data 新鲜度、队列账本）',
    '',
    '【直接用大白话吩咐我干活】',
    '• “帮我看看这周哪篇文章最值得改，为什么？”',
    '• “把 02-agy-cli 的标题改得更短一点并上线”',
    '• “下周帮我优先写一篇关于 xxx 的实测文章”',
    '• “把 exp-20261209-01 这个实验提前退回原版”',
    '',
    '每周定时运营跑完后，我也会主动给你推一张自然语言周报卡片。',
  ].join('\n');
}

function runAgyPrompt(userMessage) {
  return new Promise((resolve, reject) => {
    const historyBlock = chatHistory.length
      ? chatHistory
          .slice(-MAX_HISTORY_TURNS * 2)
          .map((m) => `${m.role === 'user' ? '用户' : '你'}: ${m.text}`)
          .join('\n')
      : '（无）';

    const prompt = [
      '你是「Hippo · 博客运营官」，正在通过飞书私聊直接回复博客主人（尹延）。',
      '沟通铁律：',
      '1. 全程说人话，像靠谱的真人运营搭档一样自然简洁，禁用“多维赋能/抓手/矩阵化”等 AI 腔和黑话；',
      '2. 回答数据或现状必须先读取仓库最新文件（如 source/stats/data.json、tools/optimization-experiments.json），绝不凭记忆编造；',
      '3. 如果主人让你修改博客文章、标题、摘要或回滚实验，必须严格遵守 AGENTS.md 与 5 道机械门禁（lint:content --strict / verify_translation / build 等），改完确认无误再推送并给出可点击线上链接；',
      '4. 回复不要太长，手机飞书上 15~30 秒能看完，重点用简洁分段和清单表达，不要输出多余思考过程。',
      '',
      '【最近对话上下文】',
      historyBlock,
      '',
      '【主人刚才在飞书发的消息】',
      userMessage,
    ].join('\n');

    // Acquire shared repo flock so Feishu bot edits never race translate/optimize/scheduler
    fs.mkdirSync(path.dirname(REPO_LOCK_FILE), { recursive: true });
    const agyEnv = { ...process.env, HOME: os.homedir(), AGY_NO_NOTIFY: '1' };
    if (AGY_PROXY_URL) {
      agyEnv.http_proxy = AGY_PROXY_URL;
      agyEnv.https_proxy = AGY_PROXY_URL;
      agyEnv.HTTP_PROXY = AGY_PROXY_URL;
      agyEnv.HTTPS_PROXY = AGY_PROXY_URL;
      agyEnv.all_proxy = AGY_PROXY_URL.replace(/^http:\/\//i, 'socks5://');
      agyEnv.no_proxy = '127.0.0.1,localhost,::1,open.feishu.cn,feishu.cn,api.github.com,hippo0913.com';
    }
    const child = spawn(
      'flock',
      [
        '-w',
        '1800',
        REPO_LOCK_FILE,
        AGY_BIN,
        '--dangerously-skip-permissions',
        '--project',
        'hippo0913-github-io',
        '--print-timeout',
        '15m',
        `--print=${prompt}`,
      ],
      {
        cwd: REPO,
        detached: true,
        env: agyEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let killEscalationTimer = null;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        child.kill('SIGTERM');
      }
      killEscalationTimer = setTimeout(() => {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }, 5000);
    }, AGY_TIMEOUT_MS);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      if (killEscalationTimer) clearTimeout(killEscalationTimer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (killEscalationTimer) clearTimeout(killEscalationTimer);
      if (timedOut) {
        reject(new Error('处理时间超过 18 分钟，已自动中止子进程组，请稍后再试或到电脑终端查看。'));
        return;
      }
      const reply = stdout.trim();
      if (code === 0 && reply) {
        resolve(reply);
      } else {
        const errHint = (stderr || reply || `exit code ${code}`).trim().slice(-400);
        reject(new Error(`后台执行没跑通（退出码 ${code}）：${errHint}`));
      }
    });
  });
}

export async function handleIncomingMessage(client, data, deps = {}) {
  const message = data?.message;
  const sender = data?.sender;
  if (!message || !sender) return;
  if (sender.sender_type && sender.sender_type !== 'user') return;

  const seenStore = deps.seenStore ?? seenMessageIds;
  const seenMaxSize = deps.seenMaxSize ?? SEEN_MSG_MAX;
  const messageId = message.message_id;
  if (rememberMessage(messageId, seenStore, seenMaxSize)) return;

  const openId = sender.sender_id?.open_id || '';
  const chatId = message.chat_id || '';
  const chatType = message.chat_type || 'p2p';
  const text = extractTextContent(message);

  if (!text) return;
  const logFn = deps.log ?? log;
  logFn('INFO', `Received ${chatType} msg from ${openId.slice(0, 12)}...: ${text.slice(0, 80)}`);

  const needsCommon =
    !deps.getEffectiveOwnerOpenId ||
    !deps.readOwnerState ||
    !deps.writeOwnerState ||
    !deps.replyFeishuText ||
    !deps.addFeishuReaction;
  const common = needsCommon ? await loadFeishuCommon() : null;

  const getOwnerOpenId = deps.getEffectiveOwnerOpenId ?? common.getEffectiveOwnerOpenId;
  const readOwner = deps.readOwnerState ?? common.readOwnerState;
  const writeOwner = deps.writeOwnerState ?? common.writeOwnerState;
  const replyText = deps.replyFeishuText ?? common.replyFeishuText;
  const addReaction = deps.addFeishuReaction ?? common.addFeishuReaction;
  const allowTofuBind = deps.allowTofuBind ?? ALLOW_TOFU_BIND;

  // Owner binding & strict authorization check (TOFU disabled by default in production)
  const existingOwnerOpenId = getOwnerOpenId();
  const currentOwnerState = existingOwnerOpenId && openId === existingOwnerOpenId ? readOwner() : null;
  const auth = evaluateSenderAuthorization({
    openId,
    chatId,
    chatType,
    ownerOpenId: existingOwnerOpenId,
    allowTofuBind,
    text,
    currentOwnerState,
  });

  if (!auth.allowed) {
    if (auth.action === 'reject_unconfigured') {
      logFn(
        'WARN',
        `Rejected sender ${openId} because FEISHU_BLOG_OWNER_OPEN_ID is not configured and FEISHU_ALLOW_TOFU_BIND!=1`
      );
    } else if (auth.action === 'reject_unauthorized' || auth.action === 'reject_missing_open_id') {
      logFn('WARN', `Rejected unauthorized sender ${openId}`);
    }
    await replyText(client, messageId, auth.reply);
    return;
  }

  const ownerOpenId = auth.ownerOpenId;
  if (auth.shouldWriteOwnerState && auth.nextOwnerState) {
    writeOwner(auth.nextOwnerState);
    if (auth.action === 'bind_and_greet' || auth.action === 'bind_and_continue') {
      logFn('INFO', `Bound owner open_id=${openId}`);
    }
  }

  if (auth.action === 'bind_and_greet') {
    await addReaction(client, messageId, 'OK');
    await replyText(
      client,
      messageId,
      '✅ 已锁定你为唯一主人！以后我会每周主动把博客运营周报发到这里，平时你也可以直接在这里问我数据或让我改文章。\n\n' +
        (deps.formatHelp ?? formatHelp)()
    );
    return;
  }

  await addReaction(client, messageId, 'OK');

  // Fast local commands
  const command = parseBotCommand(text);
  if (command === 'help') {
    await replyText(client, messageId, (deps.formatHelp ?? formatHelp)());
    return;
  }
  if (command === 'whoami') {
    await replyText(
      client,
      messageId,
      `✅ 你已绑定为唯一主人（${ownerOpenId.slice(0, 10)}...），每周周报会直接推到这个窗口。`
    );
    return;
  }
  if (command === 'stats') {
    await replyText(client, messageId, await (deps.formatStatsSummary ?? formatStatsSummary)());
    return;
  }
  if (command === 'experiments') {
    await replyText(client, messageId, (deps.formatExperimentsSummary ?? formatExperimentsSummary)());
    return;
  }
  if (command === 'status') {
    await replyText(client, messageId, await (deps.formatTimerStatus ?? formatTimerStatus)());
    return;
  }
  if (command === 'ops') {
    await replyText(client, messageId, await (deps.formatOpsHealth ?? formatOpsHealth)());
    return;
  }

  const hasAgyBin = deps.agyBinExists ? deps.agyBinExists() : fs.existsSync(AGY_BIN);
  if (!hasAgyBin) {
    await replyText(
      client,
      messageId,
      '当前云端机器人尚未安装 agy CLI，暂只支持秒回快捷指令（发「数据 / 实验 / 状态 / 帮助」）。等后续在云服务器装好 agy 后即可直接对话改文。'
    );
    return;
  }

  // Open-ended chat / blog operation via local agy (serialized queue)
  pendingCount += 1;
  const waitHint =
    pendingCount > 1
      ? `收到，前面还有 ${pendingCount - 1} 条任务在跑，排到你立刻处理…`
      : '收到，我去翻一下博客最新数据和仓库，马上回你…';
  await replyText(client, messageId, waitHint);

  const runPrompt = deps.runAgyPrompt ?? runAgyPrompt;
  activeQueue = activeQueue
    .then(async () => {
      try {
        const reply = await runPrompt(text);
        chatHistory.push({ role: 'user', text });
        chatHistory.push({ role: 'assistant', text: reply.slice(0, 1200) });
        while (chatHistory.length > MAX_HISTORY_TURNS * 2) chatHistory.shift();

        const safeReply = reply.length > 3500 ? reply.slice(0, 3450) + '\n\n（内容较长已截断，完整记录可在终端或看板查看）' : reply;
        await replyText(client, messageId, safeReply);
      } catch (err) {
        logFn('ERROR', 'agy task failed:', err.message);
        try {
          await replyText(client, messageId, `这次没处理成功：${err.message}`);
        } catch (replyErr) {
          logFn('ERROR', 'failed to reply error message:', replyErr.message);
        }
      } finally {
        pendingCount = Math.max(0, pendingCount - 1);
      }
    })
    .catch((err) => {
      logFn('ERROR', 'queue error:', err.message);
    });
}

async function main() {
  const [Lark, { getFeishuConfig, createFeishuClient }] = await Promise.all([
    import('@larksuiteoapi/node-sdk'),
    loadFeishuCommon(),
  ]);
  const { appId, appSecret } = getFeishuConfig();
  if (!appId || !appSecret) {
    console.error('Missing FEISHU_BLOG_APP_ID / FEISHU_BLOG_APP_SECRET in ~/.env.secrets');
    process.exit(1);
  }

  const client = createFeishuClient();
  const dispatcher = new Lark.EventDispatcher({}).register({
    'im.message.receive_v1': async (data) => {
      handleIncomingMessage(client, data).catch((err) => {
        log('ERROR', 'handleIncomingMessage error:', err.message);
      });
    },
  });

  const wsClient = new Lark.WSClient({
    appId,
    appSecret,
    domain: Lark.Domain.Feishu,
    loggerLevel: Lark.LoggerLevel.info,
    onError: (err) => {
      log('ERROR', 'Feishu WSClient terminal error, exiting for systemd restart:', err?.message || String(err));
      process.exit(1);
    },
  });

  log('INFO', `Starting Feishu WSClient for app ${appId}...`);
  await wsClient.start({ eventDispatcher: dispatcher });
  log('INFO', 'Feishu WSClient connected and listening for im.message.receive_v1');
}

const IS_MAIN =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (IS_MAIN) {
  if (process.argv.includes('--print-ops')) {
    formatOpsHealth()
      .then((report) => {
        console.log(report);
        process.exit(0);
      })
      .catch((err) => {
        console.error('Failed to generate /ops report:', err?.stack || err?.message || err);
        process.exit(1);
      });
  } else {
    main().catch((err) => {
      log('ERROR', 'Fatal startup error:', err?.stack || err?.message || String(err));
      process.exit(1);
    });
  }
}
