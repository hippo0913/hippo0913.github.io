import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire, Module } from 'node:module';

const require = createRequire(import.meta.url);
const BRIDGE_PATH = require.resolve('../scripts/i18n-bridge.js');

function loadI18nBridgeFilter(language = 'zh-CN') {
  const filters = [];
  const origHexo = globalThis.hexo;
  const origLoad = Module._load;

  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'js-yaml') {
      try {
        return origLoad.call(this, request, parent, isMain);
      } catch {
        return { load: () => ({}) };
      }
    }
    return origLoad.call(this, request, parent, isMain);
  };

  const mockHexo = {
    config: { language },
    theme: { config: {}, i18n: { set() {} } },
    log: { warn() {} },
    extend: {
      filter: {
        register(name, fn, priority = 10) {
          filters.push({ name, fn, priority });
        },
      },
      tag: {
        register() {},
      },
    },
  };

  globalThis.hexo = mockHexo;

  try {
    delete require.cache[BRIDGE_PATH];
    const mod = require(BRIDGE_PATH);
    const afterRender = filters.find(
      (f) => f.name === 'after_render:html' && f.priority === 25
    );
    assert.ok(afterRender, 'expected priority-25 after_render:html filter');
    const wrappedFilter = (html, data) => {
      const prevHexo = globalThis.hexo;
      globalThis.hexo = mockHexo;
      try {
        return afterRender.fn(html, data);
      } finally {
        globalThis.hexo = prevHexo;
      }
    };
    return { filter: wrappedFilter, mod };
  } finally {
    globalThis.hexo = origHexo;
    Module._load = origLoad;
  }
}

function renderWithBridge({ language = 'zh-CN', pagePath = 'index.html', body = '' } = {}) {
  const { filter } = loadI18nBridgeFilter(language);
  const innerBody = body || '<a href="/#lang-en">English</a><a href="/#lang-ja">日本語</a>';
  const inputHtml =
    `<!doctype html><html lang="${language}"><head><title>Demo</title></head>` +
    `<body><div class="page" id="body-wrap">${innerBody}</div></body></html>`;
  return filter(inputHtml, { path: pagePath });
}

function extractLangTargetsJson(html) {
  const m = html.match(/<script\s+id="hippo-lang-targets"\s+type="application\/json">([\s\S]*?)<\/script>/i);
  return m ? m[1] : null;
}

function extractHeadScript(html) {
  const headMatch = html.match(/<head>([\s\S]*?)<\/head>/i);
  assert.ok(headMatch, 'expected <head> section');
  const scriptMatches = [...headMatch[1].matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.ok(scriptMatches.length > 0, 'expected injected <script> in <head>');
  return scriptMatches[scriptMatches.length - 1][1];
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument;
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.textContent = '';
    this.id = '';
    this.className = '';
    this.type = '';
  }

  setAttribute(name, value) {
    const key = String(name);
    const val = String(value);
    this.attributes.set(key, val);
    if (key === 'id') this.id = val;
    if (key === 'class') this.className = val;
    if (key === 'href') this.href = val;
  }

  getAttribute(name) {
    const key = String(name);
    if (key === 'id' && this.id) return this.id;
    if (key === 'class' && this.className) return this.className;
    if (this.attributes.has(key)) return this.attributes.get(key);
    return null;
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }

  matches(selector) {
    if (selector === 'a[data-lang-switch]') {
      return this.tagName === 'A' && this.getAttribute('data-lang-switch') !== null;
    }
    if (selector === 'button[data-lang-banner-close]') {
      return this.tagName === 'BUTTON' && this.getAttribute('data-lang-banner-close') !== null;
    }
    if (selector.startsWith('#')) {
      return this.id === selector.slice(1);
    }
    if (selector.startsWith('.')) {
      return this.className.split(/\s+/).includes(selector.slice(1));
    }
    return false;
  }

  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  querySelector(selector) {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }

  findById(id) {
    if (this.id === id) return this;
    for (const child of this.children) {
      const found = child.findById(id);
      if (found) return found;
    }
    return null;
  }

  dispatchClick(overrides = {}) {
    const event = {
      target: this,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
      immediatePropagationStopped: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopImmediatePropagation() {
        this.immediatePropagationStopped = true;
      },
      ...overrides,
    };

    // Capture phase on document first
    for (const fn of this.ownerDocument.captureListeners.get('click') || []) {
      fn(event);
      if (event.immediatePropagationStopped) return event;
    }
    // Target listeners
    for (const fn of this.listeners.get('click') || []) {
      fn(event);
      if (event.immediatePropagationStopped) return event;
    }
    return event;
  }
}

