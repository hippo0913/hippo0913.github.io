import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEEN_MSG_MAX,
  rememberMessage,
  resetSeenMessages,
  extractTextContent,
  parseBotCommand,
  isTofuGreeting,
  evaluateSenderAuthorization,
  formatHelp,
  formatStatsSummary,
  formatExperimentsSummary,
  handleIncomingMessage,
} from '../tools/feishu-blog-bot.mjs';

test('feishu-blog-bot: rememberMessage deduplicates IDs and evicts oldest entries (FIFO)', () => {
  const store = new Set();

  assert.equal(rememberMessage('', store, 3), false);
  assert.equal(rememberMessage(null, store, 3), false);
  assert.equal(rememberMessage(undefined, store, 3), false);
  assert.equal(rememberMessage(12345, store, 3), false);
  assert.equal(store.size, 0);

  assert.equal(rememberMessage('om_1', store, 3), false);
  assert.equal(rememberMessage('om_1', store, 3), true);
  assert.equal(rememberMessage('om_2', store, 3), false);
  assert.equal(rememberMessage('om_3', store, 3), false);
  assert.equal(store.size, 3);

  // Inserting 4th item evicts om_1 while keeping om_2..om_4
  assert.equal(rememberMessage('om_4', store, 3), false);
  assert.equal(store.size, 3);
  assert.equal(rememberMessage('om_2', store, 3), true);
  assert.equal(rememberMessage('om_3', store, 3), true);
  assert.equal(rememberMessage('om_4', store, 3), true);
  assert.equal(rememberMessage('om_1', store, 3), false);

  // Non-positive capacity is a safe no-op
  const zeroStore = new Set();
  assert.equal(rememberMessage('om_x', zeroStore, 0), false);
  assert.equal(zeroStore.size, 0);
});

test('feishu-blog-bot: default seen store respects resetSeenMessages and exports SEEN_MSG_MAX', () => {
  assert.equal(SEEN_MSG_MAX, 500);
  resetSeenMessages();
  assert.equal(rememberMessage('om_default_1'), false);
  assert.equal(rememberMessage('om_default_1'), true);
  resetSeenMessages();
  assert.equal(rememberMessage('om_default_1'), false);
  resetSeenMessages();
});

test('feishu-blog-bot: extractTextContent parses text/post payloads, strips mentions, and ignores malformed input', () => {
  assert.equal(
    extractTextContent({
      message_type: 'text',
      content: JSON.stringify({ text: '  @_user_1  /ops  @_user_23 ' }),
    }),
    '/ops'
  );

  assert.equal(
    extractTextContent({
      message_type: 'post',
      content: JSON.stringify({
        title: 't',
        content: [
          [{ tag: 'at', text: '@_user_1' }, { tag: 'text', text: '今日数据' }],
          [{ tag: 'img', image_key: 'img_v2_1' }, null, { tag: 'text', text: '巡检' }],
        ],
      }),
    }),
    '今日数据   巡检'
  );

  assert.equal(extractTextContent(null), '');
  assert.equal(extractTextContent({ message_type: 'text', content: '{bad json' }), '');
  assert.equal(extractTextContent({ message_type: 'text', content: JSON.stringify({ text: 42 }) }), '');
  assert.equal(extractTextContent({ message_type: 'post', content: JSON.stringify({ content: 'not-array' }) }), '');
  assert.equal(extractTextContent({ message_type: 'image', content: JSON.stringify({ image_key: 'k' }) }), '');
  assert.equal(
    extractTextContent({ message_type: 'text', content: JSON.stringify({ text: '@_user_1   ' }) }),
    ''
  );
});

