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
      messages: false,
      grok: false,
      post: true,
      profile: true,
    },
  };

  const RAIL_ITEMS = [
    { key: 'home', href: '/home', label: 'Home', icon: 'home' },
    { key: 'explore', href: '/explore', label: 'Search', icon: 'explore' },
    { key: 'notifications', href: '/notifications', label: 'Notifications', icon: 'notifications' },
    { key: 'messages', href: '/messages', label: 'Messages', icon: 'chat' },
    { key: 'grok', href: '/i/grok', label: 'Grok', icon: 'grok' },
  ];

  const NATIVE_ENTRIES = {
    home: '[data-testid="AppTabBar_Home_Link"]',
    explore: '[data-testid="AppTabBar_Explore_Link"]',
    notifications: '[data-testid="AppTabBar_Notifications_Link"]',
    messages: '[data-testid="AppTabBar_DirectMessage_Link"]',
    grok: 'header a[href="/i/grok"]',
    profile: '[data-testid="AppTabBar_Profile_Link"]',
  };

  const NATIVE_HIDDEN = [
    '[data-testid="AppTabBar_More_Menu"]',
    '[data-testid="premium-signup-tab"]',
    'header a[href="/i/history"]',
    'header a[href="/i/calls"]',
    'header a[href^="/i/connect_people"]',
  ];

  const VIEWBOX = { grok: '0 0 33 32' };
  const html = document.documentElement;
  let settings = loadSettings();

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

  const hide = (el, cls = 'cx-hide') => el && el.classList.add(cls);
  function clear(cls) {
    for (const el of document.querySelectorAll('.' + cls)) el.classList.remove(cls);
  }

  function svg(name) {
    const data = ICONS[name];
    const paths = Array.isArray(data) ? data : [data];
    const box = VIEWBOX[name] || '0 0 24 24';
    return `<svg viewBox="${box}" aria-hidden="true">${paths.map((d) => `<path d="${d}"></path>`).join('')}</svg>`;
  }

  function profileLink() {
    const link = document.querySelector('[data-testid="AppTabBar_Profile_Link"]');
    return (link && link.getAttribute('href')) || '/';
  }

  function avatarUrl() {
    const acct = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    const img = acct && acct.querySelector('img');
    return img ? img.currentSrc || img.src || '' : '';
  }

  function removeRail() {
    const rail = document.querySelector('.cx-rail');
    if (rail) rail.remove();
  }

  function ensureRail() {
    const avatar = avatarUrl();
    const profile = profileLink();
    const items = RAIL_ITEMS.filter((item) => settings.nav[item.key]);
    const sig = JSON.stringify([items.map((i) => i.key), avatar, profile, settings.nav.post, settings.nav.profile]);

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
      parts.push(`<a class="cx-item" href="${item.href}" aria-label="${item.label}">${svg(item.icon)}</a>`);
    }
    if (settings.nav.post) {
      parts.push(`<a class="cx-post" href="/compose/post" aria-label="Post">${svg('post')}</a>`);
    }
    if (settings.nav.profile) {
      parts.push(`<a class="cx-avatar" href="${profile}" aria-label="Profile">${avatar ? `<img src="${avatar}" alt="">` : ''}</a>`);
    }
    rail.innerHTML = parts.join('');
  }

  function trimHeader() {
    for (const [key, selector] of Object.entries(NATIVE_ENTRIES)) {
      for (const el of document.querySelectorAll(selector)) el.classList.toggle('cx-hide', !settings.nav[key]);
    }
    for (const selector of NATIVE_HIDDEN) {
      for (const el of document.querySelectorAll(selector)) hide(el);
    }
    const post = document.querySelector('[data-testid="SideNav_NewTweet_Button"]');
    if (post) post.classList.toggle('cx-hide', !settings.nav.post);
  }

  function hideRightPanel() {
    const column = document.querySelector('[data-testid="primaryColumn"]');
    if (!column) return;

    for (const panel of document.querySelectorAll('[data-testid="sidebarColumn"]')) {
      hide(panel, 'cx-gone');
      let up = panel.parentElement;
      while (up && up !== document.body && !up.contains(column)) {
        hide(up, 'cx-gone');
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
        if (sibling !== node) hide(sibling, 'cx-gone');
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
        hide(sibling, 'cx-gone');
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

  function offsetFeed() {
    const main = document.querySelector('main[role="main"]');
    if (!main) return;
    const left = main.getBoundingClientRect().left;
    if (left >= 80) {
      main.style.removeProperty('margin-left');
      return;
    }
    main.style.setProperty('margin-left', `${88 - left}px`, 'important');
  }

  function widenChain() {
    if (!settings.enabled) return;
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
    if (!settings.enabled) return;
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

  let columnObserver = null;
  function watchColumn() {
    if (!window.ResizeObserver) return;
    const column = document.querySelector('[data-testid="primaryColumn"]');
    if (!column) return;
    if (columnObserver && columnObserver.target === column) return;
    if (columnObserver) columnObserver.ro.disconnect();
    const ro = new ResizeObserver(() => widenFeed());
    ro.observe(column);
    columnObserver = { ro, target: column };
  }

  function teardown() {
    if (columnObserver) {
      columnObserver.ro.disconnect();
      columnObserver = null;
    }
    for (const cls of ['cx-collapsed', 'cx-expanded', 'cx-right-hidden', 'cx-capped']) html.classList.remove(cls);
    clear('cx-hide');
    clear('cx-gone');
    clear('cx-wide');
    clear('cx-fill');
    removeRail();
    html.style.removeProperty('--cx-feed-max');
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

    html.classList.toggle('cx-collapsed', settings.rail === 'collapsed');
    html.classList.toggle('cx-expanded', settings.rail === 'expanded');
    html.classList.toggle('cx-right-hidden', settings.rightPanel === 'hide');

    const capped = settings.feedWidth >= 480;
    html.classList.toggle('cx-capped', capped);
    if (capped) html.style.setProperty('--cx-feed-max', `${settings.feedWidth}px`);
    else html.style.removeProperty('--cx-feed-max');

    if (!document.body) return;

    if (settings.rail === 'collapsed') ensureRail();
    else removeRail();

    trimHeader();
    if (settings.rightPanel === 'hide') hideRightPanel();
    else clear('cx-gone');

    hideFloat();
    offsetFeed();
    watchColumn();
    widenChain();
    widenFeed();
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

  const CHANGED = (changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    setSettings(changes.settings.newValue || {});
  };

  try {
    chrome.storage.onChanged.addListener(CHANGED);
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
