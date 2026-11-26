(() => {
  const STORE_KEY = 'cx:on';
  const html = document.documentElement;

  let enabled = true;
  let feedMax = 0;
  try {
    enabled = localStorage.getItem(STORE_KEY) !== '0';
    feedMax = Number(localStorage.getItem('cx:max')) || 0;
  } catch {
    enabled = true;
  }

  const hide = (el) => el && el.classList.add('cx-hide');
  const clear = (cls) => {
    for (const el of document.querySelectorAll('.' + cls)) el.classList.remove(cls);
  };

  function svg(paths) {
    const d = Array.isArray(paths) ? paths : [paths];
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${d.map((p) => `<path d="${p}"></path>`).join('')}</svg>`;
  }

  function profileLink() {
    const link = document.querySelector('[data-testid="AppTabBar_Profile_Link"]');
    return (link && link.getAttribute('href')) || '/';
  }

  function avatarUrl() {
    const acct = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    const img = acct && acct.querySelector('img');
    if (!img) return '';
    return img.currentSrc || img.src || '';
  }

  function ensureRail() {
    const avatar = avatarUrl();
    const profile = profileLink();
    const sig = avatar + '|' + profile;

    let rail = document.querySelector('.cx-rail');
    if (!rail) {
      rail = document.createElement('nav');
      rail.className = 'cx-rail';
      rail.setAttribute('aria-label', 'Primary');
      document.body.appendChild(rail);
    }
    if (rail.dataset.sig === sig) return;
    rail.dataset.sig = sig;

    rail.innerHTML = [
      `<a class="cx-logo" href="/home" aria-label="X">${svg(ICONS.logo)}</a>`,
      `<a class="cx-item" href="/home" aria-label="Home">${svg(ICONS.home)}</a>`,
      `<a class="cx-item" href="/explore" aria-label="Search and explore">${svg(ICONS.explore)}</a>`,
      `<a class="cx-post" href="/compose/post" aria-label="Post">${svg(ICONS.post)}</a>`,
      `<a class="cx-avatar" href="${profile}" aria-label="Profile">` +
        (avatar ? `<img src="${avatar}" alt="">` : '') +
        `</a>`,
    ].join('');
  }

  function hideRightPanel() {
    const column = document.querySelector('[data-testid="primaryColumn"]');
    if (!column) return;

    for (const panel of document.querySelectorAll('[data-testid="sidebarColumn"]')) {
      hide(panel);
      let up = panel.parentElement;
      while (up && up !== document.body && !up.contains(column)) {
        hide(up);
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
        if (sibling !== node) hide(sibling);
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
        hide(sibling);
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

  function applyFeedMax(value) {
    feedMax = Number(value) || 0;
    if (feedMax >= 480) {
      html.classList.add('cx-capped');
      html.style.setProperty('--cx-feed-max', `${feedMax}px`);
    } else {
      html.classList.remove('cx-capped');
      html.style.removeProperty('--cx-feed-max');
    }
    try {
      localStorage.setItem('cx:max', String(feedMax));
    } catch {
      /* storage blocked */
    }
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

  function apply() {
    if (!enabled) return;
    if (document.body) ensureRail();
    hideRightPanel();
    hideFloat();
    offsetFeed();
    watchColumn();
    widenChain();
    widenFeed();
  }

  function setEnabled(next) {
    enabled = next;
    html.classList.toggle('cx-on', next);
    try {
      localStorage.setItem(STORE_KEY, next ? '1' : '0');
    } catch {
      /* storage blocked */
    }
    if (next) {
      applyFeedMax(feedMax);
      apply();
    } else {
      clear('cx-hide');
      clear('cx-wide');
      const rail = document.querySelector('.cx-rail');
      if (rail) rail.remove();
      const main = document.querySelector('main[role="main"]');
      if (main) main.style.removeProperty('margin-left');
      html.classList.remove('cx-capped');
    }
  }

  html.classList.toggle('cx-on', enabled);
  applyFeedMax(feedMax);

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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  try {
    chrome.storage.local.get({ enabled: true, feedMax: 0 }, (state) => {
      if (state.enabled !== enabled) setEnabled(state.enabled);
      if (Number(state.feedMax) !== feedMax) {
        applyFeedMax(state.feedMax);
        apply();
      }
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.enabled && changes.enabled.newValue !== enabled) setEnabled(changes.enabled.newValue);
      if (changes.feedMax && Number(changes.feedMax.newValue) !== feedMax) {
        applyFeedMax(changes.feedMax.newValue);
        apply();
      }
    });
  } catch {
    /* extension context gone */
  }
})();
