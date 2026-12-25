# Smoke fixtures

JSON inputs and PNG outputs for the thin render CLI.

```bash
bun run render fixtures/smoke/classic-embed.json -o fixtures/smoke/classic-embed.png
bun run render fixtures/smoke/v2-container.json -o fixtures/smoke/v2-container.png
bun run render fixtures/smoke/embed-field-markdown.json -o fixtures/smoke/embed-field-markdown.png
bun run render fixtures/smoke/v2-subtext.json -o fixtures/smoke/v2-subtext.png
```

Optional: `PLAYWRIGHT_EXECUTABLE_PATH=/path/to/chromium`

`embed-field-markdown.before.png` is the pre-fix render (literal `**`, no line breaks), kept for comparison.
