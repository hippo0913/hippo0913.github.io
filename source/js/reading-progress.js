/* 文章页顶部 2px 极细阅读进度条（仅在含 #post 页面激活，兼容 Butterfly PJAX） */
(() => {
  const BAR_ID = 'reading-progress-bar';
  let bar = null;
  let ticking = false;
  let active = false;

  const ensureBar = () => {
    bar = document.getElementById(BAR_ID);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = BAR_ID;
      bar.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bar);
    }
    return bar;
  };

  const update = () => {
    ticking = false;
    if (!bar) return;
    if (!active) {
      bar.style.opacity = '0';
      bar.style.transform = 'scaleX(0)';
      return;
    }
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(
      document.documentElement.scrollHeight - window.innerHeight,
      1
    );
    const ratio = Math.min(Math.max(scrollTop / maxScroll, 0), 1);
    bar.style.opacity = scrollTop > 20 ? '1' : '0';
    bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  };

  const onScrollOrResize = () => {
    if (!active || ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  };

  const syncPageState = () => {
    active = Boolean(document.getElementById('post'));
    ensureBar();
    update();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncPageState);
  } else {
    syncPageState();
  }

  window.addEventListener('scroll', onScrollOrResize, { passive: true });
  window.addEventListener('resize', onScrollOrResize, { passive: true });
  window.addEventListener('load', update);

  if (window.btf && typeof window.btf.addGlobalFn === 'function') {
    window.btf.addGlobalFn('pjaxComplete', syncPageState, 'readingProgress');
  }
})();
