# previewcord

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/fearandesire/previewcord/main/docs/gallery/hero.png">
    <img src="https://raw.githubusercontent.com/fearandesire/previewcord/main/docs/gallery/hero.gif" width="340" alt="Eight Discord previews drawn by previewcord, one after another: an event card with buttons, a shop with three items, an order update with its menu open, release notes with sections that open and close, a bug report form, a poll, a music player and a support ticket.">
  </picture>
</p>

**Let your AI agent see the Discord messages it builds.**

## Setup

Pick one. The agent and skill options need [Node.js](https://nodejs.org) 22.20 or newer; the command alone runs on 20.19 or newer.

**Tell your agent** (Claude Code, Codex, Cursor or any agent that runs commands):

```text
Set up previewcord from https://github.com/fearandesire/previewcord,
then show me a preview of one of my bot's messages.
```

**Add the skill yourself** (run it in your bot's folder):

```bash
npx -y skills add fearandesire/previewcord -y
```

**Just the command** (no agent). This draws an example to `preview.png`:

```bash
npx -y previewcord demo
```

To keep the `previewcord` command, run `npm install -g previewcord`. Run `npx -y previewcord doctor` to check Node, the browser and Discord's font cache; it prints the exact fix command for anything missing.

A CLI and agent skill that previews and validates Discord bot messages: embeds, buttons, menus, Components V2 and modals. PNG, HTML or JSON out, from the shell or from code. No bot token.

> **On npm 0.1.0:** `doctor`, `fonts`, `mcp`, the `ash` and `onyx` themes, and the `downloadFonts` and `fontCacheDir` exports need the next version.

The look is matched to Discord by eye, with no measured match score. The picture above was drawn with Discord's gg sans font installed; it isn't bundled, so without it yours use a fallback font. Run `previewcord fonts` once to download Discord's current faces into your user cache. See [known limitations](https://github.com/fearandesire/previewcord/blob/main/KNOWN-LIMITATIONS.md) and [every preview](https://github.com/fearandesire/previewcord/blob/main/docs/previews/README.md).

## Commands

```bash
previewcord demo                             # draw a built-in example to preview.png
previewcord doctor                           # check Node, browser and font cache; print fixes
previewcord fonts                            # download Discord's gg sans and gg mono (optional)
previewcord validate payload.json --json
previewcord render payload.json -o preview.png
previewcord render panel.ts --format json   # discord.js builders -> raw API JSON
```

Installs one dependency, `playwright-core` (no browser download). PNG output launches an installed Chrome, Chromium or Edge, or downloads Playwright's headless Chromium once when none exists (CLI only; set `PREVIEWCORD_NO_DOWNLOAD=1` to fail instead). HTML and JSON output never start a browser. Node 20.19+ or Bun; `.ts` module inputs need Bun or Node 22.18+.

## CLI

`previewcord --help` prints the full reference. Commands: `demo`, `render`, `compare`, `validate`, `fonts`, `rules`, `doctor`, `mcp`. Every command except `mcp` takes `--json` and then prints exactly one JSON object on stdout, errors included.

| Exit | Meaning                                                                    |
| ---- | -------------------------------------------------------------------------- |
| 0    | success (validate: no errors)                                              |
| 1    | validation errors, or `doctor` found a missing requirement                 |
| 2    | bad command line                                                           |
| 3    | input problem: missing file, bad JSON, module failed, unrecognized payload |
| 4    | no browser could launch, or the page failed                                |
| 5    | output could not be written                                                |
| 6    | font download failed (offline, HTTP error, wrong content type or bad font) |

On a Linux machine without Chromium's system libraries, a picture fails with exit 4 and the error code `BROWSER_DEPS_MISSING`; the message names the command that installs them. Nothing is installed for you.

### Doctor

`previewcord doctor` checks the three things a preview needs: Node.js (`>=20.19`), a Chromium-family browser that can launch, and whether Discord's gg sans and gg mono fonts are cached. It prints one line per check and the exact fix command for anything missing. Exit 0 means Node and a usable browser are ready; missing or uncached fonts are optional (the preview uses fallback fonts) and do not fail, while an old Node or an unusable browser exits 1. `--json` prints one object with `ok`, `command`, `node` (`version`, `required`, `ok`, `fix`), `browser` (`found`, `path`, `error`, `fix`), `fonts` (`cached`, `dir`, `faces`, `bytes`, `fetchedAt`, `fix`), `missing` and `durationMs`.

### Fonts

Discord's gg sans and gg mono are not bundled. `previewcord fonts` downloads Discord's current faces from its web client into a per-user cache (`%LOCALAPPDATA%\previewcord\fonts` on Windows, `~/Library/Caches/previewcord/fonts` on macOS, `$XDG_CACHE_HOME/previewcord/fonts` or `~/.cache/previewcord/fonts` on Linux). Rendering picks them up automatically. The command prints the cache path and how to remove it; `--force` downloads every face again, and `--json` prints one JSON object with `dir`, `manifest`, `source`, `families`, `faces`, `downloaded`, `cached`, `bytes` and `remove`. `PREVIEWCORD_FONT_DIR` overrides the cache directory and `PREVIEWCORD_FONT_ORIGIN` overrides the Discord origin (default `https://discord.com`).

The fonts belong to Discord Inc. and are not redistributed by previewcord. They are fetched only when you run `previewcord fonts`, never during render, and never enter the repository, npm packages, CI artifacts or test fixtures. Download failures exit 6 with a code: `FONT_OFFLINE`, `FONT_HTTP_ERROR`, `FONT_BAD_CONTENT_TYPE`, `FONT_BAD_CONTENT`, `FONT_NOT_FOUND` or `FONT_WRITE_FAILED`.

### Joined or isolated

`render --layout joined` (the default) writes one image of the whole message or modal. `render --layout isolated -o parts/` writes one cropped image per part (content, attachments, each embed, the poll, each top-level component, reactions, or the modal) plus `manifest.json`, which maps each file to its JSON path. `--open <custom_id>` draws a select menu with its option list open; in the isolated layout the list is also its own image. It works for any enabled select menu; otherwise the CLI prints a note.

### Before and after

`compare <before> <after>` shows what a change did. Either side is a file, a module, `-` for stdin, or `git:<rev>:<path>` for a file or module at a commit; modules from git run with that commit's own imports.

```bash
previewcord compare git:HEAD:panels/ticket.json panels/ticket.json          # one side-by-side image
previewcord compare old.json new.json --layout isolated -o diff/ --json     # one image per part, with status
```

Parts are matched by JSON path and reported as `added`, `removed`, `changed` or `unchanged`. A part counts as changed when its JSON or its pixels differ; `changedPixels` is 0 when only something invisible changed, such as a `custom_id`. Isolated images outline the changed regions (`--no-highlight` turns that off, `--highlight` turns it on for the joined image). There is no heading unless you pass `--title "Ticket panel"`, and `--labels "Old,New"` or `--no-labels` changes the side names.

### Images from other sites

Only `data:` URLs and images on `cdn.discordapp.com` and `media.discordapp.net` load. Pass `--allow-remote` to load images from any host, for payloads you trust.

Rendering waits up to 5 seconds for fonts and images (`--asset-timeout <ms>` changes it). If they have not settled by then, the screenshot is still written and the result carries a named `ASSET_TIMEOUT` warning: in `render()`'s `warnings`, on stderr as `warning: ASSET_TIMEOUT: ...`, and in `--json` as `warnings: [{ "code": "ASSET_TIMEOUT", "message": "..." }]`.

### Mention highlight

Dates and times are drawn in en-US. Add `"locale": "en-GB"` to the payload for day-first dates and a 24-hour clock.

A message that mentions the viewer gets Discord's mention background and left bar. Pass `--mentioned` (or `"mentioned": true` in the payload) to draw it; it wins over the ephemeral look. Without the flag it is derived only where the payload makes it certain: an ephemeral reply that mentions the interaction user, or `@everyone`/`@here` that `allowed_mentions` does not suppress.

### Attached files

`attachment://name` resolves to a file the bot uploads with the message: `--file path` (repeatable) or, without it, a file of that name beside the payload file. Classic messages also show uploads that no embed uses, as Discord does; Components V2 shows only referenced files. A reference with no file is drawn as missing and reported as `ATTACHMENT_NOT_PROVIDED` (a warning). Modules may also use discord.js `files: [new AttachmentBuilder(...)]`; local paths inside a JSON payload's `files` are never read.

## MCP server

`previewcord mcp` serves the same work as tools over the [Model Context Protocol](https://modelcontextprotocol.io), for clients that prefer tools to a shell. It runs on stdin and stdout, opens no port and adds no dependency.

In Claude Code, the plugin installs this server and the [skill](https://github.com/fearandesire/previewcord/blob/main/skills/previewcord/SKILL.md) together (Claude Code 2.1.292 or newer):

```bash
claude plugin install previewcord --marketplace fearandesire/previewcord
```

For the server alone:

```bash
claude mcp add -s user previewcord -- npx -y previewcord mcp
```

In a client that reads `mcpServers` JSON, such as Claude Desktop or Cursor:

```json
{
	"mcpServers": {
		"previewcord": { "command": "npx", "args": ["-y", "previewcord", "mcp"] }
	}
}
```

| Tool               | What it returns                                                   |
| ------------------ | ----------------------------------------------------------------- |
| `render_preview`   | The image, the path of the saved file and every validation issue  |
| `validate_payload` | The same issues as `previewcord validate --json`, without drawing |
| `compare_payloads` | A before and after image, a summary and each part's status        |
| `list_rules`       | The validation rules, filtered by `query`                         |

The `design_discord_ui` prompt walks an agent through the whole job. A payload is inline JSON, a file, a module or `git:<rev>:<path>`. Modules run on your machine, as they do in the CLI, and are read again on every call. Previews are saved to `output_path`, or to a new file in `PREVIEWCORD_PREVIEW_DIR` (default: a temporary folder). An image over 3.5 MB or 7680 px a side is scaled down in the reply; the saved file keeps its full size.

## API

```ts
import {
	compare,
	render,
	renderParts,
	validate,
	normalize,
	closeBrowser,
	downloadFonts,
	fontCacheDir,
} from "previewcord";

validate(payload); // { ok, kind: "message" | "modal", issues: [{ severity, code, path, message, hint, docs }] }

const result = await render(payload, {
	format: "png", // "png" | "html" | "json"
	theme: "dark", // "dark" | "light" | "ash" | "onyx"
	mobile: false,
	scale: 2,
	installBrowser: false, // true: download headless Chromium when none is installed
});
result.data; // Uint8Array for png, string for html and json
result.size; // { width, height } in CSS pixels, png only
result.validation; // same as validate(payload)

await render(payload, { files: ["art/banner.png", { name: "log.txt", data: bytes }] });
await render(payload, { attachmentsFrom: "fixtures/" }); // look up attachment:// names here

const diff = await compare(oldPayload, newPayload, {
	title: "Ticket panel",
	labels: ["Old", "New"],
});
diff.data; // the sheet; with layout: "isolated", diff.parts[i].data instead
diff.parts; // [{ path: "$.embeds[0]", label: "embed", status: "changed", changedPixels: 0.02 }]

const { parts } = await renderParts(payload, { open: "severity" }); // isolated layout
parts[0]; // { path: "$.embeds[0]", label: "embed", data, size }
await closeBrowser(); // the browser is reused across render() calls until closed

// Optional: download Discord's gg sans and gg mono into the per-user cache.
const fonts = await downloadFonts(); // { dir, faces, downloaded, cached, bytes, remove }
fontCacheDir(); // where rendering looks for them
```

`payload` can be a message body, a modal, an interaction response `{ type, data }`, a bare embed, an array of embeds or components, or discord.js builders anywhere inside. `normalize(payload)` returns what was understood: `{ kind, payload, notes }`.

The same pieces ship separately for dependency users who want less: `@previewcord/validate` (no dependencies), `@previewcord/core` (React components), `@previewcord/builders` (input normalization), `@previewcord/png` (Chromium rendering).

## CI

[`examples/github-actions/previewcord.yml`](https://github.com/fearandesire/previewcord/blob/main/examples/github-actions/previewcord.yml) is a workflow for a bot repository. On each pull request it validates the payload files and uploads before and after images as a build artifact.

previewcord is an independent project. It isn't affiliated with or endorsed by Discord Inc., and "Discord" is their trademark. [Source and license](https://github.com/fearandesire/previewcord).
