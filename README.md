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
- **Left rail replaced** by the extension's own 88px rail: X logo, Home, Search (Explore), a Post button, and your avatar at the bottom. X's stock header stays in the layout as an empty 88px spacer so the feed starts where the rail ends.
- **Feed** fills everything left over, and X's inner timeline column is stretched to match so the posts actually use the width.
- **Floating corner buttons** (Grok, messages) removed. They're found by hitting the bottom-right corner of the viewport with `elementFromPoint` and walking to the fixed wrapper, so no test id is needed.

Search lives on the magnifier once the right panel is gone. Notifications, chat, calls, Grok, history, Premium and the More menu are gone from the rail by request; navigate to them by URL if you need them.

## Feed width

The popup's **Feed width** picker has two values: **Full** (feed uses all the space right of the rail) and **Compact** (capped at 1000px and centred). The choice is stored per browser, not per tab, and applies live without a reload.

The rail width is a CSS variable at the top of `src/clean.css`:

```css
html.cx-on {
  --cx-rail: 88px;
}
```

The rail's contents are built in `ensureRail()` in `src/clean.js` if you want to add or drop icons. Icon path data lives in `src/icons.js` and was copied from X's own markup, so the glyphs match exactly.

## How it survives X's redeploys

X ships hashed CSS class names that change constantly, so nothing here keys off them.

- The right panel is removed structurally: the `sidebarColumn` node plus any wrapper around it that does not contain the feed, plus every sibling of the feed's ancestor chain. It works regardless of ids.
- The feed is widened by measuring: any block inside `primaryColumn` that is narrower than the column and at least 480px gets `max-width: none; width: 100%`, re-checked on a `ResizeObserver`.
- A `MutationObserver` re-applies after X re-renders on client-side navigation.
- The rail is the extension's own DOM, so X's layout changes cannot break it.

## Notes

No build step, no dependencies, no background script.
