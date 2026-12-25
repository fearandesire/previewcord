---
type: adr
status: accepted
date: 2026-05-26
---

# 0004 — Clean-room markdown engine

## Decision Outcome

Implement the simple-markdown technique (ordered rules, recursive parsing) as our own code. No package dependency on simple-markdown, discord-markdown, or remark. The only third-party assist is `highlight.js`, for code block highlighting.

## Why

CommonMark parsers fight Discord syntax (spoilers `||…||`, masked links `[t](u)`, mentions `<@id>`, timestamps `<t:unix:f>`). Existing parsers are either wrong or require extensive patching.