test('feishu-blog-bot: parseBotCommand recognizes all aliases and rejects open-ended or injected strings', () => {
  const expected = [
    ['帮助', 'help'],
    ['help', 'help'],
    ['HELP', 'help'],
    ['?', 'help'],
    ['？', 'help'],
    ['菜单', 'help'],
    ['指令', 'help'],
    ['  绑定  ', 'whoami'],
    ['我是谁', 'whoami'],
    ['数据', 'stats'],
    ['统计', 'stats'],
    ['概览', 'stats'],
    ['看板', 'stats'],
    ['今天数据', 'stats'],
    ['最新数据', 'stats'],
    ['实验', 'experiments'],
    ['台账', 'experiments'],
    ['周报', 'experiments'],
    ['优化进度', 'experiments'],
    ['状态', 'status'],
    ['定时任务', 'status'],
    ['服务状态', 'status'],
    ['ops', 'ops'],
    ['/ops', 'ops'],
    [' /OPS \n', 'ops'],
    ['运维', 'ops'],
    ['巡检', 'ops'],
    ['健康', 'ops'],
    ['运维巡检', 'ops'],
  ];
  for (const [input, cmd] of expected) {
    assert.equal(parseBotCommand(input), cmd, `input=${JSON.stringify(input)}`);
  }

  const nonCommands = [
    '',
    '   ',
    null,
    undefined,
    123,
    '/ops; rm -rf /',
    'help && id',
    '数据 2026',
    '帮我看看这周哪篇文章最值得改',
    '绑定一下',
    '//ops',
  ];
  for (const input of nonCommands) {
    assert.equal(parseBotCommand(input), null, `input=${JSON.stringify(input)}`);
  }

  assert.equal(isTofuGreeting('绑定'), true);
  assert.equal(isTofuGreeting('  HELLO '), true);
  assert.equal(isTofuGreeting('在吗'), true);
  assert.equal(isTofuGreeting('数据'), false);
  assert.equal(isTofuGreeting(null), false);
});

test('feishu-blog-bot: evaluateSenderAuthorization enforces owner allowlist and TOFU guardrails', () => {
  // 1. No owner configured & TOFU disabled (production default) -> reject
  const unconfigured = evaluateSenderAuthorization({
    openId: 'ou_anyone_001',
    chatId: 'oc_p2p_1',
    chatType: 'p2p',
    ownerOpenId: '',
    allowTofuBind: false,
    text: '绑定',
  });
  assert.equal(unconfigured.allowed, false);
  assert.equal(unconfigured.action, 'reject_unconfigured');
  assert.match(unconfigured.reply, /FEISHU_BLOG_OWNER_OPEN_ID/);

  // 2. TOFU enabled but missing openId -> reject (must never bind empty openId)
  const missingOpenIdTofu = evaluateSenderAuthorization({
    openId: '   ',
    chatId: 'oc_p2p_1',
    chatType: 'p2p',
    ownerOpenId: '',
    allowTofuBind: true,
    text: '绑定',
  });
  assert.equal(missingOpenIdTofu.allowed, false);
  assert.equal(missingOpenIdTofu.action, 'reject_missing_open_id');

  // 3. TOFU enabled in group chat -> reject until bound in p2p
  const groupTofu = evaluateSenderAuthorization({
    openId: 'ou_first_001',
    chatId: 'oc_group_1',
    chatType: 'group',
    ownerOpenId: '',
    allowTofuBind: true,
    text: '绑定',
  });
  assert.equal(groupTofu.allowed, false);
  assert.equal(groupTofu.action, 'reject_group_tofu');

  // 4. TOFU enabled in p2p with greeting -> bind_and_greet
  const p2pGreet = evaluateSenderAuthorization({
    openId: 'ou_first_001',
    chatId: 'oc_p2p_1',
    chatType: 'p2p',
    ownerOpenId: '',
    allowTofuBind: true,
    text: 'Hi',
  });
  assert.equal(p2pGreet.allowed, true);
  assert.equal(p2pGreet.action, 'bind_and_greet');
  assert.equal(p2pGreet.shouldWriteOwnerState, true);
  assert.deepEqual(p2pGreet.nextOwnerState, { openId: 'ou_first_001', chatId: 'oc_p2p_1' });

  // 5. TOFU enabled in p2p with direct command -> bind_and_continue
  const p2pDirect = evaluateSenderAuthorization({
    openId: 'ou_first_001',
    chatId: 'oc_p2p_1',
    chatType: 'p2p',
    ownerOpenId: '',
    allowTofuBind: true,
    text: '数据',
  });
  assert.equal(p2pDirect.allowed, true);
  assert.equal(p2pDirect.action, 'bind_and_continue');
  assert.equal(p2pDirect.shouldWriteOwnerState, true);

  // 6. Configured owner rejects intruder & missing openId
  const intruder = evaluateSenderAuthorization({
    openId: 'ou_intruder_999',
    chatId: 'oc_p2p_9',
    chatType: 'p2p',
    ownerOpenId: 'ou_owner_1234567890',
    allowTofuBind: false,
    text: '/ops',
  });
  assert.equal(intruder.allowed, false);
  assert.equal(intruder.action, 'reject_unauthorized');

  const missingWithOwner = evaluateSenderAuthorization({
    openId: '',
    chatId: 'oc_p2p_9',
    chatType: 'p2p',
    ownerOpenId: 'ou_owner_1234567890',
    allowTofuBind: false,
    text: '/ops',
  });
  assert.equal(missingWithOwner.allowed, false);
  assert.equal(missingWithOwner.action, 'reject_missing_open_id');

  // 7. Authorized owner in p2p refreshes chatId when changed, preserves boundAt
  const refresh = evaluateSenderAuthorization({
    openId: 'ou_owner_1234567890',
    chatId: 'oc_p2p_new',
    chatType: 'p2p',
    ownerOpenId: 'ou_owner_1234567890',
    currentOwnerState: { openId: 'ou_owner_1234567890', chatId: 'oc_p2p_old', boundAt: '2026-01-01T00:00:00Z' },
  });
  assert.equal(refresh.allowed, true);
  assert.equal(refresh.action, 'authorized');
  assert.equal(refresh.shouldWriteOwnerState, true);
  assert.deepEqual(refresh.nextOwnerState, {
    openId: 'ou_owner_1234567890',
    chatId: 'oc_p2p_new',
    boundAt: '2026-01-01T00:00:00Z',
  });

  // 8. Authorized owner in group chat does not overwrite p2p chatId
  const groupOk = evaluateSenderAuthorization({
    openId: 'ou_owner_1234567890',
    chatId: 'oc_group_2',
    chatType: 'group',
    ownerOpenId: 'ou_owner_1234567890',
    currentOwnerState: { openId: 'ou_owner_1234567890', chatId: 'oc_p2p_new', boundAt: '2026-01-01T00:00:00Z' },
  });
  assert.equal(groupOk.allowed, true);
  assert.equal(groupOk.shouldWriteOwnerState, false);
});

