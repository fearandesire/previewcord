---
type: adr
status: accepted (amended by 0010)
date: 2026-05-26
related: [0002]
---

# 0003 — PNG via Playwright screenshot

## Decision Outcome

`renderToStaticMarkup(<Message/>)` → inline CSS + font document → `page.setContent()` → `locator('#root').screenshot()` → Buffer. Pooled Playwright browser, `deviceScaleFactor: 2`.

## Rejected

- **Satori:** flexbox-only layout engine, not pixel-identical, can't handle Discord's CSS.
- **node-canvas:** requires reimplementing the entire layout engine.
