# Blood embed render experiment

Can a WebAssembly module replace Chromium for drawing PNGs? This renderer is written in [Blood](https://github.com/anomalyco/blood). It reads the HTML that `core` already produces and draws it itself: font decoding, text shaping, layout and pixels. Nothing here is published or used by `@previewcord/png`.

**Answer:** yes for embeds, not yet for buttons, selects, polls, media galleries and Components V2.

## Run

Needs Bun, Node and Blood 0.0.23.

```bash
cd experiments/blood-render && mkdir -p dist
blood pkg fetch
blood build er --target wasm32-unknown-unknown --emit cdylib -o dist/embed-render.wasm
blood build er.main -o dist/embed-render      # native build, used by sweep.ts
blood test

bun --conditions=@previewcord/source render.ts --noto fixture.json out.png    # payload to PNG, no browser
bun --conditions=@previewcord/source sweep.ts dist/sweep                      # every message fixture, against Chromium
```

`render.ts` without `--noto` uses the fonts that `previewcord fonts` cached. From the repository root, `scripts/blood-compare.ts bench` accepts it as `--blood-cmd "bun --conditions=@previewcord/source experiments/blood-render/render.ts"`. Add `--pad`, because the host's text settings can change Chromium's picture size.

## Method

- Chromium takes hinting and subpixel text colour from the host, so its output changes between machines. Unless a row says otherwise, the reference is Chromium started with `--font-render-hinting=none --disable-lcd-text`. `sweep.ts` starts it that way through `neutral-chrome.sh`; set `HOST_TEXT=1` to compare with the host's settings instead.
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

Every message fixture, Noto Sans:

| Fixtures                          | Under 0.1% | Under 1% | Median |
| --------------------------------- | ---------- | -------- | ------ |
| Coverage: embeds                  | 24 of 27   | 27 of 27 | 0.011% |
| Coverage: markdown                | 31 of 39   | 37 of 39 | 0.018% |
| Coverage: message header, replies | 8 of 10    | 9 of 10  | 0.017% |
| Coverage: buttons and selects     | 0 of 30    | 0 of 30  | 4.0%   |
| Coverage: Components V2           | 3 of 37    | 4 of 37  | 34%    |
| Coverage: polls                   | 0 of 5     | 0 of 5   | 44%    |
| Coverage: attachments             | 0 of 8     | 0 of 8   | 75%    |
| Corpus: whole bot messages        | 5 of 40    | 6 of 40  | 37%    |
| `classic` folder                  | 14 of 30   | 16 of 30 | 0.37%  |
| `components-v2` folder            | 1 of 37    | 2 of 37  | 56%    |
| `smoke` folder                    | 1 of 5     | 2 of 5   | 3.1%   |

Two of the 270 fixtures are refused because an image is not a base64 data URL.

## What Blood has and lacks

- Used as they are: `brotli` for WOFF2 data, `image` for decoding and writing PNG, `svg` for icons and Twemoji. They compile to WASM with no host imports.
- Missing, so written here: a font reader (WOFF2, character map, ligatures, kerning), glyph drawing, HTML and CSS parsing, and block, inline, flex and grid layout.

## Known gaps

- CSS that `core` uses and the engine does not support: `flex-direction: column` (166 of the 270 fixtures), `flex-wrap`, `float`, `aspect-ratio`, `margin: auto`, `width: fit-content`, `transform`, `filter`, `box-shadow`, `outline`, `list-style-*`, `letter-spacing`, `text-align`, line clamping, logical margins and insets, and the functions `var()`, `calc()`, `min()` and `hsl()`. Unsupported declarations are skipped without a message, so a wrong image does not fail.
- Modals were not tried. Neither were scripts that need complex shaping, such as Arabic or Devanagari, or characters the supplied fonts lack.
- `fixtures/classic/embed-gallery.json` comes out 274 px too wide.
- Text contrast was fitted to Chromium's Linux output. Other platforms were not compared.
- Blood is pre-alpha, and its packages are pinned to one commit in `package.lock`.

## Recommended path

1. Keep Chromium as the default. Add this engine as an opt-in for messages whose CSS it fully supports, and make an unknown declaration an error.
2. Add the missing CSS, starting with `var()`, `min()`, `calc()` and `flex-wrap`, then `aspect-ratio` and `float`. Use `sweep.ts` as the gate.
3. Decide which Chromium settings define "correct", because the host's defaults move the result more than this engine does.
4. Change the default only when every fixture passes, modals included.
