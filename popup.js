const { DEFAULTS, merge, fromLegacy } = window.CXSettings;

const switchEl = document.getElementById('enabled');
const radios = [...document.querySelectorAll('input[type="radio"]')];
const checks = [...document.querySelectorAll('input[data-nav]')];

function hydrate(settings) {
  switchEl.checked = settings.enabled;
  for (const radio of radios) {
    const value = radio.name === 'feedWidth' ? Number(radio.value) : radio.value;
    radio.checked = settings[radio.name] === value;
  }
  for (const check of checks) {
    check.checked = !!settings.nav[check.dataset.nav];
  }
}

function save(settings) {
  chrome.storage.local.set({ settings }, () => {
    if (chrome.runtime.lastError) console.warn('Clean X: settings not saved', chrome.runtime.lastError.message);
  });
}

chrome.storage.local.get({ settings: null, enabled: true, feedMax: 0 }, (state) => {
  const current = state.settings ? merge(DEFAULTS, state.settings) : fromLegacy(state);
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