function runInjectedScript(scriptCode, options = {}) {
  const {
    languages = ['en-US'],
    language = 'en-US',
    userAgent = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    search = '',
    hash = '',
    initialPref = null,
    throwStorage = false,
    readyState = 'loading',
    fireDomContentLoaded = true,
    initialTargetsJson = null,
  } = options;

  const store = new Map();
  if (initialPref !== null) store.set('hippo_lang_pref', initialPref);

  const localStorage = {
    getItem(key) {
      if (throwStorage) throw new Error('SecurityError');
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      if (throwStorage) throw new Error('SecurityError');
      store.set(key, String(value));
    },
  };

  const navCalls = { replace: [], assign: [] };
  const location = {
    pathname: '/',
    search,
    hash,
    replace(url) {
      navCalls.replace.push(url);
    },
    assign(url) {
      navCalls.assign.push(url);
    },
  };

  let uaAccessed = false;
  const navigator = {
    languages,
    language,
    get userAgent() {
      uaAccessed = true;
      return userAgent;
    },
  };

  const document = {
    readyState,
    body: null,
    captureListeners: new Map(),
    domListeners: new Map(),
    createElement(tag) {
      return new FakeElement(tag, document);
    },
    getElementById(id) {
      return this.body ? this.body.findById(id) : null;
    },
    addEventListener(type, fn, options = false) {
      const isCapture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
      const bucket = isCapture ? this.captureListeners : this.domListeners;
      if (!bucket.has(type)) bucket.set(type, []);
      bucket.get(type).push(fn);
    },
  };

  const mountBodyWrap = (targetsJson) => {
    const existingWrap = document.getElementById('body-wrap');
    if (existingWrap && existingWrap.parentNode) {
      existingWrap.parentNode.removeChild(existingWrap);
    }
    const wrap = document.createElement('div');
    wrap.setAttribute('id', 'body-wrap');
    if (targetsJson !== null && targetsJson !== undefined) {
      const dataEl = document.createElement('script');
      dataEl.setAttribute('id', 'hippo-lang-targets');
      dataEl.setAttribute('type', 'application/json');
      dataEl.textContent = targetsJson;
      wrap.appendChild(dataEl);
    }
    document.body.appendChild(wrap);
  };

  if (readyState !== 'loading') {
    document.body = new FakeElement('body', document);
    mountBodyWrap(initialTargetsJson);
  }

  const context = {
    window: null,
    document,
    navigator,
    location,
    localStorage,
  };
  context.window = context;

  vm.runInNewContext(scriptCode, context);

  if (readyState === 'loading' && fireDomContentLoaded) {
    document.readyState = 'interactive';
    document.body = new FakeElement('body', document);
    mountBodyWrap(initialTargetsJson);
    for (const fn of document.domListeners.get('DOMContentLoaded') || []) {
      fn();
    }
  }

  return {
    document,
    store,
    navCalls,
    location,
    get uaAccessed() {
      return uaAccessed;
    },
    getBanner() {
      return document.getElementById('hippo-lang-banner');
    },
    simulatePjax(nextHtml, { search: nextSearch = '', hash: nextHash = '' } = {}) {
      location.search = nextSearch;
      location.hash = nextHash;
      mountBodyWrap(extractLangTargetsJson(nextHtml));
      for (const fn of document.domListeners.get('pjax:complete') || []) {
        fn();
      }
    },
  };
}

