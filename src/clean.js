(() => {
  const DEFAULTS = {
    enabled: true,
    rail: 'collapsed',
    rightPanel: 'hide',
    feedWidth: 0,
    nav: {
      home: true,
      explore: true,
      notifications: false,
      follow: false,
      messages: false,
      calls: false,
      grok: false,
      history: false,
      premium: false,
      profile: true,
      post: true,
    },
  };

  const ITEMS = [
    { key: 'home', href: '/home', label: 'Home', icon: 'home' },
    { key: 'explore', href: '/explore', label: 'Search', icon: 'explore' },
    { key: 'notifications', href: '/notifications', label: 'Notifications', icon: 'notifications' },
    { key: 'follow', href: '/i/connect_people', label: 'Follow', icon: 'follow' },
    { key: 'messages', href: '/messages', label: 'Messages', icon: 'chat' },
    { key: 'calls', href: '/i/calls', label: 'Calls', icon: 'calls' },
    { key: 'grok', href: '/i/grok', label: 'Grok', icon: 'grok' },
    { key: 'history', href: '/i/history', label: 'History', icon: 'history' },
    { key: 'premium', href: '/i/premium_sign_up', label: 'Premium', icon: 'premium' },
    { key: 'profile', href: null, label: 'Profile', icon: 'profile' },
  ];

  const PROFILE_ICON =
    'M5.651 19h12.698c-.337-1.8-1.023-3.21-1.945-4.19C15.318 13.65 13.838 13 12 13s-3.317.65-4.404 1.81c-.922.98-1.608 2.39-1.945 4.19zm.486-5.56C7.627 11.85 9.648 11 12 11s4.373.85 5.863 2.44c1.477 1.58 2.366 3.8 2.632 6.46l.11 1.1H3.395l.11-1.1c.266-2.66 1.155-4.88 2.632-6.46zM12 4c-1.105 0-2 .9-2 2s.895 2 2 2 2-.9 2-2-.895-2-2-2zM8 6c0-2.21 1.791-4 4-4s4 1.79 4 4-1.791 4-4 4-4-1.79-4-4z';

  const VIEWBOX = { grok: '0 0 33 32' };
  const html = document.documentElement;
  let settings = loadSettings();
  let columnObserver = null;

  function merge(base, patch) {
    return {
      ...base,
      ...patch,
      nav: { ...base.nav, ...(patch && patch.nav ? patch.nav : {}) },
    };
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem('cx:settings');
      if (raw) return merge(DEFAULTS, JSON.parse(raw));
      return merge(DEFAULTS, {
        enabled: localStorage.getItem('cx:on') !== '0',
        feedWidth: Number(localStorage.getItem('cx:max')) || 0,
      });
    } catch {
      return merge(DEFAULTS, {});
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem('cx:settings', JSON.stringify(settings));
    } catch {
      /* storage blocked */
    }
  }

  function hide(el) {
    if (el) el.classList.add('cx-hide');
  }

  function clear(cls) {
    for (const el of document.querySelectorAll('.' + cls)) el.classList.remove(cls);
  }

  function svg(name) {
    const data = name === 'profile' ? PROFILE_ICON : ICONS[name];
    const paths = Array.isArray(data) ? data : [data];
    const box = VIEWBOX[name] || '0 0 24 24';
    return `<svg viewBox="${box}" aria-hidden="true">${paths.map((d) => `<path d="${d}"></path>`).join('')}</svg>`;
  }

  function profileHref() {
    const link = document.querySelector('[data-testid="AppTabBar_Profile_Link"]');
    return (link && link.getAttribute('href')) || '/';
  }

  function account() {
    const switcher = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    const img = switcher && switcher.querySelector('img');
    const src = img ? img.currentSrc || img.src || '' : '';
    const name = (img && img.getAttribute('alt')) || '';
    const handle = profileHref();
    return { src, name, handle };
  }

  function ensureRail() {
    const acct = account();
    const items = ITEMS.filter((item) => settings.nav[item.key]);
    const sig = JSON.stringify([items.map((i) => i.key), acct, settings.nav.post, settings.rail]);

    let rail = document.querySelector('.cx-rail');
    if (!rail) {
      rail = document.createElement('nav');
      rail.className = 'cx-rail';
      rail.setAttribute('aria-label', 'Primary');
      document.body.appendChild(rail);
    }
    if (rail.dataset.sig === sig) return;
    rail.dataset.sig = sig;

    const parts = [`<a class="cx-logo" href="/home" aria-label="X">${svg('logo')}</a>`];
    for (const item of items) {
      const href = item.key === 'profile' ? acct.handle : item.href;
      parts.push(
        `<a class="cx-item" href="${href}" aria-label="${item.label}">${svg(item.icon)}<span>${item.label}</span></a>`
      );
    }
    if (settings.nav.post) {
      parts.push(`<a class="cx-post" href="/compose/post" aria-label="Post">${svg('post')}<span>Post</span></a>`);
    }
    parts.push(
      `<a class="cx-avatar" href="${acct.handle}" aria-label="Account">` +
        (acct.src ? `<img src="${acct.src}" alt="">` : '') +
        `<span class="cx-acct"><b>${acct.name || 'Account'}</b><i>${acct.handle}</i></span>` +
        `</a>`
    );
    rail.innerHTML = parts.join('');
  }

  function hideRightPanel() {
    const column = document.querySelector('[data-testid="primaryColumn"]');
    if (!column) return;

    for (const panel of document.querySelectorAll('[data-testid="sidebarColumn"]')) {
      panel.classList.add('cx-gone');
      let up = panel.parentElement;
      while (up && up !== document.body && !up.contains(column)) {
        up.classList.add('cx-gone');
        up = up.parentElement;
      }
    }

    const main = column.closest('main[role="main"]') || column.closest('main');
    if (!main) return;

    let node = column;
    while (node && node !== main) {
      const parent = node.parentElement;
      if (!parent || parent === main.parentElement) break;
      for (const sibling of parent.children) {
        if (sibling !== node) sibling.classList.add('cx-gone');
      }
      node = parent;
    }

    node = main;
    while (node && node.parentElement && node.parentElement !== document.body) {
      const parent = node.parentElement;
      for (const sibling of parent.children) {
        if (sibling === node) continue;
        if (sibling.matches('header[role="banner"], script, style, template')) continue;
        if (sibling.contains(main)) continue;
        if (sibling.id === 'layers' || sibling.querySelector('[role="dialog"], [role="menu"]')) continue;
        sibling.classList.add('cx-gone');
      }
      node = parent;
    }
  }

  function hideFloat() {
    for (const el of document.querySelectorAll('[aria-label="Grok"], [aria-label="Messages"], [aria-label="Chat"], [data-testid="GrokDrawer"]')) {
      if (el.closest('article') || el.closest('nav')) continue;
      hide(el);
    }

    for (const dx of [45, 30, 60]) {
      for (const dy of [45, 75, 105]) {
        let el = document.elementFromPoint(window.innerWidth - dx, window.innerHeight - dy);
        while (el && el !== document.body) {
          const rect = el.getBoundingClientRect();
          if (getComputedStyle(el).position === 'fixed' && rect.width >= 30 && rect.width <= 140 && rect.height <= 260) {
            hide(el);
            break;
          }
          el = el.parentElement;
        }
      }
    }
  }

  function syncRailWidth() {
    const header = document.querySelector('header[role="banner"]');
    const rail = document.querySelector('.cx-rail');
    if (!header || !rail || window.innerWidth < 700) return;

    let width = Math.round(header.getBoundingClientRect().width);

    if (settings.rail === 'expanded' && settings.feedWidth >= 480 && settings.rightPanel === 'hide') {
      const column = document.querySelector('[data-testid="primaryColumn"]');
      if (column) width = Math.max(width, Math.round(column.getBoundingClientRect().left));
    }

    width = Math.min(340, Math.max(88, width));
    if (rail.dataset.width === String(width)) return;
    rail.dataset.width = String(width);
    rail.style.setProperty('width', `${width}px`, 'important');
  }

  let offsetKey = '';
  function offsetFeed() {
    const main = document.querySelector('main[role="main"]');
    if (!main) return;
    const header = document.querySelector('header[role="banner"]');
    const want = window.innerWidth >= 700 && header ? Math.round(header.getBoundingClientRect().width) : 0;
    const key = `${window.innerWidth}|${want}`;
    if (key === offsetKey) return;
    offsetKey = key;

    main.style.removeProperty('margin-left');
    const left = main.getBoundingClientRect().left;
    if (Math.abs(left - want) <= 2) return;
    main.style.setProperty('margin-left', `${want - left}px`, 'important');
  }

  function widenChain() {
    const column = document.querySelector('[data-testid="primaryColumn"]');
    if (!column) return;
    const main = column.closest('main[role="main"]') || column.closest('main');
    if (!main) return;

    let node = column.parentElement;
    while (node && node !== main.parentElement) {
      const rect = node.getBoundingClientRect();
      if (rect.width && rect.width < window.innerWidth - rect.left - 4) node.classList.add('cx-fill');
      node = node.parentElement;
    }
  }

  function widenFeed() {
    const column = document.querySelector('[data-testid="primaryColumn"]');
    if (!column) return;
    const full = column.clientWidth;
    if (!full) return;

    let level = [...column.children];
    for (let depth = 0; depth < 5 && level.length; depth++) {
      const next = [];
      for (const el of level) {
        if (el.tagName === 'DIV') {
          const width = el.getBoundingClientRect().width;
          if (width >= 480 && width < full - 24) el.classList.add('cx-wide');
        }
        next.push(...el.children);
      }
      level = next;
    }
  }

  function watchColumn() {
    if (!window.ResizeObserver || settings.rightPanel !== 'hide') return;
    const column = document.querySelector('[data-testid="primaryColumn"]');
    if (!column) return;
    if (columnObserver && columnObserver.target === column) return;
    if (columnObserver) columnObserver.ro.disconnect();
    const ro = new ResizeObserver(() => {
      if (settings.enabled && settings.rightPanel === 'hide') widenFeed();
    });
    ro.observe(column);
    columnObserver = { ro, target: column };
  }

  function teardown() {
    if (columnObserver) {
      columnObserver.ro.disconnect();
      columnObserver = null;
    }
    for (const cls of ['cx-railed', 'cx-collapsed', 'cx-expanded', 'cx-no-panel', 'cx-with-panel', 'cx-capped']) html.classList.remove(cls);
    clear('cx-hide');
    clear('cx-gone');
    clear('cx-wide');
    clear('cx-fill');
    const rail = document.querySelector('.cx-rail');
    if (rail) rail.remove();
    html.style.removeProperty('--cx-feed-max');
    offsetKey = '';
    const railEl = document.querySelector('.cx-rail');
    if (railEl) {
      railEl.style.removeProperty('width');
      delete railEl.dataset.width;
    }
    const main = document.querySelector('main[role="main"]');
    if (main) main.style.removeProperty('margin-left');
  }

  function apply() {
    const on = settings.enabled;
    html.classList.toggle('cx-on', on);
    if (!on) {
      teardown();
      return;
    }

    const hidden = settings.rightPanel === 'hide';
    html.classList.add('cx-railed');
    html.classList.toggle('cx-collapsed', settings.rail === 'collapsed');
    html.classList.toggle('cx-expanded', settings.rail === 'expanded');
    html.classList.toggle('cx-no-panel', hidden);
    html.classList.toggle('cx-with-panel', !hidden);

    const capped = settings.feedWidth >= 480;
    html.classList.toggle('cx-capped', capped);
    if (capped) html.style.setProperty('--cx-feed-max', `${settings.feedWidth}px`);
    else html.style.removeProperty('--cx-feed-max');

    if (!document.body) return;

    ensureRail();

    if (hidden) {
      hideRightPanel();
    } else {
      clear('cx-gone');
      clear('cx-wide');
      clear('cx-fill');
    }

    hideFloat();
    syncRailWidth();
    offsetFeed();
    watchColumn();
    if (hidden) {
      widenChain();
      widenFeed();
    }
  }

  function setSettings(next) {
    settings = merge(DEFAULTS, next);
    saveSettings();
    apply();
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      apply();
    });
  }

  function start() {
    apply();
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
  }

  apply();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.settings) return;
      setSettings(changes.settings.newValue || {});
    });
    chrome.storage.local.get({ settings: null }, ({ settings: stored }) => {
      if (stored) {
        setSettings(stored);
        return;
      }
      saveSettings();
      chrome.storage.local.set({ settings });
    });
  } catch {
    /* extension context gone */
  }
})();
