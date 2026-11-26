const enabled = document.getElementById('enabled');
const radios = [...document.querySelectorAll('input[name="feedMax"]')];

chrome.storage.local.get({ enabled: true, feedMax: 0 }, (state) => {
  enabled.checked = state.enabled;
  const current = Number(state.feedMax) || 0;
  for (const radio of radios) radio.checked = Number(radio.value) === current;
});

enabled.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: enabled.checked });
});

for (const radio of radios) {
  radio.addEventListener('change', () => {
    if (radio.checked) chrome.storage.local.set({ feedMax: Number(radio.value) });
  });
}
