---
type: adr
status: accepted
date: 2026-05-26
---

# 0005 — Tailwind v4 → precompiled static stylesheet

## Decision Outcome

Author `packages/core/src/styles/tailwind.css` with Tailwind v4 imports + Discord design tokens. Compile to `dist/previewcord.css` via `@tailwindcss/cli`. Ship the static CSS — zero runtime, works identically in browser/SSR/Playwright/cloud.

## Token Source Of Truth

The canonical Discord palette lives in TypeScript (`packages/core/src/lib/theme.ts` via `getTheme("dark" | "light")`).
If the Tailwind stylesheet is retained, it must be generated from or kept in lockstep with the TS tokens so the palettes cannot silently diverge.

## Rejected

- CSS Modules: per-component CSS, harder to share with Playwright document.
- vanilla-extract: typed CSS-in-JS, adds build complexity.
- Runtime Tailwind CDN: network dependency in Playwright, non-deterministic.
