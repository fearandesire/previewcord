---
type: adr
status: accepted
date: 2026-12-25
related: [0003]
---

# 0011 — Fetch Discord's fonts at the user's request, never bundle them

## Context

Discord draws messages with "gg sans" and code with "gg mono". Both are proprietary to Discord Inc. and cannot be committed, shipped in npm packages, uploaded as CI artifacts or placed in test fixtures. Without them, previewcord falls back to installed gg sans, Noto Sans, Helvetica or Arial, and long lines can wrap in a different place.

Discord's web client serves the fonts from content-hashed files under `https://discord.com/assets/<hash>.woff2`, referenced by `@font-face` rules in a content-hashed stylesheet linked from `https://discord.com/app`. There is no stable public URL for a font file: the hashes change when Discord updates its client. The CDN host (`cdn.discordapp.com`) does not serve them.

## Decision

1. `previewcord fonts` discovers the current gg sans and gg mono `@font-face` rules from Discord's web client HTML and stylesheets at the moment the user runs it, then downloads the WOFF2 files into a per-user cache (`%LOCALAPPDATA%\previewcord\fonts`, `~/Library/Caches/previewcord/fonts`, or `$XDG_CACHE_HOME/previewcord/fonts` / `~/.cache/previewcord/fonts`; `PREVIEWCORD_FONT_DIR` overrides it).
2. Downloads validate the HTTP status, content type (`font/woff2` or `application/font-woff2`), declared length and WOFF2 magic bytes. Files are written to temporary names and renamed into place, and the manifest is written last, so a failed or partial download leaves the previous cache untouched.
3. Rendering reads the cache only; it never fetches fonts. `fontCss` and the fidelity tool's `--font-dir` still override the cache, and the installed-font order is unchanged.
4. The cache is the user's to remove; the command prints the path and the platform removal command. The fonts are never in the repository, npm packages, CI artifacts or test fixtures.

## Consequences

- A user who runs `previewcord fonts` gets Discord's current faces (12 faces, about 464 KiB) and wrapping closer to the client.
- If Discord changes its web client structure, the command fails with `FONT_NOT_FOUND` and a clear message instead of writing a broken cache; rendering still works with installed fonts or `--font-dir`.
- The download is an explicit user action, so previewcord does not redistribute Discord's fonts.
