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

const switchEl = document.getElementById('enabled');
const radios = [...document.querySelectorAll('input[type="radio"]')];
const checks = [...document.querySelectorAll('input[data-nav]')];

function merge(base, patch) {
  return { ...base, ...patch, nav: { ...base.nav, ...(patch.nav || {}) } };
}

function hydrate(settings) {
  switchEl.checked = settings.enabled;
  for (const radio of radios) {
    radio.checked = String(settings[radio.name]) === radio.value;
  }
  for (const check of checks) {
    check.checked = !!settings.nav[check.dataset.nav];
  }
}

function save(settings) {
  chrome.storage.local.set({ settings });
}

chrome.storage.local.get({ settings: null, enabled: true, feedMax: 0 }, (state) => {
  const settings = state.settings
    ? merge(DEFAULTS, state.settings)
    : merge(DEFAULTS, { enabled: state.enabled, feedWidth: Number(state.feedMax) || 0 });

  const current = settings;
  hydrate(current);
  if (!state.settings) save(current);

  switchEl.addEventListener('change', () => {
    current.enabled = switchEl.checked;
    save(current);
  });

  for (const radio of radios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      current[radio.name] = radio.name === 'feedWidth' ? Number(radio.value) : radio.value;
      save(current);
    });
  }

  for (const check of checks) {
    check.addEventListener('change', () => {
      current.nav[check.dataset.nav] = check.checked;
      save(current);
    });
  }
});
