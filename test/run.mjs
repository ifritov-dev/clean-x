import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VW = 1440;
const PANEL_WIDTH = 350;
const URL = 'https://x.com/fixture.html';
const SHAPES = [
  { name: 'panel in main', move: false },
  { name: 'panel beside main', move: true },
];

function extensionId(root) {
  const hash = createHash('sha256').update(root).digest('hex').slice(0, 32);
  return [...hash].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

const EXT_ID = extensionId(ROOT);
const PROFILE = path.join(os.tmpdir(), `clean-x-test-${process.pid}`);
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

fs.rmSync(PROFILE, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(PROFILE, {
  headless: true,
  channel: 'chromium',
  viewport: { width: VW, height: 900 },
  args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`],
});

const popup = await ctx.newPage();
await popup.goto(`chrome-extension://${EXT_ID}/popup.html`);
await popup.evaluate(() => chrome.storage.local.clear());

const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

await ctx.route(URL, (route) =>
  route.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(ROOT, 'test', 'fixture.html'), 'utf8') })
);

const measure = () =>
  page.evaluate(() => {
    const rect = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      return { left: Math.round(box.left), width: Math.round(box.width), shown: getComputedStyle(el).display !== 'none' };
    };
    const span = document.querySelector('.cx-rail .cx-item span');
    return {
      vw: window.innerWidth,
      rail: rect('.cx-rail'),
      feed: rect('[data-testid="primaryColumn"]'),
      panel: rect('[data-testid="sidebarColumn"]'),
      media: rect('.tw-media'),
      spacer: getComputedStyle(document.documentElement).getPropertyValue('--cx-spacer').trim(),
      items: [...document.querySelectorAll('.cx-rail .cx-item')].map((a) => a.getAttribute('href')),
      labelDisplay: span ? getComputedStyle(span).display : null,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      mainMargin: document.querySelector('main[role="main"]').style.marginLeft,
      classes: document.documentElement.className,
    };
  });

const open = async (shape = SHAPES[0]) => {
  await page.goto(URL);
  if (shape.move) {
    await page.evaluate(() => {
      const main = document.querySelector('main[role="main"]');
      main.parentElement.appendChild(document.querySelector('.sidebar-wrap'));
    });
  }
  await page.waitForTimeout(600);
};
const setRadio = async (id) => {
  await popup.click(`label[for="${id}"]`);
  await page.waitForTimeout(450);
};
const setCheck = async (key, on) => {
  const selector = `input[data-nav="${key}"]`;
  if (on) await popup.check(selector);
  else await popup.uncheck(selector);
  await page.waitForTimeout(450);
};
const setView = async (v) => {
  await page.setViewportSize({ width: v, height: 900 });
  await page.waitForTimeout(300);
};

