import crypto from 'node:crypto';

export const DEFAULT_REPO = 'hippo0913/hippo0913.github.io';
export const DEFAULT_BASE = 'master';

export const PR_KINDS = {
  translate: {
    label: 'auto-translate',
    labelColor: '0e8a16',
    labelDesc: 'Automated 8-locale translation PR (auto-merges when pr-gate passes)',
    autoMerge: true,
    defaultTitlePrefix: 'feat(i18n): 云端自动增量翻译',
  },
  optimize: {
    label: 'auto-optimize',
    labelColor: '1d76db',
    labelDesc: 'Automated SEO/content optimization PR (requires human approval)',
    autoMerge: false,
    defaultTitlePrefix: 'chore(ops): 每周自动内容优化与新文提案',
  },
};

export function buildPrMetadata({ kind, branch, title, body, commitsSummary = '' }) {
  const cfg = PR_KINDS[kind];
  if (!cfg) {
    throw new Error(`Unsupported PR kind: ${kind} (expected translate|optimize)`);
  }
  const finalTitle = (title || `${cfg.defaultTitlePrefix} (${branch.replace(/^auto\//, '')})`).trim();
  const modeLine = cfg.autoMerge
    ? '> **合并策略**：`pr-gate.yml` 全量门禁通过后将自动 squash 合并并删除源分支。'
    : '> **合并策略**：本 PR 涉及正文修改/新文提案，门禁全绿后**不会自动合并**，请人工审阅后点击合并。';
  const sections = [
    modeLine,
    '',
    `- **来源分支**：\`${branch}\``,
    `- **任务类型**：\`${kind}\`（标签 \`${cfg.label}\`）`,
  ];
  if (body) sections.push('', body.trim());
  if (commitsSummary) sections.push('', '### 提交清单', '```text', commitsSummary.trim(), '```');
  return {
    title: finalTitle,
    body: sections.join('\n'),
    label: cfg.label,
    labelColor: cfg.labelColor,
    labelDesc: cfg.labelDesc,
    autoMerge: cfg.autoMerge,
  };
}

async function ghRequest(repo, token, endpoint, { method = 'GET', body } = {}, fetchImpl = fetch) {
  const url = endpoint.startsWith('http') ? endpoint : `https://api.github.com/repos/${repo}${endpoint}`;
  const res = await fetchImpl(url, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'hippo0913-auto-pr/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  if (!res.ok) {
    throw new Error(`GitHub API ${method} ${endpoint} failed (${res.status}): ${json?.message || text.slice(0, 200)}`);
  }
  return json;
}

export async function ensureLabel(repo, token, { label, labelColor, labelDesc }, fetchImpl = fetch) {
  try {
    await ghRequest(
      repo,
      token,
      '/labels',
      { method: 'POST', body: { name: label, color: labelColor, description: labelDesc } },
      fetchImpl,
    );
  } catch (err) {
    if (!String(err.message).includes('422')) throw err;
  }
}

export async function createOrUpdatePullRequest(
  { repo = DEFAULT_REPO, base = DEFAULT_BASE, branch, kind, title, body, commitsSummary, token },
  fetchImpl = fetch,
) {
  if (!token) throw new Error('Missing GitHub token (GH_BLOG_DISPATCH_TOKEN or GITHUB_TOKEN)');
  if (!branch || branch === base) throw new Error(`Invalid head branch for PR: ${branch}`);

  const meta = buildPrMetadata({ kind, branch, title, body, commitsSummary });
  const owner = repo.split('/')[0];
  const existing = await ghRequest(
    repo,
    token,
    `/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}&base=${encodeURIComponent(base)}`,
    {},
    fetchImpl,
  );

  let pr;
  let created = false;
  if (Array.isArray(existing) && existing.length > 0) {
    pr = await ghRequest(
      repo,
      token,
      `/pulls/${existing[0].number}`,
      { method: 'PATCH', body: { title: meta.title, body: meta.body } },
      fetchImpl,
    );
  } else {
    pr = await ghRequest(
      repo,
      token,
      '/pulls',
      { method: 'POST', body: { title: meta.title, head: branch, base, body: meta.body } },
      fetchImpl,
    );
    created = true;
  }

  await ensureLabel(repo, token, meta, fetchImpl);
  await ghRequest(repo, token, `/issues/${pr.number}/labels`, { method: 'POST', body: { labels: [meta.label] } }, fetchImpl);

  return {
    created,
    number: pr.number,
    url: pr.html_url,
    title: meta.title,
    label: meta.label,
    autoMerge: meta.autoMerge,
  };
}

export function buildPrFeishuCard(prInfo, { branch, commitsSummary = '' } = {}) {
  const isAuto = prInfo.autoMerge;
  const lines = [
    `**PR 标题**：${prInfo.title}`,
    `**分支**：\`${branch}\` → \`master\``,
    `**模式**：${isAuto ? '自动门禁通过后将自动合并' : '等待人工审阅确认合并（不会自动合入主干）'}`,
    `**链接**：[查看并审阅 PR #${prInfo.number}](${prInfo.url})`,
  ];
  if (commitsSummary) {
    lines.push('', '**包含提交**：', '```text', commitsSummary.trim().slice(0, 800), '```');
  }
  return {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template: isAuto ? 'green' : 'blue',
      title: {
        tag: 'plain_text',
        content: isAuto ? `🌐 云端翻译 PR #${prInfo.number} 已提交门禁` : `📝 运营优化 PR #${prInfo.number} 待审阅合并`,
      },
    },
    elements: [{ tag: 'markdown', content: lines.join('\n') }],
  };
}

export async function notifyFeishuWebhook(webhookUrl, webhookSecret, card, fetchImpl = fetch) {
  if (!webhookUrl) return false;
  const payload = { msg_type: 'interactive', card };
  if (webhookSecret) {
    const ts = String(Math.floor(Date.now() / 1000));
    payload.timestamp = ts;
    payload.sign = crypto.createHmac('sha256', `${ts}\n${webhookSecret}`).digest('base64');
  }
  const res = await fetchImpl(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}
