# Render-backend experiment

Settles ADR [0010](../../docs/decisions/0010-render-backend-measured.md): which engine turns `<Message>` markup into a PNG.

Candidates: Chromium screenshot via Playwright (current), satori 0.67.1 + resvg 2.6.2, takumi 2.23.2 (Rust, takes HTML).
Discord's desktop client is Chromium (Electron), so Chromium output is the reference here; the fidelity oracle measures it against the real client separately.

## Run

```bash
cd experiments/render-backend && bun install
PLAYWRIGHT_EXECUTABLE_PATH=$(command -v chromium) bun run fidelity   # pixel diff, writes out-smoke/ and out-stress/
cd cold && ./run-cold.sh takumi    # cold install + first render in a clean node:24-slim container
```

`cold/run-cold.sh` needs the bundles first: `bun build cold/<backend>.tsx --target node --format esm --minify --outfile cold/dist/<backend>.mjs --external playwright-core --external @takumi-rs/core --external satori --external @resvg/resvg-js`, plus `cp /usr/share/fonts/truetype/noto/NotoSans-Regular.ttf cold/dist/`.

## Method

- Fixtures: the 5 `fixtures/smoke` payloads plus 6 harder payloads in `stress/` (inline fields + thumbnail + image, markdown + code block, all button styles + select, Components V2 settings card with refresh appearance, light theme, 360px mobile width). Images are inline data URLs so no backend touches the network.
- Same fonts everywhere: Noto Sans Regular/Bold/Italic and Noto Sans Mono from the host, registered with each engine.
- 2x device scale. satori and takumi get Chromium's measured width; height is left to each engine.
- `pixelmatch` threshold 0.1; images padded to the larger size so a height difference counts as differing pixels.

## Results (2026-12-21, x86_64, 4 vCPU)

Percent of pixels that differ from the Chromium render.

| Fixture                   | CSS size | satori+resvg       | takumi            |
| ------------------------- | -------- | ------------------ | ----------------- |
| classic-embed             | 325x290  | 0.15%              | 2.10%             |
| embed-field-markdown      | 361x290  | 0.30%              | 2.11%             |
| v2-container              | 533x367  | 1.21%              | 0.86%             |
| v2-section-accessory      | 283x114  | 1.24%              | 1.23%             |
| v2-subtext                | 364x177  | 0.57%              | 1.80%             |
| embed-inline-fields-thumb | 552x639  | 15.99%             | 0.61%             |
| code-and-markdown         | 324x288  | 9.16%              | 8.46%             |
| buttons-and-select        | 492x194  | 4.19%              | 2.55%             |
| cv2-settings-refresh      | 590x901  | 37.89%             | 0.72%             |
| light-embed               | 300x197  | 0.00%              | 0.52%             |
| mobile-width              | 360x178  | 4.76%              | 3.35%             |
| **median / worst**        |          | **1.24% / 37.89%** | **1.80% / 8.46%** |

Failure modes seen in the diffs:

- satori has no CSS grid, so embed field rows, thumbnails and media galleries collapse; it also needs every font as a buffer.
- takumi lays out grid and flex correctly, but line boxes sit 1px off per line (cumulative on long text), it ignores `overflow-wrap: anywhere` (long URLs overflow), and it wraps some inline runs earlier than Chromium.

Cold install + first render of one payload, fresh `node:24-slim` container, empty npm cache:

| Backend                                                                                    | Install              | Installed size                            | First-render process | Render inside process |
| ------------------------------------------------------------------------------------------ | -------------------- | ----------------------------------------- | -------------------- | --------------------- |
| Chromium, browser downloaded (`playwright-core install --with-deps --only-shell chromium`) | 19.5-21.6 s          | 12.5 MB + 270 MB browser + apt fonts/libs | 0.92-0.94 s          | 0.52-0.54 s           |
| Chromium, system Chrome already present (host)                                             | playwright-core only | 12.5 MB                                   | 0.83-0.87 s (5 runs) | 0.46-0.48 s           |
| satori + resvg                                                                             | 1.2-1.7 s            | 39.2 MB                                   | 0.40-0.45 s          | 0.16-0.20 s           |
| takumi                                                                                     | 0.7-1.4 s            | 10.0 MB                                   | 0.11-0.14 s          | 0.03 s                |

## Conclusion

No browserless engine holds fidelity: both exceed 1% on most fixtures and fail badly on specific constructs (satori: grid; takumi: line metrics and URL wrapping). Chromium stays the PNG engine; its cost is cut instead (see ADR 0010). takumi is the one to re-test if its line-height and `overflow-wrap` gaps close.