const railClickable = async () => {
  const spot = await page.evaluate(() => {
    const link = document.querySelector('.cx-rail .cx-item');
    window.__railClicks = 0;
    link.addEventListener('click', (e) => {
      e.preventDefault();
      window.__railClicks += 1;
    }, { once: true });
    const box = link.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.click(spot.x, spot.y);
  await page.waitForTimeout(120);
  return page.evaluate(() => window.__railClicks === 1);
};

for (const shape of SHAPES) {
  for (const [rail, panel, spacer, panelShown] of [
    ['collapsed', 'hide', 88, false],
    ['collapsed', 'show', 88, true],
    ['expanded', 'hide', 275, false],
    ['expanded', 'show', 275, true],
  ]) {
    await popup.click(`label[for="rail-${rail}"]`);
    await popup.click(`label[for="right-${panel}"]`);
    await popup.click('label[for="w-full"]');
    await open(shape);
    const m = await measure();
    const expected = VW - spacer - (panelShown ? PANEL_WIDTH : 0);
    check(
      `${shape.name} ${rail}/${panel}: feed ${expected}px, no overflow`,
      Math.abs(m.feed.width - expected) <= 2 && m.overflow === 0 && m.panel.shown === panelShown,
      `feed=${m.feed.width} spacer=${m.spacer}`
    );
  }
}

await popup.click('label[for="rail-collapsed"]');
await popup.click('label[for="right-hide"]');
await popup.click('label[for="w-full"]');
await open();
const base = await measure();

check('default rail is 88px with home, search and profile', base.rail.width === 88 && JSON.stringify(base.items) === JSON.stringify(['/home', '/explore', '/daniel']));
check('collapsed hides labels', base.labelDisplay === 'none');
const nativeNavVisible = await page.evaluate(() => !!document.querySelector('header[role="banner"] nav a')?.getClientRects().length);
check('native sidebar is out of the layout', nativeNavVisible === false);
check('post and avatar render', await page.evaluate(() => !!document.querySelector('.cx-rail .cx-post') && !!document.querySelector('.cx-rail .cx-avatar img')));
check('rail links carry titles', (await page.getAttribute('.cx-rail .cx-item', 'title')) === 'Home');

await setCheck('notifications', true);
const withNotifications = await measure();
check('notification button appears when enabled', withNotifications.items.includes('/notifications'));
await setCheck('home', false);
const withoutHome = await measure();
check('home button disappears when unchecked', !withoutHome.items.includes('/home'));
await setCheck('home', true);
await setCheck('notifications', false);

await setRadio('rail-expanded');
const expanded = await measure();
check('expanded shows labels and a 275px rail', expanded.rail.width === 275 && expanded.labelDisplay !== 'none');
const handleText = await page.textContent('.cx-rail .cx-acct i');
check('expanded account line reads @handle', handleText === '@daniel', handleText);

await setRadio('w-compact');
const expandedCompact = await measure();
check(
  'expanded compact: rail ends where the feed starts',
  expandedCompact.feed.width === 1000 && expandedCompact.rail.width === expandedCompact.feed.left,
  `rail=${expandedCompact.rail.width} feed=${expandedCompact.feed.left}`
);

await setRadio('rail-collapsed');
const compact = await measure();
check('collapsed compact keeps an 88px rail', compact.rail.width === 88 && compact.feed.width === 1000);

await setRadio('right-show');
const compactPanel = await measure();
check('compact still caps the feed with the panel shown', compactPanel.feed.width === 1000 && compactPanel.overflow === 0, `feed=${compactPanel.feed.width}`);

await setView(1000);
await open();
const narrowPanel = await measure();
check(
  'panel shown on a narrow window does not overflow',
  narrowPanel.overflow === 0 && narrowPanel.panel.width === PANEL_WIDTH,
  `overflow=${narrowPanel.overflow} feed=${narrowPanel.feed.width}`
);

await setView(600);
await open();
const tiny = await measure();
const tinyNatural = await page.evaluate(() => Math.round(document.querySelector('main[role="main"]').getBoundingClientRect().left));
check(
  'below the breakpoint the feed is not repositioned',
  tiny.mainMargin === '' && tinyNatural === 275 && tiny.rail.shown === false,
  `margin=${tiny.mainMargin || 'none'} left=${tinyNatural}`
);

await setView(VW);
await popup.click('label[for="right-hide"]');
await popup.click('label[for="w-full"]');
await open();

const widget = await page.evaluate(async () => {
  const el = document.createElement('div');
  el.id = 'third-party-widget';
  el.style.cssText = 'position:fixed;right:20px;bottom:20px;width:120px;height:60px;background:#fff;z-index:999';
  el.innerHTML = '<svg width="16" height="16"><circle cx="8" cy="8" r="6"/></svg><span>Cookies</span>';
  document.body.appendChild(el);
  await new Promise((r) => setTimeout(r, 500));
  return getComputedStyle(el).display;
});
check('a fixed widget in the corner is left alone', widget !== 'none', `display=${widget}`);

const scrim = await page.evaluate(() => {
  const layers = document.getElementById('layers');
  layers.style.pointerEvents = 'auto';
  layers.style.zIndex = '1';
  const cover = document.createElement('div');
  cover.id = 'audit-scrim';
  cover.style.cssText = 'position:fixed;inset:0;z-index:5;pointer-events:auto;background:rgba(0,0,0,.6)';
  layers.appendChild(cover);
  const hit = document.elementFromPoint(45, 400);
  return { overRail: hit ? hit.id || hit.tagName : null, railZ: getComputedStyle(document.querySelector('.cx-rail')).zIndex };
});
check('rail sits behind page overlays', scrim.overRail === 'audit-scrim', `hit=${scrim.overRail} z=${scrim.railZ}`);
await page.evaluate(() => {
  document.getElementById('audit-scrim')?.remove();
  const layers = document.getElementById('layers');
  layers.style.removeProperty('pointer-events');
  layers.style.removeProperty('z-index');
});
check('rail responds to a click', await railClickable());
check(
  'a menu or dialog left in the DOM does not switch the rail off',
  await page.evaluate(async () => {
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.style.display = 'none';
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.style.display = 'none';
    document.body.append(menu, dialog);
    await new Promise((r) => setTimeout(r, 400));
    return true;
  }) && (await railClickable()) && (await page.evaluate(() => {
    document.querySelectorAll('[role="menu"], [role="dialog"]').forEach((el) => el.remove());
    return true;
  }))
);
check(
  'a page element stacked above the rail does not eat the clicks',
  await page.evaluate(async () => {
    const header = document.querySelector('header[role="banner"]');
    header.style.position = 'relative';
    header.style.zIndex = '3';
    header.style.height = '100vh';
    await new Promise((r) => setTimeout(r, 400));
    return true;
  }) && (await railClickable())
);
check(
  'rail hides while a dialog is open',
  await page.evaluate(async () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.style.cssText = 'position:fixed;top:0;left:0;width:60vw;height:60vh';
    document.body.appendChild(dialog);
    await new Promise((r) => setTimeout(r, 400));
    const rail = getComputedStyle(document.querySelector('.cx-rail'));
    const hidden = rail.opacity === '0' && rail.visibility === 'hidden';
    dialog.remove();
    return hidden;
  })
);

const accountOnPost = await page.evaluate(async () => {
  document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]')?.remove();
  document.querySelector('[data-testid="AppTabBar_Profile_Link"]')?.remove();
  await new Promise((r) => setTimeout(r, 500));
  return {
    name: document.querySelector('.cx-rail .cx-acct b')?.textContent,
    handle: document.querySelector('.cx-rail .cx-acct i')?.textContent,
    href: [...document.querySelectorAll('.cx-rail .cx-item')].pop()?.getAttribute('href'),
    avatar: !!document.querySelector('.cx-rail .cx-avatar img'),
  };
});
check(
  'the rail keeps your account on a page without X sidebar links',
  accountOnPost.name === 'daniel' && accountOnPost.handle === '@daniel' && accountOnPost.href === '/daniel' && accountOnPost.avatar,
  JSON.stringify(accountOnPost)
);

