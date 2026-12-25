# @previewcord/png

Part of [previewcord](https://www.npmjs.com/package/previewcord), the CLI and agent skill that lets your AI agent see the Discord messages it builds. Use this package to make PNG or HTML from your own code.

Renders messages and modals to PNG with Chromium through `playwright-core`, or to a standalone HTML document without a browser.

```bash
npm install @previewcord/png
```

```ts
import {
	renderMessageToPng,
	renderMessageToHtml,
	renderModalToPng,
	closeBrowser,
} from "@previewcord/png";

const png = await renderMessageToPng({ content: "Hello" }, { deviceScaleFactor: 2 });
const html = await renderMessageToHtml({ content: "Hello" });
await closeBrowser();
```

`renderMessageToPng` returns a `Buffer` with PNG data. It keeps one Chromium instance open between calls, so call `closeBrowser()` when you are done, or the process does not exit.

## Options

| Option              | Default | Meaning                                                                                                                                  |
| ------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `deviceScaleFactor` | `2`     | Pixel density of the screenshot.                                                                                                         |
| `viewportWidth`     | `1280`  | Browser viewport width in CSS pixels. Use a narrow width, such as `390`, for a mobile capture.                                           |
| `fontCss`           | cached  | `@font-face` CSS injected into the page. When omitted, cached gg sans and gg mono are used; `""` disables them. Pass only CSS you trust. |
| `allowRemoteHosts`  | `[]`    | Extra hosts Chromium may fetch over `https`. Discord's CDN hosts and `data:` URLs are always allowed.                                    |
| `allowAllRemote`    | `false` | Let Chromium fetch any `http` or `https` URL in the message. Use only for trusted input.                                                 |
| `assetTimeoutMs`    | `5000`  | How long to wait for fonts and images before taking the screenshot.                                                                      |

## Fonts

Discord's gg sans and gg mono are not bundled. `downloadFonts()` fetches Discord's current faces from its web client into the per-user cache (`fontCacheDir()`; `PREVIEWCORD_FONT_DIR` overrides it). `renderMessageToHtml`, `renderModalToHtml` and the PNG functions pick the cached fonts up automatically when `fontCss` is omitted. `loadCachedFontCss()` returns the generated `@font-face` CSS, or `undefined` when nothing is cached. The fonts belong to Discord Inc. and are fetched only when `downloadFonts()` is called, never during render.

## Browser

Chromium runs without its sandbox by default, as Playwright does, because Ubuntu 23.10 and later and most root containers cannot start it. On a host that can, set `PREVIEWCORD_SANDBOX=1` to turn it on. Do this when you render untrusted input.

Browser order ([ADR 0010](https://github.com/fearandesire/previewcord/blob/main/docs/decisions/0010-render-backend-measured.md)): `PREVIEWCORD_CHROME` or `PLAYWRIGHT_EXECUTABLE_PATH`, a Playwright-installed Chromium, then a system Chrome, Chromium or Edge. With none, rendering throws `BrowserNotFoundError` unless `installBrowser: true` downloads Playwright's headless shell once (about 270 MB). On a Linux machine without Chromium's system libraries it throws `BrowserDepsMissingError` (`code: "BROWSER_DEPS_MISSING"`), whose message names the command to run. Unicode emoji are drawn from a bundled copy of Twemoji, in PNG and HTML, and need no network. Remote images load only from Discord's CDN unless `allowRemoteHosts` or `allowAllRemote` is set.
