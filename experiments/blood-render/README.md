# Blood embed render experiment

Can a WebAssembly module replace Chromium for drawing PNGs? This renderer is written in [Blood](https://github.com/anomalyco/blood). It reads the HTML that `core` already produces and draws it itself: font decoding, text shaping, layout and pixels. Nothing here is published or used by `@previewcord/png`.

**Answer:** yes for the embed, button and select fixtures. Polls, media galleries and some Components V2 still need Chromium. It refuses what it cannot draw instead of drawing it wrong.

## Run

Needs Bun, Node and Blood 0.0.23.

```bash
cd experiments/blood-render && mkdir -p dist
blood pkg fetch
blood build er --target wasm32-unknown-unknown --emit cdylib -o dist/embed-render.wasm
blood build er.main -o dist/embed-render      # native build, used by sweep.ts
blood test

bun --conditions=@previewcord/source render.ts --noto fixture.json out.png    # payload to PNG, no browser
bun --conditions=@previewcord/source sweep.ts dist/sweep                      # every message fixture, against Chromium; fails if one in passing.json is lost
```

`render.ts` without `--noto` uses the fonts that `previewcord fonts` cached. From the repository root, `scripts/blood-compare.ts bench` accepts it as `--blood-cmd "bun --conditions=@previewcord/source experiments/blood-render/render.ts"`. Add `--pad`, because the host's text settings can change Chromium's picture size.

## Method

- Chromium takes hinting and subpixel text colour from the host, so its output changes between machines. Unless a row says otherwise, the reference is Chromium started with `--font-render-hinting=none --disable-lcd-text`. `@previewcord/png` sets both flags by default. For comparison, `HOST_TEXT=1` strips them with `host-chrome.sh` and keeps the resulting images in a separate directory.
- Both engines draw the same HTML. Remote images are replaced by a local file, so neither uses the network.
- Percentages come from `diffPngs` in `packages/fidelity`, which ignores anti-aliasing differences. A stricter count is given for the main fixture.

## Results (2026-12-25, x86_64 Linux)

`fixture.json` is one message with a reply, markdown, inline code, emoji, fields, a thumbnail, an image and a footer. The native and WASM builds give identical PNG bytes.

| `fixture.json`, against                   | gg sans | Noto Sans                  |
| ----------------------------------------- | ------- | -------------------------- |
| Chromium, hinting and subpixel colour off | 0.013%  | 0.013%                     |
| Chromium with this host's defaults        | 2.37%   | 17.6%, 36 px height change |

The second row is mostly Chromium disagreeing with itself: its own two gg sans renders differ by 2.36%. Counted strictly for gg sans, 12.5% of pixels differ from the first reference by at least one level, 0.43% by more than 8 and 0.13% by more than 32, out of 255.

Cold time, one new process per render, median of 10:

| From ready HTML to PNG | Time    |
| ---------------------- | ------- |
| Blood, native          | 67 ms   |
| Blood, WASM in Node    | 220 ms  |
| Chromium               | 1272 ms |

From payload to PNG on `classic-embed`, which also loads React and the fonts, Blood took 388 ms and Chromium 939 ms. Later renders in the same Node process take about 90 ms.

| Size                    | Blood WASM | Chromium                                 |
| ----------------------- | ---------- | ---------------------------------------- |
| Renderer                | 1.7 MB     | 13 MB playwright-core + 260 MB browser   |
| Renderer, gzipped       | 664 KB     | not measured                             |
| `fixture.json`, gg sans | 202,194 B  | 202,879 B (182,250 B with host defaults) |

Every message fixture, Noto Sans, against Chromium with hinting and subpixel colour off. A fixture passes when both pictures have content, are the same size, differ in under 1% of pixels, and no 16 by 16 device-pixel square differs by 30 or more out of 255 on average. The engine refuses a message when it meets an element, property, function or value it does not know, and the error names all of them. For the 27 embed cases, 27 passed with neutral Chromium and 2 with this Linux host’s default text settings. The other 25 changed size. Of 30 button and select cases, all passed with neutral text and none passed with host settings (12 changed size).

| Fixtures                            | Pass           | Refused | Wrong picture |
| ----------------------------------- | -------------- | ------- | ------------- |
| Coverage: embeds                    | 27 of 27       | 0       | 0             |
| Coverage: markdown                  | 39 of 39       | 0       | 0             |
| Coverage: message header, replies   | 9 of 10        | 1       | 0             |
| Coverage: buttons and selects       | 30 of 30       | 0       | 0             |
| Coverage: Components V2             | 19 of 37       | 18      | 0             |
| Coverage: polls and attachments     | 2 of 14        | 12      | 0             |
| Corpus: whole bot messages          | 27 of 40       | 13      | 0             |
| `classic`, `components-v2`, `smoke` | 40 of 73       | 33      | 0             |
| **All**                             | **193 of 270** | **77**  | **0**         |

Before unknown CSS was refused, 102 fixtures passed and 166 gave a wrong picture without saying so. After the refusal, 81 passed. The layout added since then (column flex, wrapping, `var()`, `calc()`, `min()`, and the square check above) is what the table counts.

## What Blood has and lacks

- Used as they are: `brotli` for WOFF2 data, `image` for decoding and writing PNG, `svg` for icons and Twemoji. They compile to WASM with no host imports.
- Missing, so written here: a font reader (WOFF2, character map, ligatures, kerning), glyph drawing, HTML and CSS parsing, and block, inline, flex and grid layout.

## Known gaps

- The most common CSS still refused: `container-type` (26 fixtures), `aspect-ratio` (20), `filter: blur` (12), `height: min(...cqw...)` (11), `transform: translate` (11), `grid-auto-rows: 1fr` (8), `vertical-align: text-bottom` (6), `-webkit-line-clamp` (5) and `float: right` (5).
- Shadows require `0 <y> <blur> 0 <color>` with positive blur up to 64 px. Rotation is limited to a half-turn on SVG icons. Section subgrids require a transparent span with content only in the first of two columns.
- `z-index` orders siblings only.
- Modals were not tried. Neither were scripts that need complex shaping, such as Arabic or Devanagari, or characters the supplied fonts lack.
- Text contrast was fitted to Chromium's Linux output. Other platforms were not compared.
- Blood is pre-alpha, and its packages are pinned to one commit in `package.lock`.

## Recommended path

1. Keep Chromium as the default. Offer this engine as an opt-in that hands every refused message to Chromium.
2. Add the missing CSS, starting with what unlocks the most fixtures. Use `sweep.ts` as the gate.
3. Keep the neutral Chromium reference separate from host-default comparisons.
4. Change the default only when every fixture passes, modals included.
