/* Lightweight GA4 technical-blog telemetry (code_copy, read_depth 50/90, site_search)
 * Honors owner self-visit opt-out (localStorage['hippo_owner_ignore'] === '1').
 * Compatible with Hexo Butterfly PJAX navigation.
 */
(() => {
  const GA_ID = 'G-C4BKVV2F90';
  const OWNER_KEY = 'hippo_owner_ignore';

  const isDisabled = () => {
    try {
      if (window[`ga-disable-${GA_ID}`] === true) return true;
      return window.localStorage && window.localStorage.getItem(OWNER_KEY) === '1';
    } catch (_) {
      return false;
    }
  };

  const sendEvent = (name, params) => {
    if (isDisabled()) return;
    if (typeof window.gtag !== 'function') return;
    window.gtag('event', name, params);
  };

  /* 1. Code block copy tracking (delegated across PJAX navigations) */
  document.addEventListener('click', (ev) => {
    const target = ev.target && ev.target.closest ? ev.target.closest('.copy-button') : null;
    if (!target) return;
    const tools = target.closest('.highlight-tools');
    const langEl = tools ? tools.querySelector('.code-lang') : null;
    const codeLang = (langEl ? langEl.textContent : '')
      .trim()
      .toLowerCase()
      .slice(0, 32) || 'plain';
    sendEvent('code_copy', {
      post_path: window.location.pathname,
      code_lang: codeLang,
    });
  }, { passive: true });

  /* 2. Article reading depth milestones (50% and 90%, once per page) */
  let sent50 = false;
  let sent90 = false;
  let scrollTicking = false;

  const resetScrollState = () => {
    sent50 = false;
    sent90 = false;
  };

  const checkReadDepth = () => {
    scrollTicking = false;
    if (sent50 && sent90) return;
    const article = document.getElementById('article-container');
    if (!article) return;

    const rect = article.getBoundingClientRect();
    const articleTop = rect.top + (window.scrollY || document.documentElement.scrollTop || 0);
    const articleHeight = Math.max(article.scrollHeight, 1);
    const viewportBottom = (window.scrollY || document.documentElement.scrollTop || 0) + window.innerHeight;
    const progress = ((viewportBottom - articleTop) / articleHeight) * 100;

    if (!sent50 && progress >= 50) {
      sent50 = true;
      sendEvent('read_depth', {
        percent_scrolled: 50,
        post_path: window.location.pathname,
      });
    }
    if (!sent90 && progress >= 90) {
      sent90 = true;
      sendEvent('read_depth', {
        percent_scrolled: 90,
        post_path: window.location.pathname,
      });
    }
  };

  window.addEventListener('scroll', () => {
    if (scrollTicking || (sent50 && sent90)) return;
    scrollTicking = true;
    window.requestAnimationFrame(checkReadDepth);
  }, { passive: true });

  /* 3. Local site search tracking (debounced, ignores < 2 chars) */
  let searchTimer = null;
  let lastSearchTerm = '';

  document.addEventListener('input', (ev) => {
    const input = ev.target;
    if (!input || input.id !== 'local-search-input') return;
    clearTimeout(searchTimer);
    const term = String(input.value || '').trim().slice(0, 80);
    if (term.length < 2) return;
    searchTimer = setTimeout(() => {
      if (term === lastSearchTerm) return;
      lastSearchTerm = term;
      const hits = document.querySelectorAll('#local-search-results .local-search-hit-item').length;
      sendEvent('site_search', {
        search_term: term,
        result_count: hits,
      });
    }, 900);
  });

  if (window.btf && typeof window.btf.addGlobalFn === 'function') {
    window.btf.addGlobalFn('pjaxComplete', resetScrollState, 'analyticsEnhance');
  }
})();
