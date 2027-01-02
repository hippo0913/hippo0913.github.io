/* Lightweight GA4 technical-blog telemetry
 * (code_copy, read_depth 50/90, site_search, github_cta_click, rss_click, newsletter_subscribe)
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
      sendEvent('read_depth_50', {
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
      sendEvent('read_depth_90', {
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

  /* 4. GitHub OSS CTA & RSS click tracking (delegated across PJAX navigations) */
  document.addEventListener('click', (ev) => {
    const link = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!link) return;
    const ctaType = link.getAttribute('data-hippo-cta') || '';
    const href = link.getAttribute('href') || '';
    const slot = link.getAttribute('data-cta-slot') || 'inline';

    if (ctaType === 'github-kit' || ctaType === 'github-profile' || /^https:\/\/github\.com\/hippo0913(\/|$)/i.test(href)) {
      const kitAttr = link.getAttribute('data-kit') || '';
      const repoMatch = href.match(/^https:\/\/github\.com\/hippo0913\/([^/?#]+)/i);
      const repoName = kitAttr || (repoMatch ? repoMatch[1] : 'profile');
      sendEvent('github_cta_click', {
        post_path: window.location.pathname,
        cta_slot: slot,
        repo_name: repoName,
      });
      return;
    }

    if (ctaType === 'rss' || /\/atom\.xml(?:$|[?#])/i.test(href)) {
      sendEvent('rss_click', {
        post_path: window.location.pathname,
        cta_slot: slot,
      });
    }
  }, { passive: true });

  /* 5. Follow.it email newsletter subscription submit tracking */
  document.addEventListener('submit', (ev) => {
    const form = ev.target && ev.target.matches && ev.target.matches('form[data-hippo-subscribe]') ? ev.target : null;
    if (!form) return;
    sendEvent('newsletter_subscribe', {
      post_path: window.location.pathname,
      form_slot: form.getAttribute('data-hippo-subscribe') || 'unknown',
      locale: form.getAttribute('data-locale') || document.documentElement.lang || 'zh-CN',
    });
  }, { passive: true });

  if (window.btf && typeof window.btf.addGlobalFn === 'function') {
    window.btf.addGlobalFn('pjaxComplete', resetScrollState, 'analyticsEnhance');
  }
})();
