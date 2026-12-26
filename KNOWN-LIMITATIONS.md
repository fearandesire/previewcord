# Known Limitations

## Font fidelity

Discord uses "gg sans" for text and "gg mono" for code. No font is bundled or redistributed. Run `previewcord fonts` to download Discord's current gg sans and gg mono from its web client into a per-user cache (`%LOCALAPPDATA%\previewcord\fonts` on Windows, `~/Library/Caches/previewcord/fonts` on macOS, `$XDG_CACHE_HOME/previewcord/fonts` or `~/.cache/previewcord/fonts` on Linux; `PREVIEWCORD_FONT_DIR` overrides it). Rendering picks the cached fonts up automatically. The fonts belong to Discord Inc.; previewcord fetches them only when you run that command, never during render, and they are not in the repository, npm packages, CI artifacts or test fixtures.

Without the cache, the renderer requests installed gg sans, then Noto Sans, Helvetica, and Arial; headless Linux may resolve a different fallback. PNG callers can supply trusted `fontCss` with a locally available font as an inline data URL, and the fidelity tool keeps `--font-dir` for a local folder of gg sans files. Font choice, client zoom, theme, viewport, and Discord client version affect wrapping and dimensions. A preview is not proof of pixel parity with the native client.

## Refreshed appearance

`RenderMessage.appearance: "refresh"` enables pill buttons calibrated to the supplied October 2026 Discord screenshots. The default keeps the original buttons. The message background, Components V2 containers and modals ignore it: they always use values from the web client's CSS. The refreshed palette is a screenshot-derived approximation, not a live client capture. `width` controls message width and `renderMessageToPng` accepts `viewportWidth` for mobile captures.

Timestamps are formatted in `en-US` and UTC by default, so two machines draw the same time from one payload; relative timestamps use the process clock unless the payload sets `now`. Set the payload's `timeZone` (an IANA zone such as `America/New_York`) to match a user's client. The process `TZ` environment variable is no longer used. Mentions display `@unknown-user`, `@unknown-role` and `unknown` unless the payload supplies names through the top-level `mentions` key, such as `"mentions": { "users": { "<id>": "Nova" } }`. These differences must be disclosed for affected previews.

## Mention highlight and timestamps

A message that mentions the viewer gets Discord's mention background and left bar. The payload does not name the viewer, so previewcord draws it from `mentioned: true` (or `--mentioned`) and derives it only where the payload makes it certain: an ephemeral reply that mentions the interaction user, or `@everyone`/`@here` that `allowed_mentions` does not suppress. A public message that mentions the viewer by id needs `mentioned: true`. The highlight wins over the ephemeral look; the ephemeral notice still shows.

Message header times follow the client: the time alone for today, "Yesterday at …" for yesterday, and a comma-joined date otherwise. Embed footer times keep "Today at …" and use the same comma. Markdown timestamps join the date and time with " at " in `en-US`.

## Images that time out

Rendering waits up to 5 seconds (`--asset-timeout <ms>`) for fonts and images, then screenshots anyway. The result carries an `ASSET_TIMEOUT` warning (stderr and `--json` too), so a missing image is reported rather than silent. Images from blocked hosts still fail silently unless `--allow-remote` is passed.

## Modals are mockups

Discord modals only appear on interaction. `Modal` draws a static copy of the client's current modal: app icon, title, close button, the "This form will be submitted to" notice, Cancel and Submit. It renders every component the API allows in a modal: Label with description, short and paragraph text inputs, all five select types, file upload, radio group, checkbox group, checkbox, color picker, text display and legacy action-row text inputs. `state` picks one focused input, one open select or color picker, and validation errors. An open select or color picker takes up space in the modal, where the client floats it over what follows. Hover, typing, drag-over and uploaded files are not shown. The file upload hint assumes the 10 MB limit of a server without boosts.

## Components V2 layout estimates

The client measures a section's text against its accessory before choosing between a side-by-side row and text that wraps under the accessory. Static HTML cannot measure, so `Section` estimates text width from character counts. Text near the threshold can pick the other layout. Responsive thumbnail sizes follow `RenderMessage.width`; without a width, the desktop sizes are used.

An open overflow menu (`RenderMessage.preview.openOverflow`) takes up space in the message, where the client floats it, so an exported image includes the whole menu. In a section it lines up with the right edge.

## Spoiler pill on thumbnails

The SPOILER pill is wider than a thumbnail, so the thumbnail's edge cuts the word off. This follows the client: rectangles measured from it give the pill the same 86.8 × 31 px on a 60 px thumbnail as on a large image.

## Geometry rows over the bar

The [geometry check](docs/fidelity.md#geometry-against-measured-live-client-rectangles) leaves 11 rows more than 0.55 px from the client's rectangles.

- **Uploaded images with no size (8 rows, 0.625 px).** The client rounds a fitted image to whole pixels. An uploaded file in a payload carries no width or height, so the browser scales it from the file and cannot round the same way. Everything below the image in that message moves with it.
- **Upload hint (2 rows, about 1.9 px).** Modals say files are limited to 10 MB, the limit of a server without boosts. The reference mockup says 20 MB.
- **Download button (1 row, 32 px).** A file card always draws a download button, which takes room from the size line. The reference draws none. previewcord keeps the button on purpose.

## Videos

Gallery videos draw paused under the client's play button. The first frame shows only when the browser can load and decode the file in time; otherwise the tile is black.

## Emoji

Unicode emoji are the Twemoji files the Discord client ships. PNG and HTML output carry them inline from a bundled copy and need no network. The React components load them from `cdn.jsdelivr.net`; when that is blocked, the browser shows its own broken-image box.

PNG renders draw animated emoji and GIF avatars as one still frame. Emoji use their static first frame, the one the client shows before you hover. A custom emoji that cannot be fetched becomes a grey square of the same size, so the layout around it does not move.

## tsgo is preview-grade

`@typescript/native-preview` (`tsgo`) is a pre-release TypeScript implementation. If a TS language feature breaks typecheck, fall back to `tsc --noEmit` for that package. Declaration emit always goes through `tsdown` (which uses `tsc` internally).

## Code highlighting covers 26 languages

Code blocks use highlight.js, the library the Discord client uses, with 26 registered languages (see `packages/core/src/markdown/highlight.ts`). It adds 149 kB minified (49 kB gzipped) to the browser bundle. Other languages render as plain monospace.

## Visual baselines use test fonts

The visual baselines in `packages/core/tests-visual/__snapshots__/` render with pinned Noto Sans and
Noto Sans Mono (Fontsource, SIL OFL 1.1) aliased to `gg sans` and `Consolas`, inlined by
`tests-visual/support.ts` with the network blocked. They prove layout stays stable, not that text
matches the Discord client glyph for glyph; that is the fidelity oracle's job (`bun run fidelity`).
Linux in CI is the canonical environment; baselines from other OSes are not kept. Glyphs outside the
Latin subset (emoji, symbols, non-Latin scripts) fall back to system fonts and need a pinned font
before a fixture uses them. Text inside an SVG image cannot use the pinned fonts, so draw it as
paths.