test('feishu-blog-bot: formatStatsSummary and formatExperimentsSummary render empty and populated states honestly', async () => {
  const emptyStats = await formatStatsSummary(null);
  assert.match(emptyStats, /还没读到最新的统计数据文件/);

  const populatedStats = await formatStatsSummary({
    updatedAt: '2026-12-20 11:13 CST',
    overview: {
      totalViews: 12345,
      breakdownViews: { zhihu: 5000, juejin: 4000, blog: 3345 },
      totalImpressions: 98765,
      breakdownImpressions: { gsc: 60000, juejin: 38765 },
      totalInteractions: 420,
      breakdownInteractions: { collects: 200, likes: 220 },
      gscIndexed: 88,
      gscClicks: 310,
      gscAvgPosition: 12.4,
      totalPublishedAcrossPlatforms: 240,
    },
    platforms: [{ id: 'blog' }, { id: 'zhihu' }],
    insights: ['第一条洞察', '最新洞察：长尾词 CTR 提升'],
  });
  assert.match(populatedStats, /全网总阅读：12345/);
  assert.match(populatedStats, /2 平台累计同步：240 篇/);
  assert.match(populatedStats, /最新洞察：长尾词 CTR 提升/);

  assert.match(formatExperimentsSummary(null), /实验台账还没初始化/);
  const expText = formatExperimentsSummary({
    experiments: [
      {
        title: '测试文章',
        locale: 'zh',
        status: 'observing',
        baseline: { position: 15.2, impressions: 300, clicks: 8 },
        cooldownUntil: '2027-01-10',
      },
      { slug: 'won-1', status: 'won' },
    ],
    autoPosts: [{ title: '自动新文', publishedAt: '2026-12-18', reviewScore: 92, url: 'https://hippo0913.com/post/' }],
  });
  assert.match(expText, /观察中：1 篇 ｜ 已生效：1 篇 ｜ 已回滚：0 篇/);
  assert.match(expText, /测试文章（zh）/);
  assert.match(expText, /自动新文（2026-12-18，审稿 92 分）/);
  assert.match(formatHelp(), /\/ops/);
});