const routePass = await page.evaluate(async () => {
  const column = document.querySelector('[data-testid="primaryColumn"]');
  const inner = column.querySelector('.timeline');
  const clone = inner.cloneNode(true);
  clone.classList.remove('cx-wide');
  clone.querySelectorAll('.cx-wide').forEach((el) => el.classList.remove('cx-wide'));
  clone.style.maxWidth = '600px';
  history.pushState({}, '', '/someone/status/1');
  inner.replaceWith(clone);
  const frame = await new Promise((r) =>
    requestAnimationFrame(() =>
      r({
        wide: clone.classList.contains('cx-wide'),
        width: Math.round(clone.getBoundingClientRect().width),
      })
    )
  );
  history.pushState({}, '', '/fixture.html');
  return frame;
});
check('a route change lays the feed out in the same frame', routePass.wide && routePass.width > 1000, JSON.stringify(routePass));

const widen = await page.evaluate(async () => {
  const body = document.querySelector('.tw-body');
  const card = document.createElement('div');
  card.style.cssText = 'width:600px;height:60px;background:#222;border-radius:16px';
  body.appendChild(card);
  await new Promise((r) => setTimeout(r, 400));
  return {
    cardWidth: Math.round(card.getBoundingClientRect().width),
    cardWidened: card.classList.contains('cx-wide'),
    timelineWidth: Math.round(document.querySelector('.timeline').getBoundingClientRect().width),
    feedWidth: Math.round(document.querySelector('[data-testid="primaryColumn"]').getBoundingClientRect().width),
  };
});
check('posts keep their own block widths', widen.cardWidth === 600 && widen.cardWidened === false, `card=${widen.cardWidth}`);
check('timeline wrapper still fills the feed', widen.timelineWidth > widen.feedWidth * 0.9, `timeline=${widen.timelineWidth} feed=${widen.feedWidth}`);

check('page storage is never written', await page.evaluate(() => localStorage.length === 0));

await popup.uncheck('#enabled');
await page.waitForTimeout(500);
const disabled = await page.evaluate(() => ({
  classes: document.documentElement.className,
  rail: !!document.querySelector('.cx-rail'),
  header: Math.round(document.querySelector('header[role="banner"]').getBoundingClientRect().width),
  panel: !!document.querySelector('[data-testid="sidebarColumn"]')?.getClientRects().length,
  feed: Math.round(document.querySelector('[data-testid="primaryColumn"]').getBoundingClientRect().width),
  leftovers: document.querySelectorAll('.cx-hide, .cx-gone, .cx-wide, .cx-fill').length,
  margin: document.querySelector('main[role="main"]').style.marginLeft,
}));
check(
  'disable restores X exactly',
  disabled.classes === '' && !disabled.rail && disabled.header === 275 && disabled.panel && disabled.feed === 600 && disabled.leftovers === 0 && !disabled.margin,
  JSON.stringify(disabled)
);
await popup.check('#enabled');
await page.waitForTimeout(400);

const popupSize = await popup.evaluate(() => ({
  width: Math.round(document.body.getBoundingClientRect().width),
  height: Math.round(document.body.getBoundingClientRect().height),
}));
check('popup fits under 600px', popupSize.height <= 600 && popupSize.width === 320, JSON.stringify(popupSize));
const switchLabel = await popup.evaluate(() => {
  const el = document.getElementById('enabled');
  return { labels: el.labels.length, text: el.labels[0]?.textContent.trim() };
});
check('the Enabled switch has a label', switchLabel.labels === 1 && switchLabel.text === 'Enabled', JSON.stringify(switchLabel));
check('no page errors', pageErrors.length === 0, pageErrors.join('; '));

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await ctx.close();
process.exit(failed ? 1 : 0);
