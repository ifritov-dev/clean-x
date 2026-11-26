var CXSettings = (() => {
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
      post: true,
      profile: true,
    },
  };

  function merge(base, patch) {
    const next = { ...base, ...(patch || {}) };
    next.nav = { ...base.nav, ...((patch && patch.nav) || {}) };
    next.enabled = next.enabled !== false;
    next.rail = next.rail === 'expanded' ? 'expanded' : 'collapsed';
    next.rightPanel = next.rightPanel === 'show' ? 'show' : 'hide';
    next.feedWidth = Number(next.feedWidth) > 0 ? Number(next.feedWidth) : 0;
    return next;
  }

  function fromLegacy(state) {
    return merge(DEFAULTS, {
      enabled: state.enabled !== false,
      feedWidth: Number(state.feedMax) || 0,
    });
  }

  function load(callback) {
    chrome.storage.local.get({ settings: null, enabled: null, feedMax: null }, (state) => {
      if (state.settings) {
        if (state.enabled !== null || state.feedMax !== null) chrome.storage.local.remove(['enabled', 'feedMax']);
        callback(merge(DEFAULTS, state.settings));
        return;
      }
      const next = fromLegacy(state);
      chrome.storage.local.set({ settings: next }, () => chrome.storage.local.remove(['enabled', 'feedMax']));
      callback(next);
    });
  }

  return { DEFAULTS, merge, fromLegacy, load };
})();
