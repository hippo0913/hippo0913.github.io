#!/usr/bin/env node
/**
 * Node (cloud hippo-stock & workstation hippo-oem) OnFailure, Recovery & Watchdog Feishu alerter.
 *
 * Modes:
 *   1. OnFailure handler (invoked by systemd `OnFailure=hippo-blog-alert@%n.service`):
 *        node tools/notify-feishu-node-alert.mjs --unit <systemd-unit> [--role cloud|workstation] [--dry-run]
 *   2. OnSuccess recovery handler (invoked by systemd `OnSuccess=hippo-blog-recovered@%n.service`):
 *        node tools/notify-feishu-node-alert.mjs --recovered --unit <systemd-unit> [--role cloud|workstation] [--dry-run]
 *      Silent (zero network calls) unless the unit previously recorded an unresolved failure alert.
 *   3. Periodic node health watchdog (silent when healthy, red card on issue, green card on recovery):
 *        node tools/notify-feishu-node-alert.mjs --watchdog [--dry-run]
 *
 * Features:
 *   - Built-in cooldown & active-alert state file under ~/.local/state/hippo-blog/ to prevent
 *     alert storms and send a single green recovery card once a failed service succeeds again.
 *   - Supports Feishu Webhook (`FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET`) with
 *     automatic fallback to Feishu App private card (`feishu-common.mjs`).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadSecretFromEnvOrFile } from './lib/post-adapter.mjs';

const STATE_DIR = path.join(os.homedir(), '.local', 'state', 'hippo-blog');
const COOLDOWN_FILE = process.env.HIPPO_NODE_ALERT_STATE_FILE || path.join(STATE_DIR, 'node-alert-cooldown.json');
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_TASK_LOG_DIR = path.join(REPO_ROOT, 'republish', 'automation', 'logs');
const SAME_ERROR_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const UNIT_COOLDOWN_MS = 15 * 60 * 1000;
const DISK_WARN_PCT = 85;
const REQUIRED_ACTIVE_UNITS = [
  'hippo-blog-feishu-bot.service',
  'antigravity-cli-daemon.service',
  'hippo-blog-scheduler.timer',
  'hippo-blog-translate.timer',
  'hippo-blog-optimize.timer',
];

export function formatCstTime(ms = Date.now()) {
  const date = new Date(Number.isFinite(ms) ? ms : Date.now());
  return (
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date) + ' CST'
  );
}

function nowCst() {
  return formatCstTime(Date.now());
}

export function formatDuration(durationMs) {
  const safeMs = Math.max(0, Number(durationMs) || 0);
  const totalMinutes = Math.floor(safeMs / 60_000);
  if (totalMinutes < 1) return '不足 1 分钟';
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) parts.push(`${days} 天`);
  if (hours > 0) parts.push(`${hours} 小时`);
  if (minutes > 0 && days === 0) parts.push(`${minutes} 分钟`);
  return `约 ${parts.join(' ')}`;
}

export function extractFailureSummary(tailText) {
  const lines = String(tailText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';
  const errorPattern = /\b(ERROR|FATAL|Error|Exception|FAILED|Failed)\b|失败|异常/;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (errorPattern.test(lines[i])) {
      return lines[i].slice(0, 200);
    }
  }
  return lines[lines.length - 1].slice(0, 200);
}

export function markActiveAlert(stateMap, key, meta = {}, nowMs = Date.now()) {
  if (!stateMap.activeAlerts || typeof stateMap.activeAlerts !== 'object' || Array.isArray(stateMap.activeAlerts)) {
    stateMap.activeAlerts = {};
  }
  const existing = stateMap.activeAlerts[key];
  stateMap.activeAlerts[key] = {
    ...(existing || {}),
    ...meta,
    firstAlertAt: Number(existing?.firstAlertAt) || nowMs,
    lastAlertAt: nowMs,
    alertCount: (Number(existing?.alertCount) || 0) + 1,
  };
  return stateMap.activeAlerts[key];
}

export function clearActiveAlert(stateMap, key, cooldownPrefixes = []) {
  const active = stateMap?.activeAlerts?.[key] || null;
  if (stateMap?.activeAlerts && Object.prototype.hasOwnProperty.call(stateMap.activeAlerts, key)) {
    delete stateMap.activeAlerts[key];
  }
  for (const prefix of cooldownPrefixes) {
    if (!prefix) continue;
    for (const k of Object.keys(stateMap || {})) {
      if (k === 'activeAlerts') continue;
      if (k === prefix || k.startsWith(prefix)) {
        delete stateMap[k];
      }
    }
  }
  return active;
}

function signFeishu(timestamp, secret) {
  return crypto.createHmac('sha256', `${timestamp}\n${secret}`).digest('base64');
}

export function shouldSuppressAlert(cooldownMap, key, cooldownMs, nowMs = Date.now()) {
  const last = Number(cooldownMap?.[key] || 0);
  return last > 0 && nowMs - last < cooldownMs;
}

export function evaluateNodeHealth({ unitStates = {}, proxyReachable = true, diskUsedPct = 0, diskWarnPct = DISK_WARN_PCT }) {
  const issues = [];
  for (const [unit, state] of Object.entries(unitStates)) {
    if (state !== 'active') {
      issues.push(`服务异常：\`${unit}\` 当前状态为 \`${state || 'unknown'}\``);
    }
  }
  if (!proxyReachable) {
    issues.push('代理异常：`127.0.0.1:7890`（sing-box）不可连接，云端 `agy` 任务将超时');
  }
  if (Number.isFinite(diskUsedPct) && diskUsedPct >= diskWarnPct) {
    issues.push(`磁盘告警：根分区 \`/\` 使用率已达 **${diskUsedPct}%**（阈值 ${diskWarnPct}%）`);
  }
  return issues;
}

function readCooldownMap() {
  try {
    if (fs.existsSync(COOLDOWN_FILE)) {
      return JSON.parse(fs.readFileSync(COOLDOWN_FILE, 'utf8'));
    }
  } catch {
    // ignore corrupt cooldown state
  }
  return {};
}

function writeCooldownMap(map) {
  fs.mkdirSync(path.dirname(COOLDOWN_FILE), { recursive: true });
  fs.writeFileSync(COOLDOWN_FILE, JSON.stringify(map, null, 2) + '\n', 'utf8');
}

function checkUnitActive(unit) {
  try {
    return execFileSync('systemctl', ['--user', 'is-active', unit], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    }).trim();
  } catch (err) {
    return String(err?.stdout || err?.stderr || 'inactive').trim().split(/\r?\n/)[0] || 'inactive';
  }
}

function checkTcpPort(host, port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host, port });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('error', () => finish(false));
    sock.once('timeout', () => finish(false));
  });
}

function getRootDiskUsedPct() {
  try {
    const out = execFileSync('df', ['-P', '/'], { encoding: 'utf8', timeout: 5000 });
    const lines = out.trim().split(/\r?\n/);
    if (lines.length < 2) return 0;
    const cols = lines[1].trim().split(/\s+/);
    const pct = parseInt(String(cols[4] || '0').replace('%', ''), 10);
    return Number.isFinite(pct) ? pct : 0;
  } catch {
    return 0;
  }
}

export function readTaskLogTail(unit, logDir = DEFAULT_TASK_LOG_DIR, lines = 20, maxAgeMs = 30 * 60 * 1000, nowMs = Date.now()) {
  const m = String(unit || '').match(/^hippo-blog-([a-z0-9-]+)\.service$/i);
  if (!m) return null;
  const task = m[1];
  try {
    if (!fs.existsSync(logDir)) return null;
    const prefix = `${task}-`;
    const candidates = fs
      .readdirSync(logDir)
      .filter((name) => name.startsWith(prefix) && name.endsWith('.log'))
      .map((name) => {
        const full = path.join(logDir, name);
        const st = fs.statSync(full);
        return { name, full, mtimeMs: st.mtimeMs };
      })
      .filter((item) => !maxAgeMs || nowMs - item.mtimeMs <= maxAgeMs)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    if (candidates.length === 0) return null;
    const latest = candidates[0];
    const content = fs.readFileSync(latest.full, 'utf8').trim();
    if (!content) return null;
    const tail = content.split(/\r?\n/).slice(-lines).join('\n').slice(-1500);
    return { file: latest.name, tail };
  } catch {
    return null;
  }
}

export function hasRecentSelfReportedFeishuAlert(tailText) {
  const text = String(tailText || '');
  return (
    /"mode"\s*:\s*"failure"/.test(text) &&
    /"feishu"\s*:\s*\{[\s\S]*?"ok"\s*:\s*true/.test(text)
  );
}

export function buildFailureSignature(unit, tailText) {
  const normalized = String(tailText || '')
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?/g, '<TS>')
    .replace(/\b[0-9a-f]{7,40}\b/gi, '<HEX>')
    .replace(/\[\d+\]/g, '[<PID>]')
    .replace(/\s+/g, ' ')
    .trim();
  return crypto.createHash('sha256').update(`${unit}\n${normalized}`).digest('hex').slice(0, 12);
}

function readJournalTail(unit, lines = 12) {
  try {
    const out = execFileSync('journalctl', ['--user', '-u', unit, '-n', String(lines), '--no-pager', '-o', 'short-iso'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    }).trim();
    return out.slice(-1500);
  } catch {
    return '(unable to read journalctl)';
  }
}

function buildAlertCard(title, markdownBody, role = 'cloud') {
  const note =
    role === 'workstation'
      ? '仅在本机工作站服务失败时即时触发，恢复后会补发绿色恢复通知，正常运行不打扰。'
      : '仅在云端节点异常或服务失败时即时触发，恢复后会补发绿色恢复通知，正常运行不打扰。';
  return {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template: 'red',
      title: { tag: 'plain_text', content: title },
    },
    elements: [
      { tag: 'markdown', content: markdownBody },
      { tag: 'hr' },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: note,
          },
        ],
      },
    ],
  };
}

export function buildRecoveryCard(title, markdownBody) {
  return {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template: 'green',
      title: { tag: 'plain_text', content: title },
    },
    elements: [
      { tag: 'markdown', content: markdownBody },
      { tag: 'hr' },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: '该服务先前触发过异常告警，现已恢复正常；后续正常运行将保持静默。',
          },
        ],
      },
    ],
  };
}

export function buildUnitRecoveryCard({ unit, role = 'cloud', host = os.hostname(), activeAlert = {}, nowMs = Date.now() }) {
  const roleLabel = role === 'workstation' ? '本机工作站' : '云端节点';
  const titlePrefix = role === 'workstation' ? '✅ 本机博客服务已恢复' : '✅ 云端博客服务已恢复';
  const firstAlertAt = Number(activeAlert?.firstAlertAt) || 0;
  const lines = [
    `**恢复时间**：${formatCstTime(nowMs)}`,
    `**${roleLabel}**：\`${host}\``,
    `**恢复服务**：\`${unit}\``,
  ];
  if (firstAlertAt > 0) {
    lines.push(`**首次告警**：${formatCstTime(firstAlertAt)}`);
    lines.push(`**故障持续**：${formatDuration(nowMs - firstAlertAt)}`);
  }
  if (activeAlert?.summary) {
    lines.push('', `**先前报错摘要**：\`${activeAlert.summary}\``);
  }
  return buildRecoveryCard(`${titlePrefix} · ${unit}`, lines.join('\n'));
}

export function buildWatchdogRecoveryCard({ host = os.hostname(), diskUsedPct = 0, activeAlert = {}, nowMs = Date.now() }) {
  const firstAlertAt = Number(activeAlert?.firstAlertAt) || 0;
  const lines = [
    `**恢复时间**：${formatCstTime(nowMs)}`,
    `**云端节点**：\`${host}\`（根分区已用 ${diskUsedPct}%，代理与核心服务均正常）`,
  ];
  if (firstAlertAt > 0) {
    lines.push(`**首次告警**：${formatCstTime(firstAlertAt)}`);
    lines.push(`**故障持续**：${formatDuration(nowMs - firstAlertAt)}`);
  }
  if (Array.isArray(activeAlert?.issues) && activeAlert.issues.length > 0) {
    lines.push('', '**已解除的异常项**：', ...activeAlert.issues.map((i) => `- ${i}`));
  }
  return buildRecoveryCard(`✅ 云端节点健康巡检已恢复 · ${host}`, lines.join('\n'));
}

async function deliverFeishuCard(card, dryRun) {
  const webhookUrl = loadSecretFromEnvOrFile('FEISHU_WEBHOOK_URL');
  const webhookSecret = loadSecretFromEnvOrFile('FEISHU_WEBHOOK_SECRET');

  if (dryRun) {
    console.log(JSON.stringify({ mode: webhookUrl ? 'webhook' : 'app-fallback', card }, null, 2));
    return;
  }

  if (webhookUrl) {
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
    console.log('[node-alert] Sent Feishu webhook card.');
    return;
  }

  // Fallback to Feishu App direct card via feishu-common.mjs
  const { createFeishuClient, getEffectiveOwnerOpenId, sendFeishuCard } = await import('./feishu-common.mjs');
  const openId = getEffectiveOwnerOpenId();
  if (!openId) {
    throw new Error('Neither FEISHU_WEBHOOK_URL nor Feishu owner openId is configured.');
  }
  const client = createFeishuClient();
  await sendFeishuCard(client, openId, card, 'open_id');
  console.log('[node-alert] Sent Feishu app direct card.');
}

async function runUnitFailureMode(unit, dryRun, role = 'cloud') {
  const taskLog = readTaskLogTail(unit);
  const cooldownMap = readCooldownMap();
  const unitKey = `unit:${role}:${unit}`;
  if (!dryRun && taskLog && hasRecentSelfReportedFeishuAlert(taskLog.tail)) {
    markActiveAlert(cooldownMap, unitKey, {
      role,
      unit,
      summary: extractFailureSummary(taskLog.tail),
    });
    writeCooldownMap(cooldownMap);
    console.log(
      `[node-alert] ${unit} already delivered a Feishu failure card in ${taskLog.file}; recorded active alert and skipped duplicate OnFailure card.`
    );
    return;
  }
  const tail = taskLog ? taskLog.tail : readJournalTail(unit, 12);
  const logLabel = taskLog ? `**任务日志片段（\`${taskLog.file}\`）**` : '**最近日志片段**';
  const summary = extractFailureSummary(tail);

  const sigKey = `sig:${role}:${unit}:${buildFailureSignature(unit, tail)}`;
  if (
    !dryRun &&
    (shouldSuppressAlert(cooldownMap, sigKey, SAME_ERROR_COOLDOWN_MS) ||
      shouldSuppressAlert(cooldownMap, unitKey, UNIT_COOLDOWN_MS))
  ) {
    if (!cooldownMap.activeAlerts?.[unitKey]) {
      markActiveAlert(cooldownMap, unitKey, { role, unit, summary });
      writeCooldownMap(cooldownMap);
    }
    console.log(`[node-alert] Cooldown active for ${unit}; skipping duplicate alert.`);
    return;
  }

  const host = os.hostname();
  const roleLabel = role === 'workstation' ? '本机工作站' : '云端节点';
  const titlePrefix = role === 'workstation' ? '🚨 本机博客服务异常' : '🚨 云端博客服务异常';
  const body = [
    `**告警时间**：${nowCst()}`,
    `**${roleLabel}**：\`${host}\``,
    `**失败服务**：\`${unit}\``,
    '',
    `${logLabel}：`,
    '```',
    tail || '(empty)',
    '```',
  ].join('\n');

  const card = buildAlertCard(`${titlePrefix} · ${unit}`, body, role);
  await deliverFeishuCard(card, dryRun);
  if (!dryRun) {
    const now = Date.now();
    cooldownMap[unitKey] = now;
    cooldownMap[sigKey] = now;
    markActiveAlert(cooldownMap, unitKey, { role, unit, summary }, now);
    writeCooldownMap(cooldownMap);
  }
}

async function runUnitRecoveryMode(unit, dryRun, role = 'cloud') {
  const cooldownMap = readCooldownMap();
  const unitKey = `unit:${role}:${unit}`;
  const activeAlert = cooldownMap.activeAlerts?.[unitKey];
  if (!activeAlert) {
    if (dryRun) {
      console.log(JSON.stringify({ recovered: false, reason: 'no_active_alert', role, unit }, null, 2));
    }
    return;
  }

  const card = buildUnitRecoveryCard({
    unit,
    role,
    host: os.hostname(),
    activeAlert,
    nowMs: Date.now(),
  });
  await deliverFeishuCard(card, dryRun);
  if (!dryRun) {
    clearActiveAlert(cooldownMap, unitKey, [unitKey, `sig:${role}:${unit}:`]);
    writeCooldownMap(cooldownMap);
    console.log(`[node-alert] Cleared active alert after recovery for ${unit}.`);
  }
}

async function pingExternalHeartbeat(dryRun) {
  const pingUrl = loadSecretFromEnvOrFile('HEARTBEAT_PING_URL', '');
  if (!pingUrl) return false;
  if (dryRun) {
    console.log('[node-alert] Dry-run: would ping HEARTBEAT_PING_URL.');
    return true;
  }
  try {
    const res = await fetch(pingUrl, { method: 'GET', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      console.warn(`[node-alert] External heartbeat HTTP ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[node-alert] External heartbeat error: ${err?.message || err}`);
    return false;
  }
}

async function runWatchdogMode(dryRun) {
  const unitStates = {};
  for (const unit of REQUIRED_ACTIVE_UNITS) {
    unitStates[unit] = checkUnitActive(unit);
  }
  const proxyReachable = await checkTcpPort('127.0.0.1', 7890, 3000);
  const diskUsedPct = getRootDiskUsedPct();
  const issues = evaluateNodeHealth({ unitStates, proxyReachable, diskUsedPct });
  const cooldownMap = readCooldownMap();
  const host = os.hostname();

  if (issues.length === 0) {
    let stateDirty = false;
    const activeWatchdog = cooldownMap.activeAlerts?.watchdog;
    if (activeWatchdog) {
      const card = buildWatchdogRecoveryCard({
        host,
        diskUsedPct,
        activeAlert: activeWatchdog,
        nowMs: Date.now(),
      });
      await deliverFeishuCard(card, dryRun);
      if (!dryRun) {
        clearActiveAlert(cooldownMap, 'watchdog', ['watchdog:']);
        stateDirty = true;
      }
    }

    // Long-running services (e.g. hippo-blog-feishu-bot.service) do not emit systemd OnSuccess on restart;
    // send their recovery card here once watchdog confirms they are back to active.
    for (const unit of REQUIRED_ACTIVE_UNITS) {
      if (!unit.endsWith('.service') || unitStates[unit] !== 'active') continue;
      const unitKey = `unit:cloud:${unit}`;
      const activeUnit = cooldownMap.activeAlerts?.[unitKey];
      if (!activeUnit) continue;
      const card = buildUnitRecoveryCard({
        unit,
        role: 'cloud',
        host,
        activeAlert: activeUnit,
        nowMs: Date.now(),
      });
      await deliverFeishuCard(card, dryRun);
      if (!dryRun) {
        clearActiveAlert(cooldownMap, unitKey, [unitKey, `sig:cloud:${unit}:`]);
        stateDirty = true;
      }
    }

    if (stateDirty && !dryRun) {
      writeCooldownMap(cooldownMap);
    }

    const pinged = await pingExternalHeartbeat(dryRun);
    if (dryRun) {
      console.log(
        JSON.stringify({ ok: true, host, diskUsedPct, proxyReachable, unitStates, heartbeatPinged: pinged }, null, 2)
      );
    }
    return;
  }

  const key = `watchdog:${issues.join('|')}`;
  if (!dryRun && shouldSuppressAlert(cooldownMap, key, 6 * 60 * 60 * 1000)) {
    if (!cooldownMap.activeAlerts?.watchdog) {
      markActiveAlert(cooldownMap, 'watchdog', { issues });
      writeCooldownMap(cooldownMap);
    }
    console.log('[node-alert] Watchdog cooldown active; skipping duplicate alert.');
    return;
  }

  const body = [
    `**巡检时间**：${nowCst()}`,
    `**云端节点**：\`${host}\`（根分区已用 ${diskUsedPct}%）`,
    '',
    ...issues.map((i) => `- ${i}`),
  ].join('\n');

  const card = buildAlertCard(`🚨 云端节点健康巡检异常 · ${host}`, body, 'cloud');
  await deliverFeishuCard(card, dryRun);
  if (!dryRun) {
    const now = Date.now();
    cooldownMap[key] = now;
    markActiveAlert(cooldownMap, 'watchdog', { issues }, now);
    writeCooldownMap(cooldownMap);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const watchdog = args.includes('--watchdog');
  const recovered = args.includes('--recovered');
  const unitIdx = args.indexOf('--unit');
  const unit = unitIdx !== -1 ? args[unitIdx + 1] : '';
  const roleIdx = args.indexOf('--role');
  const role = roleIdx !== -1 && args[roleIdx + 1] === 'workstation' ? 'workstation' : 'cloud';

  if (unit && recovered) {
    await runUnitRecoveryMode(unit, dryRun, role);
  } else if (unit) {
    await runUnitFailureMode(unit, dryRun, role);
  } else if (watchdog) {
    await runWatchdogMode(dryRun);
  } else {
    console.error(
      'Usage: node tools/notify-feishu-node-alert.mjs ([--recovered] --unit <name> [--role cloud|workstation] | --watchdog) [--dry-run]'
    );
    process.exit(2);
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((err) => {
    console.error(`[node-alert] Fatal: ${err?.message || err}`);
    process.exit(1);
  });
}
