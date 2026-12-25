---
type: adr
status: accepted
date: 2026-12-21
related: [0003]
---

# 0010 — Keep Chromium for PNG, measured; cut its install cost

## Context

Agents run the renderer on demand in arbitrary repos, so install size and cold start matter as much as fidelity. ADR 0003 rejected satori without numbers. `experiments/render-backend/` now measures Chromium (Playwright screenshot), satori+resvg and takumi on 11 payloads.

## Measurements

Pixel difference from the Chromium render (same fonts, 2x): satori median 1.24%, worst 37.89%; takumi median 1.80%, worst 8.46%. 7 of 11 fixtures exceed 1% on each engine. Causes: satori has no CSS grid; takumi's line boxes drift 1px per line and it ignores `overflow-wrap: anywhere`.

Cold install + first render in a clean `node:24-slim` container: Chromium with a downloaded headless shell 19.5-21.6 s install, 282 MB on disk, 0.9 s first render; Chromium reusing an installed Chrome 0.85 s first render with a 12.5 MB install; satori 1.2-1.7 s install, 39 MB, 0.4 s; takumi 0.7-1.4 s install, 10 MB, 0.12 s.

## Decision

Chromium stays the PNG engine, because Discord's client is Chromium and neither browserless engine is within 1% of it. Its cost is cut:

1. Depend on `playwright-core` (12.5 MB, no browser download on install) instead of `playwright`.
2. Find a browser in this order: `PREVIEWCORD_CHROME` or `PLAYWRIGHT_EXECUTABLE_PATH`, a Playwright-managed Chromium already in the cache, then an installed Chrome, Chromium or Edge at its standard path.
3. Only when none exists, download Playwright's headless shell once (about 20 s, 270 MB) — automatically from the CLI, opt-in (`installBrowser: true`) from the library.
4. HTML and JSON output never start a browser.

## Consequences

- A machine with Chrome renders the first PNG in under a second with no download.
- `--with-deps` system libraries and fonts are the caller's job on bare Linux containers; the error says so.
- Re-run the experiment when takumi fixes line metrics and `overflow-wrap`; it would cut cold start roughly 7x and install size 28x.
