# Security policy

## Report a vulnerability

Report vulnerabilities privately through GitHub. Don't open a public issue.

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability**.
3. Describe the issue, the affected package, and the steps or payload that reproduce it.

The report is visible only to the maintainers until a fix is published.

If the **Report a vulnerability** button is missing, open an issue titled "Security contact request" with no details of the problem. A maintainer will reply with a private channel.

## Supported versions

No version has been released yet. Fixes go to the `main` branch.

## Scope

`@previewcord/png` launches headless Chromium and renders a page built from caller-supplied message JSON. Treat that JSON as untrusted input. These facts matter when you assess a report:

- Chromium runs without its sandbox by default, because many Linux hosts cannot start it. Setting `PREVIEWCORD_SANDBOX=1` turns it on. Without the sandbox, a Chromium exploit reaches the host process. The default remote-host allowlist is the main defence against hostile payloads.
- Chromium fetches only `data:` URLs and `https` URLs on `cdn.discordapp.com` and `media.discordapp.net`. It aborts every other request unless the caller adds hosts with `allowRemoteHosts` or sets `allowAllRemote`. A custom `cdnBase` in the payload does not widen this list.
- A render waits at most `assetTimeoutMs` (default 5 seconds) for fonts and images, then captures what has loaded.
- Link and image URLs from the payload render only with an `http`, `https`, or `attachment` scheme, plus `data:image/` for images. Colors render only when they are integers from `0` to `0xffffff`.
- The `fontCss` option of `renderMessageToPng` goes into a `<style>` element. `</style` is escaped in any letter case, but the CSS itself runs as written, so pass only CSS you trust.
- The playground PNG server (`apps/playground/src/server.ts`) listens on `127.0.0.1:3001` only. It rejects requests whose `Origin` is not the Vite dev server and answers `429` when two renders are already running. It is a local development tool. Don't expose it to a network.

In scope are issues in the packages under `packages/`, such as script execution from a message payload, reading local files through a render, or requests that a render makes to hosts the payload did not name. Bugs in Chromium, Playwright, or Bun belong with those projects.
