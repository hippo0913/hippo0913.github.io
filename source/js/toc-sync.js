/* 修复 Butterfly TOC 缓存过期：懒加载图片与 Mermaid 异步渲染撑高正文时自动重算标题坐标 */
(() => {
  let observer = null;
  let resizeTimer = null;
  let scrollTimer = null;
  let lastHeight = 0;

  const scheduleSync = () => {
    clearTimeout(resizeTimer);
    clearTimeout(scrollTimer);
    // 间隔 > Butterfly 200ms throttle 窗口，确保 updateHeaderPositions 必执行
    resizeTimer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      scrollTimer = setTimeout(() => {
        window.dispatchEvent(new Event('scroll'));
      }, 120);
    }, 220);
  };

  const observeArticle = () => {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    const article = document.getElementById('article-container');
    if (!article || typeof ResizeObserver === 'undefined') return;

    lastHeight = Math.round(article.getBoundingClientRect().height);
    observer = new ResizeObserver((entries) => {
      const nextHeight = Math.round(entries[0].contentRect.height);
      if (Math.abs(nextHeight - lastHeight) < 2) return;
      lastHeight = nextHeight;
      scheduleSync();
    });
    observer.observe(article);
  };

  const highlightCurrentSeriesPost = () => {
    const list = document.querySelector('#aside-content .card-post-series .aside-list');
    if (!list) return;
    const norm = p => decodeURIComponent(String(p || '')).replace(/\/index\.html$/i, '/').replace(/\/+$/, '/') || '/';
    const curPath = norm(location.pathname);
    let activeItem = null;
    list.querySelectorAll('.aside-list-item').forEach(item => {
      const link = item.querySelector('a[href]');
      const isMatch = Boolean(link && norm(new URL(link.href, location.origin).pathname) === curPath);
      item.classList.toggle('is-current', isMatch);
      if (isMatch) activeItem = item;
    });
    if (activeItem) {
      const top = activeItem.offsetTop - list.clientHeight / 2 + activeItem.clientHeight / 2;
      if (top > 0) list.scrollTop = top;
    }
  };

  const initPage = () => {
    observeArticle();
    highlightCurrentSeriesPost();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPage);
  } else {
    initPage();
  }

  window.addEventListener('load', scheduleSync);

  if (window.btf && typeof window.btf.addGlobalFn === 'function') {
    window.btf.addGlobalFn('pjaxComplete', () => {
      initPage();
      scheduleSync();
    }, 'tocSync');
  }
})();
