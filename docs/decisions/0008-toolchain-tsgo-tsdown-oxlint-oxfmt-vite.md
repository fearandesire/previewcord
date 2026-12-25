---
type: adr
status: accepted
date: 2026-05-26
---

# 0008 — Toolchain: tsgo / tsdown / oxlint / oxfmt / Vite

## Decision Outcome

| Tool                                  | Role                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `tsgo` (`@typescript/native-preview`) | Fast typecheck (`--noEmit`); preview-grade                             |
| `tsdown`                              | Library build with `.d.ts` emission (Rolldown-based)                   |
| `oxlint`                              | Linter — `.oxlintrc.json` (ESLint-compatible format, Rust-native)      |
| `oxfmt`                               | Formatter — `.oxfmtrc.json` (Prettier-compatible options, Rust-native) |
| Vite                                  | Playground app only                                                    |

`tsc` kept as fallback if tsgo breaks on a new TS feature.

## Why oxlint/oxfmt over Biome

Both are from the Oxc (Oxidation Compiler) project and written in Rust. oxlint's rule format is ESLint-compatible (`.oxlintrc.json`), making rule configuration familiar. oxfmt's option format mirrors Prettier (`.oxfmtrc.json`), making it easy to configure without learning a new schema. Both are significantly faster than JS-based alternatives.
