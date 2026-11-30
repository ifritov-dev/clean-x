(() => {
  const S = window.CXSettings;
  const ICONS = window.ICONS;
  if (!S || !ICONS) return;

  const VIEWBOX = window.ICON_VIEWBOX || {};
  const { DEFAULTS, merge } = S;

  const BREAKPOINT = 700;
  const RAIL_COLLAPSED = 88;
  const RAIL_EXPANDED = 275;
  const OVERLAY_MAX = 420;
  const CAP_MIN = 480;
  const SETTLE = 150;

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

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const html = document.documentElement;
  let settings = merge(DEFAULTS, {});
  let columnObserver = null;
  let layoutKey = '';
  let settleTimer = null;
  let started = false;
  let lastAccount = null;
  let route = location.pathname;

  const $ = (selector) => document.querySelector(selector);

  function hide(el) {
    if (el) el.classList.add('cx-hide');
  }

  function clear(cls) {
    for (const el of document.querySelectorAll('.' + cls)) el.classList.remove(cls);
  }

  function makeIcon(name) {
    const data = ICONS[name];
    if (!data) return null;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', VIEWBOX[name] || '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of Array.isArray(data) ? data : [data]) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  }

  function makeEntry(className, href, label, iconName, text) {
    const a = document.createElement('a');
    a.className = className;
    a.href = href;
    a.setAttribute('aria-label', label);
    a.title = label;
    const icon = makeIcon(iconName);
    if (icon) a.appendChild(icon);
    if (text) {
      const span = document.createElement('span');
      span.textContent = text;
      a.appendChild(span);
    }
    return a;
  }

  /* X drops its account switcher and profile link on some routes, a post
     page for one. Keep the last real answer instead of rebuilding the rail
     around an empty account. */
  function account() {
    const switcher = $('[data-testid="SideNav_AccountSwitcher_Button"]');
    const img = switcher && switcher.querySelector('img');
    const profile = $('[data-testid="AppTabBar_Profile_Link"]');
    const next = {
      src: img ? img.currentSrc || img.src || '' : '',
      name: (img && img.getAttribute('alt')) || '',
      handle: (profile && profile.getAttribute('href')) || '/',
    };
    if (next.handle === '/' && !next.name) return lastAccount || next;
    lastAccount = next;
    return next;
  }

  function ensureRail() {
    const acct = account();
    const items = ITEMS.filter((item) => settings.nav[item.key]);
    const signature = JSON.stringify([items.map((i) => i.key), acct, settings.nav.post]);

    let rail = $('.cx-rail');
    if (!rail) {
      rail = document.createElement('nav');
      rail.className = 'cx-rail';
      rail.setAttribute('aria-label', 'Primary');
      document.body.appendChild(rail);
      rail.dataset.signature = '';
    }
    if (rail.dataset.signature === signature) return;
    rail.dataset.signature = signature;

    const nodes = [makeEntry('cx-logo', '/home', 'X', 'logo')];
    for (const item of items) {
      nodes.push(makeEntry('cx-item', item.key === 'profile' ? acct.handle : item.href, item.label, item.icon, item.label));
    }
    if (settings.nav.post) nodes.push(makeEntry('cx-post', '/compose/post', 'Post', 'post', 'Post'));

    const avatar = makeEntry('cx-avatar', acct.handle, 'Account', null, null);
    if (acct.src) {
      const img = document.createElement('img');
      img.src = acct.src;
      img.alt = '';
      avatar.appendChild(img);
    }
    const block = document.createElement('span');
    block.className = 'cx-acct';
    const name = document.createElement('b');
    name.textContent = acct.name || 'Account';
    const handle = document.createElement('i');
    handle.textContent = acct.handle.replace(/^\/+/, '@');
    block.append(name, handle);
    avatar.appendChild(block);
    nodes.push(avatar);

    rail.replaceChildren(...nodes);
  }

  /* Removes the right panel: the panel node, its direct wrapper, and the
     siblings of the feed inside the app row. Never walks further up. */
  function hidePanel() {
    const column = $('[data-testid="primaryColumn"]');
    if (!column) return;

    const main = column.closest('main[role="main"]') || column.closest('main');

    for (const panel of document.querySelectorAll('[data-testid="sidebarColumn"]')) {
      panel.classList.add('cx-gone');
      const wrapper = panel.parentElement;
      if (wrapper && wrapper !== main && !wrapper.contains(column) && !wrapper.contains(main)) {
        wrapper.classList.add('cx-gone');
      }
    }

    if (!main) return;

    let node = column;
    while (node && node !== main) {
      const parent = node.parentElement;
      if (!parent) break;
      for (const sibling of parent.children) {
        if (sibling !== node) sibling.classList.add('cx-gone');
      }
      node = parent;
    }

    const row = main.parentElement;
    if (!row || row === document.body) return;
    for (const sibling of row.children) {
      if (sibling === main) continue;
      if (sibling.matches('header[role="banner"], script, style, template, #layers')) continue;
      if (sibling.contains(main) || sibling.contains(column)) continue;
      if (sibling.querySelector('[role="dialog"]')) continue;
      sibling.classList.add('cx-gone');
    }
  }

  /* Fades the rail only for a dialog that is really on screen. Anything
     merely mounted, hidden or small stays out of the way, so a menu X leaves
     in the DOM cannot switch the rail off. */
  function fadeForDialog() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let obscured = false;
    for (const el of document.querySelectorAll('[role="dialog"]')) {
      if (el.getAttribute('aria-hidden') === 'true') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width >= vw * 0.4 && rect.height >= vh * 0.4) {
        obscured = true;
        break;
      }
    }
    html.classList.toggle('cx-obscured', obscured);
  }

  function hideFloating() {
    for (const el of document.querySelectorAll('[aria-label="Grok"], [aria-label="Messages"], [aria-label="Chat"], [data-testid="GrokDrawer"]')) {
      if (el.closest('article') || el.closest('nav')) continue;
      hide(el);
    }
  }

  /* Reserves space for the rail inside X's own layout and sizes our rail to
     match it. In compact mode an expanded rail overlays the centred feed's
     margin instead of pushing the feed aside. */
  function sizeRail() {
    const rail = $('.cx-rail');
    const header = $('header[role="banner"]');
    if (!rail || !header || !document.body) return;

    const wide = window.innerWidth >= BREAKPOINT;
    let reserve = wide ? (settings.rail === 'expanded' ? RAIL_EXPANDED : RAIL_COLLAPSED) : 0;
    let width = reserve;

    if (wide && settings.rail === 'expanded' && settings.feedWidth >= CAP_MIN && settings.rightPanel === 'hide') {
      /* where a centred capped feed starts once only the collapsed rail is
         reserved, so the overlay never shifts the feed it covers */
      const feedLeft = Math.round((window.innerWidth + RAIL_COLLAPSED - settings.feedWidth) / 2);
      reserve = feedLeft <= OVERLAY_MAX ? RAIL_COLLAPSED : OVERLAY_MAX;
      width = Math.max(RAIL_COLLAPSED, Math.min(OVERLAY_MAX, feedLeft));
    }

    html.style.setProperty('--cx-spacer', `${reserve}px`);
    if (rail.dataset.width !== String(width)) {
      rail.dataset.width = String(width);
      rail.style.setProperty('width', `${width}px`, 'important');
    }
  }

  /* X lays its shell out with its own centring; correct the feed's start once
     per viewport/spacer change rather than on every pass. */
  function alignFeed() {
    const main = $('main[role="main"]');
    if (!main) return;
    if (window.innerWidth < BREAKPOINT) {
      main.style.removeProperty('margin-left');
      layoutKey = '';
      return;
    }
    const spacer = parseInt(getComputedStyle(html).getPropertyValue('--cx-spacer'), 10) || 0;
    const key = `${window.innerWidth}|${spacer}`;
    if (key === layoutKey) return;
    layoutKey = key;

    main.style.removeProperty('margin-left');
    const left = main.getBoundingClientRect().left;
    if (Math.abs(left - spacer) <= 2) return;
    main.style.setProperty('margin-left', `${spacer - left}px`, 'important');
  }

  /* Grows the timeline column's own wrappers. Anything inside a post is left
     alone so narrow cards and media keep their width. */
  function expandTimeline() {
    const column = $('[data-testid="primaryColumn"]');
    if (!column) return;
    const full = column.clientWidth;
    if (!full) return;

    let level = [...column.children];
    for (let depth = 0; depth < 4 && level.length; depth++) {
      const next = [];
      for (const el of level) {
        if (el.tagName === 'DIV' && !el.closest('article') && !el.closest('[data-testid="cellInnerDiv"]')) {
          const width = el.getBoundingClientRect().width;
          if (width >= 300 && width < full - 24) el.classList.add('cx-wide');
        }
        next.push(...el.children);
      }
      level = next;
    }
  }

  /* Wrappers between the feed and the page edge need to fill the width. */
  function fillAncestors() {
    const column = $('[data-testid="primaryColumn"]');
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

  function watchColumn() {
    if (!window.ResizeObserver) return;
    const column = $('[data-testid="primaryColumn"]');
    if (!column) return;
    if (columnObserver && columnObserver.target === column) return;
    if (columnObserver) columnObserver.ro.disconnect();

    const ro = new ResizeObserver(() => {
      if (!settings.enabled || settings.rightPanel !== 'hide') return;
      expandTimeline();
    });
    ro.observe(column);
    columnObserver = { ro, target: column };
  }

  function teardown() {
    if (columnObserver) {
      columnObserver.ro.disconnect();
      columnObserver = null;
    }
    for (const cls of ['cx-railed', 'cx-collapsed', 'cx-expanded', 'cx-no-panel', 'cx-with-panel', 'cx-capped', 'cx-obscured']) {
      html.classList.remove(cls);
    }
    clear('cx-hide');
    clear('cx-gone');
    clear('cx-wide');
    clear('cx-fill');
    const rail = $('.cx-rail');
    if (rail) rail.remove();
    html.style.removeProperty('--cx-feed-max');
    html.style.removeProperty('--cx-spacer');
    layoutKey = '';
    const main = $('main[role="main"]');
    if (main) main.style.removeProperty('margin-left');
  }

  function applyClasses() {
    const on = settings.enabled;
    html.classList.toggle('cx-on', on);
    if (!on) {
      teardown();
      return false;
    }

    const hidden = settings.rightPanel === 'hide';
    html.classList.add('cx-railed');
    html.classList.toggle('cx-collapsed', settings.rail === 'collapsed');
    html.classList.toggle('cx-expanded', settings.rail === 'expanded');
    html.classList.toggle('cx-no-panel', hidden);
    html.classList.toggle('cx-with-panel', !hidden);

    const capped = settings.feedWidth >= CAP_MIN;
    html.classList.toggle('cx-capped', capped);
    if (capped) html.style.setProperty('--cx-feed-max', `${settings.feedWidth}px`);
    else html.style.removeProperty('--cx-feed-max');
    return true;
  }

  function apply() {
    if (!applyClasses()) return;
    if (!document.body) return;

    ensureRail();
    if (settings.rightPanel === 'hide') {
      hidePanel();
    } else {
      clear('cx-gone');
      clear('cx-wide');
      clear('cx-fill');
    }
    hideFloating();
    fadeForDialog();
    sizeRail();
    alignFeed();
    watchColumn();
    if (settings.rightPanel === 'hide') {
      fillAncestors();
      expandTimeline();
    }
  }

  /* A route change re-renders the feed at X's own width. Laying out now, in
     the mutation batch that follows the swap, keeps the feed at its final
     width in the same frame X restores the scroll position, instead of
     resizing it underneath X a moment later. */
  function schedule() {
    if (location.pathname !== route) {
      route = location.pathname;
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = null;
      apply();
      return;
    }
    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settleTimer = null;
      apply();
    }, SETTLE);
  }

  function start() {
    if (started) return;
    started = true;
    apply();

    new MutationObserver((records) => {
      for (const record of records) {
        const target = record.target;
        if (target instanceof Element && target.closest('.cx-rail')) continue;
        schedule();
        return;
      }
    }).observe(document.documentElement, { childList: true, subtree: true });

    window.addEventListener('resize', () => {
      layoutKey = '';
      schedule();
    });
  }

  function setSettings(next, persist = true) {
    settings = merge(DEFAULTS, next);
    if (persist) chrome.storage.local.set({ settings });
    apply();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.settings) return;
      setSettings(changes.settings.newValue || {}, false);
    });
    S.load((next) => setSettings(next, false));
  } catch {
    /* extension context gone */
  }
})();
