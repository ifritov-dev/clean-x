# Clean X

Chrome extension that reshapes x.com: icon-only left rail, no right panel, full-width feed.

## Install

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this folder (`clean-x`)
4. Open or reload `x.com`

After editing any file here, press the reload arrow on the extension card, then reload the page.

The toolbar icon opens a popup styled like X: an on/off switch and a Full/Compact feed width control, both in X's palette and type, dark or light following the system. Off restores X's normal layout instantly, no reload needed. The switch only covers tabs that reload after the change.

## What it changes

- **Right panel removed**: search box, Subscribe to Premium, Today's News, What's happening, footer.
- **Left rail replaced** by the extension's own rail: X logo, the buttons you enable, a Post button, and your account at the bottom. X's stock header stays in the layout as an empty spacer of the same width so the feed starts where the rail ends.
- **Feed** fills everything left over, and X's inner timeline column is stretched to match so the posts actually use the width.
- **Floating corner buttons** (Grok, messages) removed. They're found by hitting the bottom-right corner of the viewport with `elementFromPoint` and walking to the fixed wrapper, so no test id is needed.

Search lives on the magnifier once the right panel is gone. Everything else on the rail is opt-in from the popup.

## Settings

Everything lives in the popup and applies live, no reload:

| Setting | Values | What it does |
| --- | --- | --- |
| Enabled | on / off | Off restores X exactly as it ships. |
| Left sidebar | Collapsed / Expanded | Collapsed is an 88px icon rail. Expanded shows labels next to the icons and sizes itself to the longest label, between 190 and 275px. |
| Right sidebar | Hide / Show | Hide removes the trending/search panel and hands its space to the feed. Show keeps X's panel and the feed fills the space between rail and panel. |
| Feed width | Full / Compact | Full uses all remaining width. Compact caps the feed at 1000px and centres it. Ignored while the right panel is shown. |
| Buttons | checkboxes | Home, Search, Notifications, Follow, Messages, Calls, Grok, History, Premium, Profile, Post. Unchecked buttons disappear from the rail. |

The rail is the extension's own DOM in both modes. X's header stays in the page as a spacer of the same width so the feed starts exactly where the rail ends. That avoids X's own sidebar entirely, which is why nothing shifts when buttons are removed.

The rail widths are CSS variables at the top of `src/clean.css`:

```css
html.cx-on {
  --cx-rail: 88px;
  --cx-spacer: 88px;
}
html.cx-on.cx-expanded {
  --cx-rail: 275px;
  --cx-spacer: 275px;
}
```

`--cx-rail` sizes the rail itself. `--cx-spacer` is how much room X's own layout reserves for it, and the script sets both at runtime: in Compact the spacer drops to 88px and an expanded rail widens over the centred feed's margin instead of pushing the feed aside.

The rail's contents are built in `ensureRail()` in `src/clean.js` if you want to add or drop icons. Icon path data lives in `src/icons.js` and was copied from X's own markup, so the glyphs match exactly.

## How it survives X's redeploys

X ships hashed CSS class names that change constantly, so nothing here keys off them.

- The right panel is removed structurally: the `sidebarColumn` node, its direct wrapper, and the siblings of the feed inside the app row. The walk stops there, so page chrome outside that row is never touched.
- X's `main` is itself a centred flex row, which leaves dead space either side of the feed; it is pinned to `flex-start` and the feed column grows to fill what is free.
- The timeline is widened by clearing constraints on its own wrappers, within four levels of `primaryColumn`. Anything inside a post is skipped, so quoted cards, polls and media keep their intended width.
- One layout pass runs 150ms after DOM changes settle, and immediately on a settings change or a resize, so a busy timeline never triggers it per frame.
- The rail is the extension's own DOM at `z-index: 0`, under X's dialogs and drawers, and it fades out while a dialog is open.
- Settings live in `chrome.storage.local` only. Nothing is mirrored into the page's `localStorage`, which x.com can read and write.

## Tests

```bash
npm install
npm test
```

`test/run.mjs` loads the extension into Playwright's Chromium and drives the popup against two fixtures: one with the right panel nested inside `main`, one with it beside `main`, which are the two shapes X has shipped. It covers every rail and panel combination at 1440px, feed widths and overflow, button toggling, the Compact overlay, stacking under a page overlay, dialogs, post-internal widths, and that disabling restores X untouched.

## Notes

No build step and no runtime dependencies. `playwright` is a dev dependency for the test suite only.