test('i18n-bridge: removes UA bot sniffing and location.replace auto-redirect for both humans and crawlers', () => {
  const html = renderWithBridge({ language: 'zh-CN', pagePath: 'index.html' });
  const script = extractHeadScript(html);

  assert.doesNotMatch(script, /navigator\.userAgent/i, 'script must not inspect navigator.userAgent');
  assert.doesNotMatch(script, /location\.replace\s*\(/i, 'script must not call location.replace');

  const humanEnv = runInjectedScript(script, {
    languages: ['en-US'],
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0',
  });
  const botEnv = runInjectedScript(script, {
    languages: ['en-US'],
    userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  });

  assert.deepEqual(humanEnv.navCalls.replace, []);
  assert.deepEqual(humanEnv.navCalls.assign, []);
  assert.deepEqual(botEnv.navCalls.replace, []);
  assert.deepEqual(botEnv.navCalls.assign, []);
  assert.equal(humanEnv.uaAccessed, false);
  assert.equal(botEnv.uaAccessed, false);

  // Crawlers and real users receive identical non-redirecting banner experience
  const humanBanner = humanEnv.getBanner();
  const botBanner = botEnv.getBanner();
  assert.ok(humanBanner, 'human non-ZH visitor should see suggestion banner');
  assert.ok(botBanner, 'crawler with non-ZH Accept-Language should see identical suggestion banner');
  assert.equal(
    humanBanner.querySelector('a[data-lang-switch]')?.getAttribute('href'),
    botBanner.querySelector('a[data-lang-switch]')?.getAttribute('href')
  );
});

test('i18n-bridge: renders dismissible top language banner on default ZH page and remembers preference on link click and close', () => {
  const html = renderWithBridge({ language: 'zh-CN', pagePath: 'about/index.html' });
  const script = extractHeadScript(html);

  // 1. First visit by non-ZH browser with query & hash
  const env = runInjectedScript(script, {
    languages: ['ja-JP', 'en-US'],
    search: '?utm_source=test',
    hash: '#bio',
  });
  assert.deepEqual(env.navCalls.replace, []);
  assert.deepEqual(env.navCalls.assign, []);

  const banner = env.getBanner();
  assert.ok(banner, 'expected #hippo-lang-banner to be mounted');
  assert.equal(banner.getAttribute('lang'), 'ja');
  assert.equal(banner.getAttribute('role'), 'region');

  const switchLink = banner.querySelector('a[data-lang-switch]');
  const closeBtn = banner.querySelector('button[data-lang-banner-close]');
  assert.ok(switchLink, 'expected target locale link inside banner');
  assert.ok(closeBtn, 'expected close button inside banner');
  assert.equal(switchLink.getAttribute('data-lang-switch'), 'ja');
  assert.equal(switchLink.getAttribute('href'), '/ja/about/?utm_source=test#bio');

  // Ensure user-facing copy has zero storage/engineering jargon
  const msgEl = banner.querySelector('.hippo-lang-banner-msg');
  const allCopy = `${msgEl?.textContent || ''} ${switchLink.textContent} ${closeBtn.getAttribute('aria-label') || ''}`;
  assert.doesNotMatch(allCopy, /localStorage|cookie|cache|缓存|本地存储|浏览器/i);

  // 2. Clicking close button persists zh-CN preference and removes banner
  closeBtn.dispatchClick();
  assert.equal(env.store.get('hippo_lang_pref'), 'zh-CN');
  assert.equal(env.getBanner(), null);

  // 3. Subsequent visit with hippo_lang_pref set does not show banner
  const repeatEnv = runInjectedScript(script, {
    languages: ['ja-JP'],
    initialPref: 'zh-CN',
  });
  assert.equal(repeatEnv.getBanner(), null);

  // 4. Clicking banner target language link persists target locale and forces full-page navigation
  const switchEnv = runInjectedScript(script, {
    languages: ['en-US'],
    readyState: 'complete',
  });
  const enBanner = switchEnv.getBanner();
  assert.ok(enBanner);
  const enLink = enBanner.querySelector('a[data-lang-switch]');
  const ev = enLink.dispatchClick();
  assert.equal(switchEnv.store.get('hippo_lang_pref'), 'en');
  assert.equal(ev.defaultPrevented, true);
  assert.equal(ev.immediatePropagationStopped, true);
  assert.deepEqual(switchEnv.navCalls.assign, ['/en/about/']);
  assert.equal(switchEnv.getBanner(), null);
});

test('i18n-bridge: language matching boundaries cover ZH variants, all locales, fallback to EN, and missing translations', () => {
  const html = renderWithBridge({ language: 'zh-CN', pagePath: 'index.html' });
  const script = extractHeadScript(html);

  // Simplified Chinese variants -> no banner
  for (const langs of [['zh-CN'], ['zh-SG'], ['zh-Hans'], ['zh'], ['zh-CN', 'en-US'], ['de-DE', 'zh-CN']]) {
    const env = runInjectedScript(script, { languages: langs });
    assert.equal(env.getBanner(), null, `expected no banner for ${JSON.stringify(langs)}`);
  }

  // Traditional Chinese variants -> zh-TW banner
  for (const langs of [['zh-TW'], ['zh-HK'], ['zh-MO'], ['zh-Hant'], ['zh-Hant-TW'], ['zh_TW']]) {
    const env = runInjectedScript(script, { languages: langs });
    const link = env.getBanner()?.querySelector('a[data-lang-switch]');
    assert.equal(link?.getAttribute('data-lang-switch'), 'zh-TW', `expected zh-TW for ${JSON.stringify(langs)}`);
    assert.equal(link?.getAttribute('href'), '/zh-tw/');
  }

  // Direct supported locales
  const directCases = [
    [['en-US'], 'en', '/en/'],
    [['en_GB'], 'en', '/en/'],
    [['ja-JP'], 'ja', '/ja/'],
    [['ko-KR'], 'ko', '/ko/'],
    [['es-MX'], 'es', '/es/'],
    [['fr-CA'], 'fr', '/fr/'],
    [['ru-RU'], 'ru', '/ru/'],
    [['de-DE', 'ja-JP'], 'ja', '/ja/'],
    [['de-DE'], 'en', '/en/'],
    [['pt-BR'], 'en', '/en/'],
  ];
  for (const [langs, expectedCode, expectedHref] of directCases) {
    const env = runInjectedScript(script, { languages: langs });
    const link = env.getBanner()?.querySelector('a[data-lang-switch]');
    assert.equal(link?.getAttribute('data-lang-switch'), expectedCode, `expected ${expectedCode} for ${JSON.stringify(langs)}`);
    assert.equal(link?.getAttribute('href'), expectedHref);
  }

  // Fallback to navigator.language when navigator.languages is empty; empty languages -> no banner
  const singleLangEnv = runInjectedScript(script, { languages: [], language: 'fr-FR' });
  assert.equal(singleLangEnv.getBanner()?.querySelector('a[data-lang-switch]')?.getAttribute('data-lang-switch'), 'fr');

  const emptyLangEnv = runInjectedScript(script, { languages: [], language: '' });
  assert.equal(emptyLangEnv.getBanner(), null);

  // Non-default locale page (/en/) never shows suggestion banner
  const enHtml = renderWithBridge({ language: 'en', pagePath: 'index.html' });
  const enScript = extractHeadScript(enHtml);
  const onEnPage = runInjectedScript(enScript, { languages: ['ja-JP'] });
  assert.equal(onEnPage.getBanner(), null);

  // Chinese-only page (no alternate locales) never shows suggestion banner
  const zhOnlyHtml = renderWithBridge({ language: 'zh-CN', pagePath: 'claude-code-resources/index.html' });
  const zhOnlyScript = extractHeadScript(zhOnlyHtml);
  const onZhOnly = runInjectedScript(zhOnlyScript, { languages: ['en-US'] });
  assert.equal(onZhOnly.getBanner(), null);

  // Exported matcher: Traditional Chinese does NOT fall back to EN when zh-TW translation is unavailable
  const { mod } = loadI18nBridgeFilter('zh-CN');
  assert.equal(typeof mod.matchSuggestedLocale, 'function');
  assert.equal(mod.matchSuggestedLocale(['zh-TW', 'en-US'], { en: '/en/post/' }), null);
  assert.equal(mod.matchSuggestedLocale(['de-DE'], { ja: '/ja/post/' }), null);
  assert.equal(mod.matchSuggestedLocale(['de-DE'], { en: '/en/post/' }), 'en');
});

test('i18n-bridge: preserves a[data-lang-switch] full-page navigation, modifier clicks, and resilient storage error handling', () => {
  const zhHtml = renderWithBridge({ language: 'zh-CN', pagePath: 'index.html' });
  assert.match(zhHtml, /href="\/en\/"\s+data-lang-switch="en"/);
  assert.match(zhHtml, /href="\/ja\/"\s+data-lang-switch="ja"/);

  const script = extractHeadScript(zhHtml);
  const env = runInjectedScript(script, { languages: ['zh-CN'], readyState: 'complete' });

  const navLink = env.document.createElement('a');
  navLink.setAttribute('href', '/ja/');
  navLink.setAttribute('data-lang-switch', 'ja');
  env.document.body.appendChild(navLink);

  // Normal click forces full-page reload via location.assign
  const clickEv = navLink.dispatchClick();
  assert.equal(env.store.get('hippo_lang_pref'), 'ja');
  assert.equal(clickEv.defaultPrevented, true);
  assert.equal(clickEv.immediatePropagationStopped, true);
  assert.deepEqual(env.navCalls.assign, ['/ja/']);

  // Ctrl+click saves preference without hijacking new-tab navigation
  const ctrlEv = navLink.dispatchClick({ ctrlKey: true });
  assert.equal(ctrlEv.defaultPrevented, false);
  assert.equal(env.navCalls.assign.length, 1);

  // Works even when localStorage throws SecurityError
  const restrictedEnv = runInjectedScript(script, {
    languages: ['en-US'],
    throwStorage: true,
    readyState: 'complete',
  });
  const banner = restrictedEnv.getBanner();
  assert.ok(banner, 'banner still mounts when localStorage throws');
  banner.querySelector('button[data-lang-banner-close]').dispatchClick();
  assert.equal(restrictedEnv.getBanner(), null);

  const restrictedLink = restrictedEnv.document.createElement('a');
  restrictedLink.setAttribute('href', '/en/');
  restrictedLink.setAttribute('data-lang-switch', 'en');
  restrictedEnv.document.body.appendChild(restrictedLink);
  restrictedLink.dispatchClick();
  assert.deepEqual(restrictedEnv.navCalls.assign, ['/en/']);
});

test('i18n-bridge: syncs, removes, and mounts language banner accurately across Butterfly PJAX navigations', () => {
  const homeHtml = renderWithBridge({ language: 'zh-CN', pagePath: 'index.html' });
  const aboutHtml = renderWithBridge({ language: 'zh-CN', pagePath: 'about/index.html' });
  const zhOnlyHtml = renderWithBridge({ language: 'zh-CN', pagePath: 'claude-code-resources/index.html' });

  // 1. Start on home (/), PJAX to translated /about/, then PJAX to Chinese-only /claude-code-resources/
  const env = runInjectedScript(extractHeadScript(homeHtml), {
    languages: ['en-US'],
    initialTargetsJson: extractLangTargetsJson(homeHtml),
  });
  assert.equal(env.getBanner()?.querySelector('a[data-lang-switch]')?.getAttribute('href'), '/en/');

  env.simulatePjax(aboutHtml, { search: '?ref=pjax', hash: '#sec' });
  assert.equal(
    env.getBanner()?.querySelector('a[data-lang-switch]')?.getAttribute('href'),
    '/en/about/?ref=pjax#sec',
    'banner link must update to the newly loaded PJAX page translation'
  );

  env.simulatePjax(zhOnlyHtml);
  assert.equal(
    env.getBanner(),
    null,
    'banner must be removed when PJAX navigates to a Chinese-only page without translations'
  );

  // 2. Start on Chinese-only page (no banner), then PJAX to translated /about/ -> banner mounts for /about/
  const fromZhOnly = runInjectedScript(extractHeadScript(zhOnlyHtml), {
    languages: ['ja-JP'],
    initialTargetsJson: extractLangTargetsJson(zhOnlyHtml),
  });
  assert.equal(fromZhOnly.getBanner(), null);

  fromZhOnly.simulatePjax(aboutHtml);
  const mountedLink = fromZhOnly.getBanner()?.querySelector('a[data-lang-switch]');
  assert.equal(mountedLink?.getAttribute('data-lang-switch'), 'ja');
  assert.equal(mountedLink?.getAttribute('href'), '/ja/about/');

  // 3. Closing banner keeps it dismissed across subsequent PJAX navigations (even when localStorage throws)
  const closedEnv = runInjectedScript(extractHeadScript(homeHtml), {
    languages: ['en-US'],
    throwStorage: true,
    initialTargetsJson: extractLangTargetsJson(homeHtml),
  });
  assert.ok(closedEnv.getBanner());
  closedEnv.getBanner().querySelector('button[data-lang-banner-close]').dispatchClick();
  assert.equal(closedEnv.getBanner(), null);

  closedEnv.simulatePjax(aboutHtml);
  assert.equal(closedEnv.getBanner(), null, 'dismissed banner must stay hidden after PJAX');
});
