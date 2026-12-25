---
type: adr
status: accepted
date: 2026-05-26
---

# 0006 — Bun monorepo with dependency isolation

## Decision Outcome

Bun workspaces. `core` dep-light; `png` owns Playwright; `builders` owns discord.js peer. A consumer who only wants `<Embed/>` does not pull Playwright (~heavy) or discord.js.
