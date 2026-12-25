---
type: adr
status: accepted
date: 2026-05-26
related: [0003, 0005]
---

# 0002 — Hand-crafted DOM/CSS rendering

## Context

How to render Discord message fidelity in React: hand-craft DOM/CSS, use canvas, or wrap existing web components.

## Decision Outcome

Hand-crafted React components with Tailwind v4 classes, matching Discord's actual DOM structure. Preview (browser) and PNG (Playwright screenshot) share the same components — one source of truth for fidelity.

## Consequences

- No canvas drawing code. No node-canvas dependency.
- Existing web-component renderers (Skyra, derock) are not wrapped — they are Stencil-based, transcript-oriented, and lag current Discord UI.
- Visual regressions are caught by Playwright `toHaveScreenshot`.