test('feishu-blog-bot: handleIncomingMessage orchestrates dedup, auth, and command routing offline', async () => {
  const replies = [];
  const reactions = [];
  const writtenOwners = [];
  const seenStore = new Set();

  const makeDeps = (overrides = {}) => ({
    seenStore,
    seenMaxSize: 10,
    allowTofuBind: false,
    getEffectiveOwnerOpenId: () => 'ou_owner_secret_9876543210',
    readOwnerState: () => ({ openId: 'ou_owner_secret_9876543210', chatId: 'oc_p2p_1', boundAt: '2026-01-01' }),
    writeOwnerState: (st) => writtenOwners.push(st),
    replyFeishuText: async (_client, msgId, text) => replies.push({ msgId, text }),
    addFeishuReaction: async (_client, msgId, emoji) => reactions.push({ msgId, emoji }),
    formatStatsSummary: async () => 'MOCK_STATS',
    formatExperimentsSummary: () => 'MOCK_EXPS',
    formatTimerStatus: async () => 'MOCK_STATUS',
    formatOpsHealth: async () => 'MOCK_OPS',
    agyBinExists: () => false,
    log: () => {},
    ...overrides,
  });

  // 1. Ignores non-user sender and malformed/empty events
  await handleIncomingMessage({}, { sender: { sender_type: 'app' }, message: { message_id: 'om_bot' } }, makeDeps());
  await handleIncomingMessage({}, { sender: { sender_type: 'user', sender_id: { open_id: 'ou_owner_secret_9876543210' } }, message: { message_id: 'om_empty', message_type: 'text', content: JSON.stringify({ text: '   ' }) } }, makeDeps());
  assert.equal(replies.length, 0);
  assert.equal(reactions.length, 0);

  // 2. Rejects unauthorized sender without adding reaction
  await handleIncomingMessage(
    {},
    {
      sender: { sender_type: 'user', sender_id: { open_id: 'ou_stranger_001' } },
      message: {
        message_id: 'om_unauth',
        chat_id: 'oc_p2p_9',
        chat_type: 'p2p',
        message_type: 'text',
        content: JSON.stringify({ text: '/ops' }),
      },
    },
    makeDeps()
  );
  assert.equal(reactions.length, 0);
  assert.equal(replies.length, 1);
  assert.match(replies[0].text, /只响应博客主人的指令/);

  // 3. Deduplicates repeated message_id
  const ownerOpsEvent = {
    sender: { sender_type: 'user', sender_id: { open_id: 'ou_owner_secret_9876543210' } },
    message: {
      message_id: 'om_ops_dup',
      chat_id: 'oc_group_1',
      chat_type: 'group',
      message_type: 'text',
      content: JSON.stringify({ text: '@_user_1 /ops' }),
    },
  };
  await handleIncomingMessage({}, ownerOpsEvent, makeDeps());
  await handleIncomingMessage({}, ownerOpsEvent, makeDeps());
  assert.equal(reactions.length, 1);
  assert.equal(replies.length, 2);
  assert.equal(replies[1].text, 'MOCK_OPS');

  // 4. Masks openId in whoami reply
  await handleIncomingMessage(
    {},
    {
      sender: { sender_type: 'user', sender_id: { open_id: 'ou_owner_secret_9876543210' } },
      message: {
        message_id: 'om_whoami',
        chat_id: 'oc_p2p_1',
        chat_type: 'p2p',
        message_type: 'text',
        content: JSON.stringify({ text: '我是谁' }),
      },
    },
    makeDeps()
  );
  assert.match(replies[2].text, /ou_owner_s\.\.\./);
  assert.doesNotMatch(replies[2].text, /9876543210/);

  // 5. TOFU binding in p2p when explicitly enabled
  await handleIncomingMessage(
    {},
    {
      sender: { sender_type: 'user', sender_id: { open_id: 'ou_new_owner_1' } },
      message: {
        message_id: 'om_tofu_bind',
        chat_id: 'oc_p2p_new',
        chat_type: 'p2p',
        message_type: 'text',
        content: JSON.stringify({ text: '绑定' }),
      },
    },
    makeDeps({
      allowTofuBind: true,
      getEffectiveOwnerOpenId: () => '',
      readOwnerState: () => null,
    })
  );
  assert.deepEqual(writtenOwners, [{ openId: 'ou_new_owner_1', chatId: 'oc_p2p_new' }]);
  assert.match(replies[3].text, /已锁定你为唯一主人/);

  // 6. Open-ended chat when agy CLI is unavailable returns honest fallback notice
  await handleIncomingMessage(
    {},
    {
      sender: { sender_type: 'user', sender_id: { open_id: 'ou_owner_secret_9876543210' } },
      message: {
        message_id: 'om_open_chat',
        chat_id: 'oc_p2p_1',
        chat_type: 'p2p',
        message_type: 'text',
        content: JSON.stringify({ text: '帮我分析这周哪篇文章值得改' }),
      },
    },
    makeDeps()
  );
  assert.match(replies[4].text, /尚未安装 agy CLI/);
});
