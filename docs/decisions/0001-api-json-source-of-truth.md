---
type: adr
status: accepted
date: 2026-05-26
related: [0002, 0005]
---

# 0001 — API JSON is the single source of truth

## Context

We need a type system for Discord message data. Two candidates: (a) discord.js builder objects (`EmbedBuilder`, `ButtonBuilder`, etc.); (b) the raw Discord API JSON shapes from `discord-api-types`.

## Decision Drivers

- Builders are mutable, API JSON is plain data — easier to test, serialise, and pass across worker boundaries.
- `discord-api-types/v10` types are generated from Discord's own API spec, making them the authoritative reference.
- PNG export, playground, and builder adapter all converge on the same render path — they need one common shape.

## Considered Options

- Option A: discord.js builders as core type — rejected (mutable objects, heavy dep in every consumer, not serialisable).
- Option B: `discord-api-types/v10` — chosen.

## Decision Outcome

All renderer components accept `discord-api-types/v10` shapes. The `builders` package is an adapter that normalises discord.js builders into these shapes.

## Consequences

- Every component imports from `discord-api-types/v10`, not from discord.js.
- The `builders` package is a thin conversion layer — it must not contain rendering logic.
- Wire format for the playground's POST /png endpoint is raw API JSON.
