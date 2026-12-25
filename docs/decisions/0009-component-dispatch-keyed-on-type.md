---
type: adr
status: accepted
date: 2026-05-26
---

# 0009 — One dispatch keyed on ComponentType / IS_COMPONENTS_V2

## Decision Outcome

`<Message>` dispatches on `IS_COMPONENTS_V2` flag — if set, render V2 tree (Container/Section/etc); otherwise render classic tree (embeds + action rows). Within each tree, component rendering is a switch on `ComponentType`. V1 and V2 share the dispatch mechanism; new component types are additive. Separate V1/V2 component trees (`src/components/v1/` and `src/components/v2/`) with a single entry point.
