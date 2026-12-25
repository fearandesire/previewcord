---
type: adr
status: accepted
date: 2026-05-26
---

# 0007 — bun test + Playwright visual regression

## Decision Outcome

Unit tests: `bun test` (pure logic — fieldLayout, color, attachmentUri, timestamp, fromBuilders). Visual regression: Playwright `toHaveScreenshot` — same pipeline as PNG export. Vitest added only if React DOM unit ergonomics require it.
