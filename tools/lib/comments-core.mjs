/**
 * Core pure helpers for cross-platform comment monitoring, anti-AI-tone
 * reply linting, thread rate-limiting, SEO cooldown checks, and bug feedback
 * queue summarization.
 */

const SELF_AUTHORS = {
  qiita: new Set(['ohe009528', 'hippo0913']),
  giscus: new Set(['hippo0913']),
  github: new Set(['hippo0913']),
  devto: new Set(['hippo0913', 'ohe009528']),
  zhihu: new Set(['hippo0913', '小河马']),
  juejin: new Set(['hippo0913', '小河马']),
  velog: new Set(['hippo0913']),
  ithome: new Set(['hippo0913']),
  cnblogs: new Set(['hippo0913']),
  zenn: new Set(['hippo0913']),
};

const BOT_AUTHOR_RE = /(\[bot\]$|^dependabot$|^renovate$|^github-actions$|^codecov$|^vercel$)/i;

const AI_FLATTERY_OPENERS = [
  /^(@[\w-]+\s*)?(感谢(你的?|您的?)?(详细|宝贵|精彩|深入)(留言|评论|反馈|分享)|非常感谢(你的?|您的?)?(详细|宝贵|深入))/i,
  /^(@[\w-]+\s*)?(詳しいコメント|詳細なフィードバック|素晴らしい(ご指摘|コメント|共有)|大変参考になるコメント)/,
  /^(@[\w-]+\s*)?(thank you so much for (your )?(thoughtful|detailed|insightful|valuable) (comment|feedback))/i,
];

const AI_ROBOTIC_PATTERNS = [
  /(总而言之|综上所述|值得注意的是|由此可见|毫无疑问|不可否认)/,
  /(另一方面[，,]|一方面.*另一方面)/,
  /(一方で|総じて言うと|結論から申し上げますと|非常に示唆に富む)/,
  /(in conclusion,|it is worth noting that|on the other hand,.*on the one hand)/i,
];

export function makeCommentKey(platform, threadId, commentId) {
  return `${String(platform || '').toLowerCase()}:${String(threadId || '')}:${String(commentId || '')}`;
}

export function makeThreadKey(platform, threadId, author = '') {
  const base = `${String(platform || '').toLowerCase()}:${String(threadId || '')}`;
  const cleanAuthor = String(author || '').trim().toLowerCase();
  return cleanAuthor ? `${base}:${cleanAuthor}` : base;
}

export function isSelfOrBotAuthor(platform, author) {
  const clean = String(author || '').trim().toLowerCase();
  if (!clean) return true;
  if (BOT_AUTHOR_RE.test(clean)) return true;
  const selfSet = SELF_AUTHORS[String(platform || '').toLowerCase()];
  if (selfSet && selfSet.has(clean)) return true;
  return false;
}

export function hasReachedThreadCap(
  state,
  threadKey,
  { maxPerWindow = 2, windowDays = 7, nowMs = Date.now() } = {}
) {
  const list = state?.threadReplies?.[threadKey];
  if (!Array.isArray(list) || list.length === 0) return false;
  const cutoff = nowMs - windowDays * 86_400_000;
  const recent = list.filter((ts) => {
    const parsed = Date.parse(String(ts || ''));
    return Number.isFinite(parsed) && parsed >= cutoff;
  });
  return recent.length >= maxPerWindow;
}

export function recordThreadReply(state, threadKey, commentKey, nowIso = new Date().toISOString()) {
  if (!state.seen || typeof state.seen !== 'object') state.seen = {};
  if (!state.threadReplies || typeof state.threadReplies !== 'object') state.threadReplies = {};
  state.seen[commentKey] = {
    handledAt: nowIso,
    replied: true,
  };
  const arr = Array.isArray(state.threadReplies[threadKey]) ? state.threadReplies[threadKey] : [];
  arr.push(nowIso);
  // Keep last 10 timestamps per thread
  state.threadReplies[threadKey] = arr.slice(-10);
  state.updatedAt = nowIso;
  return state;
}

