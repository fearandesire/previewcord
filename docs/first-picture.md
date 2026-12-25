# Time to first picture

`bun run first-picture` measures the README's command path, `npx -y previewcord demo`, from
starting the command to having a valid `preview.png` on disk. CI runs it in the
`first-picture` job, once in each clean official Node container the README promises:
`node:20.19`, `node:22.20` and `node:24`.

## What is measured

Each condition runs the command three times, each in a fresh directory, with a fresh `HOME`
and npm cache, and records the middle (median) wall-clock time in seconds. The command's exit
code and PNG signature are checked on every run.

- **With a browser**: Playwright's Chromium headless shell is installed into a shared
  `PLAYWRIGHT_BROWSERS_PATH` before timing, so the command only installs previewcord, renders
  and exits. The run must not print the browser-download line.
- **Without a browser**: every run gets an empty `PLAYWRIGHT_BROWSERS_PATH` and a small
  preload that hides any system Chrome, Chromium or Edge binary from the child process. The
  command must print the download line and install Chromium itself. This is the same path a
  clean machine takes; the preload keeps a developer machine with Chrome installed honest.

The medians are compared with `budgets.json`:

- `firstPictureWithBrowserSec`: 8
- `firstPictureNoBrowserSec`: 30

A median over either budget makes `scripts/first-picture.ts` exit 1 and fails CI. Each matrix
job uploads `first-picture-report.json` with the Node version, budgets, both medians and all
three samples per condition.

## Local test registry

Installing `previewcord` from npm would test whatever version is published, not the commit
under test, and CI should not depend on npm being reachable or stable at timed moment.
`scripts/first-picture.ts` therefore starts `scripts/local-registry.ts` on `127.0.0.1`:

1. It packs all five workspace packages with `bun pm pack` into a temporary folder. The CLI
   tarball bundles the other packages and lists only `playwright-core` as a dependency.
2. The registry serves each packed package's metadata and tarball from disk. Its metadata
   rewrites workspace ranges and pins `playwright-core` to the version in the workspace's
   `node_modules`, so the browser revision installed for the with-browser run matches what
   `npx` resolves. The packed tarballs themselves are unchanged.
3. Any other request (in practice, `playwright-core`'s metadata and tarball) is fetched once
   from `https://registry.npmjs.org` and cached in memory. The server rewrites the dependency's
   tarball URLs to itself, so timed runs talk only to localhost and the cache.
4. An untimed warmup run populates that cache and proves the setup works before any sample.

The child environment points `npm_config_registry` at the local server, clears
`PREVIEWCORD_CHROME`, `PLAYWRIGHT_EXECUTABLE_PATH`, `PREVIEWCORD_NO_DOWNLOAD` and the font
overrides, uses a fresh `HOME`, `XDG_CACHE_HOME` and `npm_config_cache`, and disables npm
audit, fund and update-notifier output. Only the local registry is used for package resolution.

## Run it locally

```bash
bun install
bun run build
bun run first-picture
```

The with-browser runs use an installed Chrome/Chromium/Edge or Playwright's default browser
cache. Install Playwright's browser once with `bunx playwright install --only-shell chromium`
if the machine has no browser. To reuse a specific Playwright browser directory for the
with-browser runs (for example in CI), set `PLAYWRIGHT_BROWSERS_PATH`; without-browser runs
always use a fresh directory and download headless Chromium each time, so three runs download
it three times.
