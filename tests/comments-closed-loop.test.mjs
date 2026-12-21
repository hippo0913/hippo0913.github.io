import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getPostCooldownInfo,
  hasReachedThreadCap,
  isSelfOrBotAuthor,
  lintReplyText,
  makeCommentKey,
  makeThreadKey,
  recordThreadReply,
  summarizeFeedbackQueue,
} from '../tools/lib/comments-core.mjs';
import { buildCommentsCard } from '../tools/notify-feishu-comments.mjs';

test('comments-core: anti-AI-tone linter rejects flattery, bolding, exclamation spam, and robotic transitions', () => {
  const aiBad1 = lintReplyText('感谢详细留言和实践分享！我觉得你说得很有道理。');
  assert.equal(aiBad1.ok, false);
  assert.ok(aiBad1.issues.some((m) => m.includes('夸夸')));

  const aiBad2 = lintReplyText('正直なところ **8〜9 割は** 出力がズレたときに気づきます。一方で月1回は掃除です。');
  assert.equal(aiBad2.ok, false);
  assert.ok(aiBad2.issues.some((m) => m.includes('粗体')));
  assert.ok(aiBad2.issues.some((m) => m.includes('过渡')));

  const aiBad3 = lintReplyText('太棒了！收到！谢谢提醒！');
  assert.equal(aiBad3.ok, false);
  assert.ok(aiBad3.issues.some((m) => m.includes('感叹号')));

  const humanJa = lintReplyText(
    '@sandscale\n\n検証ありがとうございます。たしかに今の正規表現だと `-f` なしの `rm -r` / `rm -R` は通ってしまいますね。記事を直すタイミングで反映しておきます。'
  );
  assert.equal(humanJa.ok, true, humanJa.issues.join('; '));

  const humanZh = lintReplyText(
    '刚在 Ubuntu 24.04 实测了一下，确实会漏掉不带 -f 的 rm -r，顺手把文章里的正则补全了，谢谢提醒。'
  );
  assert.equal(humanZh.ok, true, humanZh.issues.join('; '));
});

test('comments-core: filters self/bot authors and enforces per-thread reply cap', () => {
  assert.equal(isSelfOrBotAuthor('qiita', 'ohe009528'), true);
  assert.equal(isSelfOrBotAuthor('github', 'hippo0913'), true);
  assert.equal(isSelfOrBotAuthor('github', 'dependabot[bot]'), true);
  assert.equal(isSelfOrBotAuthor('qiita', 'hc_terashima'), false);

  const state = { seen: {}, threadReplies: {} };
  const threadKeyA = makeThreadKey('qiita', 'item-1', 'Alice');
  const threadKeyB = makeThreadKey('qiita', 'item-1', 'Bob');
  assert.equal(threadKeyA, 'qiita:item-1:alice');
  assert.equal(makeThreadKey('qiita', 'item-1'), 'qiita:item-1');

  const t0 = Date.parse('2026-12-16T00:00:00Z');
  assert.equal(hasReachedThreadCap(state, threadKeyA, { maxPerWindow: 2, windowDays: 7, nowMs: t0 }), false);

  recordThreadReply(state, threadKeyA, makeCommentKey('qiita', 'item-1', 'c1'), '2026-12-15T01:00:00Z');
  recordThreadReply(state, threadKeyA, makeCommentKey('qiita', 'item-1', 'c2'), '2026-12-15T02:00:00Z');
  assert.equal(hasReachedThreadCap(state, threadKeyA, { maxPerWindow: 2, windowDays: 7, nowMs: t0 }), true);
  // A different reader on the same article must NOT be blocked by Alice's cap
  assert.equal(hasReachedThreadCap(state, threadKeyB, { maxPerWindow: 2, windowDays: 7, nowMs: t0 }), false);

  // After 8 days, window expires
  const tLater = Date.parse('2026-12-24T00:00:00Z');
  assert.equal(hasReachedThreadCap(state, threadKeyA, { maxPerWindow: 2, windowDays: 7, nowMs: tLater }), false);
});

test('comments-core: getPostCooldownInfo blocks ZH source when any locale of same slug is observing', () => {
  const experiments = [
    {
      slug: 'claude-code-hooks-guard-workflow',
      locale: 'en',
      filePath: 'source-en/_posts/ai-tools/claude-code-hooks-guard-workflow.md',
      status: 'observing',
      cooldownUntil: '2026-12-30',
    },
  ];
  const lockedZh = getPostCooldownInfo(
    'source/_posts/ai-tools/claude-code-hooks-guard-workflow.md',
    experiments,
    '2026-12-16'
  );
  assert.equal(lockedZh.locked, true);
  assert.equal(lockedZh.unlockDate, '2026-12-30');

  const unlockedOther = getPostCooldownInfo(
    'source/_posts/ai-tools/claude-code-pitfalls-common-mistakes.md',
    experiments,
    '2026-12-16'
  );
  assert.equal(unlockedOther.locked, false);
  assert.equal(unlockedOther.unlockDate, null);

  const afterDue = getPostCooldownInfo(
    'source/_posts/ai-tools/claude-code-hooks-guard-workflow.md',
    experiments,
    '2026-12-30'
  );
  assert.equal(afterDue.locked, false);
});

test('comments-core: summarizeFeedbackQueue separates locked cooldown from newly unlocked items', () => {
  const queue = {
    items: [
      { id: '1', status: 'open' },
      { id: '2', status: 'waiting_cooldown', unlockDate: '2026-12-30' },
      { id: '3', status: 'waiting_cooldown', unlockDate: '2026-12-16' },
      { id: '4', status: 'needs_review' },
      { id: '5', status: 'fixed_pending_followup' },
      { id: '6', status: 'closed' },
    ],
    pendingBrowserReplies: [
      { commentKey: 'devto:1:a', status: 'pending' },
      { commentKey: 'devto:1:b', status: 'replied' },
    ],
  };
  const s = summarizeFeedbackQueue(queue, '2026-12-16');
  assert.equal(s.open.length, 1);
  assert.equal(s.waitingCooldown.length, 1);
  assert.equal(s.unlockedReady.length, 1);
  assert.equal(s.needsReview.length, 1);
  assert.equal(s.pendingFollowup.length, 1);
  assert.equal(s.closed.length, 1);
  assert.equal(s.pendingBrowserReplies.length, 1);
  assert.equal(s.actionableCount, 3);
  assert.equal(s.digestPendingCount, 5);
});

test('notify-feishu-comments: buildCommentsCard sets header color by severity', () => {
  const cardOk = buildCommentsCard({
    source: 'cloud',
    handled: [
      {
        platform: 'qiita',
        articleTitle: 'CLAUDE.md 7 Antipatterns',
        author: 'hc_terashima',
        commentUrl: 'https://qiita.com/example',
        category: 'discussion',
        commentZh: '询问发现过时规则的时机',
        replyZh: '大部分在输出跑偏时当场发现并删除',
      },
    ],
  });
  assert.equal(cardOk.header.template, 'green');

  const cardReview = buildCommentsCard({
    source: 'cloud',
    handled: [
      {
        platform: 'github',
        articleTitle: 'ubuntu-dev-workstation-kit #1',
        author: 'alice',
        commentUrl: 'https://github.com/hippo0913/ubuntu-dev-workstation-kit/issues/1',
        category: 'needs_review',
        commentZh: '报告某脚本在 Ubuntu 22.04 报错',
        bugAction: '需你拍板是否修改工具仓脚本',
      },
    ],
  });
  assert.equal(cardReview.header.template, 'orange');
});
