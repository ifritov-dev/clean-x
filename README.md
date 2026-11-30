# Clean X

Chrome extension that reshapes x.com: icon-only left rail, no right panel, full-width feed.

## Screenshots

Same feed, same window size.

| x.com as it ships | With Clean X |
| --- | --- |
| <img src="docs/before.png" width="460" alt="x.com with its expanded left sidebar and a right panel holding search, Premium, Today's News and trends" /> | <img src="docs/after.png" width="460" alt="The same page with an icon rail, no right panel, and a feed that fills the freed width" /> |
| Expanded sidebar and a right panel of search, Premium, news and trends. | Icon rail, no right panel, and the feed uses the width that frees up. |

<img src="docs/popup.png" width="292" alt="The Clean X popup: an Enabled switch, Left sidebar Collapsed or Expanded, Right sidebar Hide or Show, Feed width Full or Compact, and the button checkboxes" />

Everything is set from the popup: on or off, rail mode, right panel, feed width, and which buttons the rail carries. It follows your system theme.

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
- **Floating corner buttons** (Grok, messages) hidden by their `aria-label` and `data-testid`, only outside posts. Nothing else on the page is matched by shape, so an unrelated widget in a corner stays visible.

Search lives on the magnifier once the right panel is gone. Everything else on the rail is opt-in from the popup.

## Settings

Everything lives in the popup and applies live, no reload:

| Setting | Values | What it does |
| --- | --- | --- |
| Enabled | on / off | Off restores X exactly as it ships. |
| Left sidebar | Collapsed / Expanded | Collapsed is an 88px icon rail. Expanded shows labels next to the icons and sizes itself to the longest label, between 190 and 275px. |
| Right sidebar | Hide / Show | Hide removes the trending/search panel and hands its space to the feed. Show keeps X's panel and the feed fills the space between rail and panel. |
| Feed width | Full / Compact | Full uses all remaining width. Compact caps the feed at 1000px and centres it. The cap holds with the right panel hidden or shown; the panel keeps its 350px and the feed takes what is left, up to 1000px. |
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

`--cx-rail` sizes the rail itself. `--cx-spacer` is how much room X's own layout reserves for it, and the script sets both at runtime: in Compact the spacer drops to 88px and an expanded rail widens over the centred feed's margin instead of pushing the feed aside. That overlay is capped at `OVERLAY_MAX` (420px) in `src/clean.js`, so on a window wider than about 1755px the rail stops growing and a gap opens between it and the feed.

The rail's contents are built in `ensureRail()` in `src/clean.js` if you want to add or drop icons. Icon path data lives in `src/icons.js` and was copied from X's own markup, so the glyphs match exactly.

## How it survives X's redeploys

X ships hashed CSS class names that change constantly, so nothing here keys off them.

- X's header is kept as an empty spacer and set to `pointer-events: none`, so nothing stacked above the rail can swallow its clicks.
- The right panel is removed structurally: the `sidebarColumn` node, its direct wrapper, and the siblings of the feed inside the app row. The walk stops there, so page chrome outside that row is never touched.
- X's `main` is itself a centred flex row, which leaves dead space either side of the feed; it is pinned to `flex-start` and the feed column grows to fill what is free.
- The timeline is widened by clearing constraints on its own wrappers, within four levels of `primaryColumn`. Anything inside a post is skipped, so quoted cards, polls and media keep their intended width.
- One layout pass runs 150ms after DOM changes settle, and immediately on a settings change, a resize or a route change. A route change passes at once because X restores the scroll position as it renders, and the feed has to already be at its final width by then.
- The rail keeps your name, handle and avatar when a route stops rendering X's sidebar links, rather than rebuilding itself around an empty account.
- The rail is the extension's own DOM at `z-index: 0`, under X's dialogs and drawers. It fades out while a dialog covers a good part of the screen, decided from the dialog's size, never from its presence: a menu X leaves mounted in the DOM does not switch the rail off.
- Settings live in `chrome.storage.local` only. Nothing is mirrored into the page's `localStorage`, which x.com can read and write.

## Tests

```bash
npm install
npm test
```

`test/run.mjs` loads the extension into Playwright's Chromium and drives the popup against `test/fixture.html` in the two shapes X has shipped: the right panel nested inside `main`, and beside it, which the runner produces by moving the panel. It covers every rail and panel combination, feed widths and overflow, the Compact cap with and without the panel, a window below the 700px breakpoint, button toggling, the Compact overlay, stacking under a page overlay, dialogs, post-internal widths, an unrelated fixed widget in a corner, the account line, the switch label, that nothing is written to page storage, and that disabling restores X untouched.

## Notes

No build step and no runtime dependencies. `playwright` is a dev dependency for the test suite only.
