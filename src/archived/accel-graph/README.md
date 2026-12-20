# NFSU2 Accel Meter

A small overlay just above the game's speedometer (bottom right): the **three
components of the car feed's acceleration vector**.

Built only on the game page's read-only `car` feed (`feeds.html`). Nothing is
modelled or estimated: the numbers are the feed's own `accel` vector, signed,
with light smoothing (~90 ms) for readability.

## What the numbers are

`accel` is a vector in the car's own axes, as the feed documents it:

```
accel: [x forward, y left, z up]   m/s²
```

- `x` - forward (positive while pulling, negative while braking/rolling back)
- `y` - left
- `z` - up (gravity left out by the game, so about -10 while falling)

`accel[0]` alone would be only the forward component, which is why all three are
shown.

There is no graph: |accel| is always positive and mixing it with signed
components in one small plot was misleading.

## Position and size

The panel is fixed to the viewport, right-aligned and just above the speedo. The
offsets are relative, so it follows any window size instead of one monitor; the
size itself is fixed.

## Panel

Drag it by the `accel · m/s²` header to move it anywhere (the position is
remembered in `localStorage`), and click the `–` button to minimize it to just
the header.

It also stays visible in full screen: the game puts `#stage` in the browser's top
layer, where no `z-index` can reach, so `panel.js` moves the panel inside the
fullscreen element while the game is full screen and back to the page after.
Only the header takes pointer events, so the panel never blocks the game.

In `accel.css`, tune if needed:

```css
--na-right: 1vw;    /* distance from the right edge */
--na-bottom: 45vh;  /* bottom edge, just above the speedometer */
```

## Install (Chrome / Edge, Manifest V3)

1. Build the unpacked extension: `npm install && npm run build` at the repo root.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. **Load unpacked** → pick `build/accel-graph/extension`.
5. Reload the game page (`https://nfsu2.xyz/...`). The overlay appears above the
   speedometer.

## Files

| File | What it does |
|---|---|
| `manifest.json` | MV3 manifest, content script on `nfsu2.xyz` |
| `feed.js` | sends `car-on`, re-sends until `feed-ready`, relays feed messages inside the extension |
| `accel.js` | the overlay and the values |
| `accel.css` | overlay styling (sizes pinned, page styles can't shift it) |

## Tuning

At the top of `accel.js`: `SMOOTH_MS` — smoothing of the three numbers (90 ms).
