# Playground

A JSON editor on one side and a live preview on the other. From the repository root:

```bash
bun install
bun run build
bun run playground
```

Open `http://localhost:5173/`. The **Download PNG** button needs the PNG server too. Start it in a second terminal:

```bash
bun run -F playground server
```

The server listens on `127.0.0.1:3001`, and Vite forwards `/api` requests to it. It has no authentication, so it accepts only requests from the Vite dev origin and runs at most two renders at a time. Run it only on your own machine.

Images hosted anywhere other than `cdn.discordapp.com` and `media.discordapp.net`, and not inlined as `data:` URLs, are blocked and do not appear in the downloaded PNG.
