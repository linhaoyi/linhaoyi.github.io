(function () {
  'use strict';

  // 优先用实测 200 的接口，其余作为备选，最后用本地图兜底
  const backgroundAPIs = [
    'https://api.furry.ist/furry-img/',
    'https://uapis.cn/api/v1/random/image?category=furry&type=4k',
    'https://uapis.cn/api/v1/random/image?category=furry&type=z4k',
    'https://uapis.cn/api/v1/random/image?category=furry&type=szs8k',
  ];

  let currentBackground = '';
  let bgLayer = null;
  let requestId = 0;
  let retryPool = [];
  let isLoadedOnce = false;

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getNextAPI() {
    if (!retryPool.length) {
      retryPool = shuffle(backgroundAPIs);
    }
    return retryPool.pop();
  }

  function withTimestamp(url) {
    if (url.startsWith('/')) return url; // 本地图片不加时间戳
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}t=${Date.now()}`;
  }

  function ensureBgLayer() {
    const existing = document.getElementById('dynamic-bg');
    if (existing) {
      bgLayer = existing;
      return bgLayer;
    }

    bgLayer = document.createElement('div');
    bgLayer.id = 'dynamic-bg';

    if (currentBackground) {
      bgLayer.style.backgroundImage = `url("${currentBackground}")`;
      bgLayer.style.opacity = '1';
    }

    // 插在 body 最前面，避免盖住 Stellar 的内容
    if (document.body.firstChild) {
      document.body.insertBefore(bgLayer, document.body.firstChild);
    } else {
      document.body.appendChild(bgLayer);
    }

    return bgLayer;
  }

  function setBackgroundImage(url) {
    const myId = ++requestId;
    const imageUrl = withTimestamp(url);

    const img = new Image();
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      if (myId !== requestId) return;

      const layer = ensureBgLayer();
      layer.style.backgroundImage = `url("${imageUrl}")`;
      layer.style.opacity = '1';
      currentBackground = imageUrl;
      isLoadedOnce = true;
      retryPool = [];
    };

    img.onerror = () => {
      if (myId !== requestId) return;
      // 失败后继续从池里取下一个
      if (retryPool.length > 0) {
        setBackgroundImage(getNextAPI());
      } else {
        // 最后一层兜底：本地图
        const fallback = '/img/yilin.jpg';
        if (url !== fallback) {
          setBackgroundImage(fallback);
        } else {
          // 本地图也失败，保持深色底
          const layer = ensureBgLayer();
          layer.style.opacity = '0';
        }
      }
    };

    img.src = imageUrl;
  }

  function refreshBackground() {
    // 保留当前背景直到新图加载成功，避免闪黑
    retryPool = [];
    setBackgroundImage(getNextAPI());
  }

  function init(forceRefresh) {
    ensureBgLayer();

    // 清掉 Stellar 可能挂在 html/body 上的静态背景
    document.documentElement.style.backgroundImage = 'none';
    document.body.style.backgroundImage = 'none';
    document.body.style.backgroundColor = 'transparent';

    if (forceRefresh || !isLoadedOnce) {
      setBackgroundImage(getNextAPI());
    } else if (currentBackground && bgLayer) {
      bgLayer.style.backgroundImage = `url("${currentBackground}")`;
      bgLayer.style.opacity = '1';
    }
  }

  // 初次加载
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init(true));
  } else {
    init(true);
  }

  // 如果 Stellar 局部刷新/重渲染把 #dynamic-bg 删了，自动补回
  const observer = new MutationObserver(() => {
    if (document.body && !document.getElementById('dynamic-bg')) {
      ensureBgLayer();
    }
  });

  if (document.body) {
    observer.observe(document.body, { childList: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      observer.observe(document.body, { childList: true });
    });
  }

  // 兼容可能的路由/PJAX 事件
  ['pjax:complete', 'pjax:end', 'swup:page:view', 'turbo:load', 'stellar:route'].forEach((ev) => {
    document.addEventListener(ev, () => setTimeout(ensureBgLayer, 0));
  });

  // 快捷键 R 换图：忽略输入框和 Ctrl/Cmd+R
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() !== 'r') return;

    const t = e.target;
    if (
      t &&
      (t.tagName === 'INPUT' ||
        t.tagName === 'TEXTAREA' ||
        t.tagName === 'SELECT' ||
        t.isContentEditable)
    ) {
      return;
    }

    e.preventDefault();
    refreshBackground();
  });

  // 控制台手动调试用
  window.refreshDynamicBg = refreshBackground;
})();