export function lintReplyText(text) {
  const issues = [];
  const raw = String(text || '').trim();
  if (!raw) {
    return { ok: false, issues: ['回复内容为空'] };
  }
  if (raw.length < 8) {
    issues.push('回复过短（少于 8 字符）');
  }
  if (raw.length > 900) {
    issues.push(`回复过长（${raw.length} > 900 字符），请精简为 2~4 句真人短评`);
  }
  if (/\*\*[^*]+\*\*/.test(raw)) {
    issues.push('禁止在评论回复中使用 Markdown 粗体（**...**），避免 AI 排版腔');
  }
  const bangCount = (raw.match(/[!！]/g) || []).length;
  if (bangCount >= 2) {
    issues.push(`感叹号过多（${bangCount} 个），真人技术回复最多 0~1 个`);
  }
  for (const re of AI_FLATTERY_OPENERS) {
    if (re.test(raw)) {
      issues.push('命中 AI 夸夸开场白，请删掉客套话直接回应问题');
      break;
    }
  }
  for (const re of AI_ROBOTIC_PATTERNS) {
    if (re.test(raw)) {
      issues.push('命中 AI 书面过渡套话（如“总而言之 / 另一方面 / 一方で”），请改用口语短句');
      break;
    }
  }
  return { ok: issues.length === 0, issues };
}

export function extractSlugFromPath(filePath) {
  const clean = String(filePath || '').replace(/\\/g, '/').trim();
  if (!clean) return '';
  const base = clean.split('/').pop() || '';
  return base.replace(/\.md$/i, '');
}

export function getPostCooldownInfo(targetFile, experiments = [], todayYmd = '') {
  const today = todayYmd || new Date().toISOString().slice(0, 10);
  const normTarget = String(targetFile || '').replace(/\\/g, '/').trim();
  const targetSlug = extractSlugFromPath(normTarget);
  const isZhSource = normTarget.startsWith('source/_posts/');

  let latestUnlock = null;
  for (const exp of Array.isArray(experiments) ? experiments : []) {
    if (!exp || exp.status !== 'observing' || !exp.cooldownUntil) continue;
    if (String(exp.cooldownUntil) <= today) continue;
    const expPath = String(exp.filePath || '').replace(/\\/g, '/').trim();
    const expSlug = String(exp.slug || extractSlugFromPath(expPath));
    const exactMatch = normTarget && expPath && normTarget === expPath;
    // Editing ZH source triggers multi-locale sync, so lock if ANY locale of same slug is observing
    const crossLocaleMatch = isZhSource && targetSlug && expSlug && targetSlug === expSlug;
    if (exactMatch || crossLocaleMatch) {
      if (!latestUnlock || String(exp.cooldownUntil) > latestUnlock) {
        latestUnlock = String(exp.cooldownUntil);
      }
    }
  }

  return {
    locked: Boolean(latestUnlock),
    unlockDate: latestUnlock,
  };
}

export function summarizeFeedbackQueue(queue, todayYmd = '') {
  const today = todayYmd || new Date().toISOString().slice(0, 10);
  const items = Array.isArray(queue?.items) ? queue.items : [];
  const pendingBrowserReplies = Array.isArray(queue?.pendingBrowserReplies)
    ? queue.pendingBrowserReplies.filter((r) => r && r.status !== 'replied' && r.status !== 'skipped')
    : [];

  const open = [];
  const waitingCooldown = [];
  const unlockedReady = [];
  const needsReview = [];
  const pendingFollowup = [];
  const closed = [];

  for (const item of items) {
    if (!item || !item.status) continue;
    if (item.status === 'open') {
      open.push(item);
    } else if (item.status === 'waiting_cooldown') {
      if (item.unlockDate && String(item.unlockDate) <= today) {
        unlockedReady.push(item);
      } else {
        waitingCooldown.push(item);
      }
    } else if (item.status === 'needs_review') {
      needsReview.push(item);
    } else if (item.status === 'fixed_pending_followup') {
      pendingFollowup.push(item);
    } else if (item.status === 'closed' || item.status === 'dismissed_not_bug') {
      closed.push(item);
    }
  }

  return {
    open,
    waitingCooldown,
    unlockedReady,
    needsReview,
    pendingFollowup,
    closed,
    pendingBrowserReplies,
    actionableCount: open.length + unlockedReady.length + pendingFollowup.length,
    digestPendingCount:
      open.length + waitingCooldown.length + unlockedReady.length + needsReview.length + pendingFollowup.length,
  };
}
