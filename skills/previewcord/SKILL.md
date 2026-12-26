---
name: previewcord
description: "CLI and agent skill that previews Discord bot messages: embeds, buttons, menus, Components V2 and modals. Use when building or changing anything a Discord bot sends (embeds, buttons, select menus, Components V2 layouts, modals, webhook or interaction replies), when the user asks what a message will look like, or before committing a payload so Discord does not reject it with a 400."
---

# previewcord

`previewcord` renders a bot payload the way the Discord client draws it (PNG, HTML or JSON) and checks it against every documented Discord limit. It needs no bot token and no network.

## Run it

Find the command, in this order. This guide writes `previewcord` for whichever you found.

1. On PATH: `command -v previewcord`.
2. In the project's dependencies, when `node_modules/.bin/previewcord` exists: `npx --no-install previewcord`.
3. Neither: `npx -y previewcord`. It needs only Node 20.19+ and leaves the project alone.

If the MCP tools `render_preview`, `validate_payload` and `compare_payloads` are available, you can call them instead; they do the same work.

Asked to set previewcord up in a project, add this skill to it (skip if already there): run `npx -y skills add fearandesire/previewcord -y` in the project folder.

Run `npm install -g previewcord` or add it to the project's dependencies only when the user asks.

| Goal                                | Command                                                            |
| ----------------------------------- | ------------------------------------------------------------------ |
| Check a payload                     | `previewcord validate payload.json --json`                         |
| Picture of a message or modal       | `previewcord render payload.json -o preview.png --json`            |
| Before and after an edit            | `previewcord compare git:HEAD:panel.json panel.json -o change.png` |
| Builder code to raw API JSON        | `previewcord render panel.ts --format json -o panel.json`          |
| Standalone HTML (no browser needed) | `previewcord render payload.json --format html -o preview.html`    |
| See every rule and its docs line    | `previewcord rules --json`                                         |
| Check setup (Node, browser, fonts)  | `previewcord doctor --json`                                        |
| Download Discord's fonts (optional) | `previewcord fonts`                                                |

`doctor`, `fonts`, `mcp` and themes `ash`/`onyx` need a version newer than 0.1.0; on 0.1.0, skip them.

Input is a `.json` file, JSON on stdin (`-` or no file), or a `.js/.mjs/.ts` module (`.ts` needs Bun or Node 22.18+) whose default export (or `--export name`) is the payload or a function returning it. A function is called with no arguments, so if the message comes from a function that needs some, write a small module that calls it with example values (`export default ticketPanel("Example Server")`) and tell the user which values you made up. Accepted shapes, detected automatically:

- message body: `{ content, embeds, components, flags, ... }` (create message, webhook, interaction reply, discord.js reply options)
- modal: `{ title, custom_id, components }`
- interaction response: `{ type: 4 | 7 | 9, data: {...} }`
- a bare embed, or an array of embeds or top-level components
- discord.js builders anywhere inside (anything with `toJSON()`)

Display-only keys, ignored by validation: `author: { name, avatar, bot }`, `theme: "dark" | "light" | "ash" | "onyx"`, `appearance: "refresh"`, `width`, `files: [{ name, url }]`, `mentions`, `mentioned`, `timestamp`, `now`, `timeZone`, `locale` (`en-US` by default, or `en-GB` for 24-hour, day-first dates), `preview: { openSelect, openOverflow, skus }`. At the top level, `author` is only the sender shown above the message and `timestamp` only its send time. Embed fields of the same names are content Discord receives: `embeds[n].author: { name, icon_url }` and `embeds[n].timestamp`.

The PNG is cropped to the message; pass `--width 600` for a chat-column-width capture. Select menus render closed; to see the options, pass `--open <custom_id>`.

Render flags: `--theme light|ash|onyx`, `--width 480`, `--mobile` (390px), `--scale 1..4`, `--appearance refresh`, `--mentioned` (mention highlight), `--asset-timeout <ms>` (default 5000), `--strict` (exit 1 if invalid). PNG needs Chrome, Chromium or Edge; without one the first PNG render downloads a headless Chromium once (about 270 MB). Exit 4 with `BROWSER_DEPS_MISSING` means a Linux machine lacks system libraries: ask the user to run the command in the message. `previewcord doctor --json` gives the fix command for whatever is missing; it exits 1 without a usable Node or browser.

## Images and files the bot uploads

Reference an upload as `attachment://<filename>` in a media gallery item, thumbnail, file component, or an embed's `image`, `thumbnail`, author or footer `icon_url`. The preview finds the file beside the payload by name; otherwise pass it: `--file ../assets/banner.png` (repeatable, works with `validate` too). In a classic message, `--file` uploads that no embed uses show below the text, as in Discord; a Components V2 message shows only referenced files.

```bash
previewcord render shop.json --file ../assets/banner.png --file ../assets/icon.png -o shop.png --json
```

Warning `ATTACHMENT_NOT_PROVIDED` means no file has that exact name: fix the reference or pass the file. In discord.js the same files go in the reply's `files: [new AttachmentBuilder("./banner.png")]`; a module payload with `files` previews as is. A file component is `{ "type": 13, "file": { "url": "attachment://log.txt" } }`.

## Joined or isolated export

`--layout joined` (default) writes one image of the whole message or modal. `--layout isolated` writes one tightly cropped image per part into a directory (`-o parts/`, default `<input>-parts/`) plus `manifest.json`: `{ "parts": [{ "file", "path", "label", "width", "height" }] }`, where `path` is the part's JSONPath (`$.content`, `$.embeds[1]`, `$.components[0]`, `$` for a modal). Use isolated when the user wants pieces for docs, a PR or a design review, or to point at one part.

`--open <custom_id>` draws that select menu open: in the joined layout in place, in the isolated layout as its own image (path of the select, label `open select`). A disabled or unknown select adds a note.

```bash
previewcord render form.json --open severity -o form.png                 # modal with the list open
previewcord render form.json --layout isolated --open severity -o form-parts --json
```

## Show what a change did (before and after)

```bash
previewcord compare git:HEAD:panel.json panel.json -o change.png --json      # uncommitted edit
previewcord compare git:main:src/panel.mjs src/panel.mjs -o change.png       # builder module on a branch
previewcord compare old.json new.json --layout isolated -o change/ --json    # one image per part
```

Use this after editing a bot's UI, and show the user the image. Each side is a file, a module, `-` for stdin, or `git:<rev>:<path>`. `--json` lists every part with `path` and `status` (`added`, `removed`, `changed`, `unchanged`); `changedPixels` is a fraction, and 0 on a changed part means the edit is invisible, such as a new `custom_id`. Isolated output is one side-by-side image per part, unchanged parts included, with the status in the file name and in `manifest.json`. It outlines the changed regions; add `--highlight` for the same in the joined image. `--title "Ticket panel"` adds a heading, `--labels "Old,New"` renames the sides, `--no-labels` hides them.

## Workflow

1. Write the payload (or the builder module) to a file.
2. `previewcord validate <file> --json`. Exit 0 means Discord accepts it.
3. On exit 1, fix every issue in one pass: each has `path` (JSONPath to the exact field), `message` (actual vs limit), `hint` (the fix) and `docs` (the discord-api-docs line). Re-run until exit 0.
4. `previewcord render <file> -o <name>.png --json`, then open the PNG and look at it. Check what the user cares about: wording, button order, layout at `--mobile`, light theme.
5. Show the PNG to the user when they asked to see it.

## Check payloads in CI

For GitHub Actions, download <https://raw.githubusercontent.com/fearandesire/previewcord/main/examples/github-actions/previewcord.yml> to `.github/workflows/previewcord.yml`. It installs the CLI, fails the pull request when a payload breaks one of Discord's documented limits, and uploads before and after images. It reads `payloads/*.json`: change every `payloads` in the file if the bot keeps its JSON elsewhere. A message built in code has no JSON file, so the workflow skips it. Either add a step that runs `previewcord validate <module> --export <name>` on it, after `npm ci`, or tell the user which messages the check does not cover.

## Exit codes

`0` ok · `1` validation errors, or `doctor` found a missing requirement · `2` bad command line · `3` input problem (missing file, bad JSON, module threw, unrecognized shape) · `4` no browser or render failed · `5` could not write output · `6` font download failed. With `--json` every outcome, errors included, is one JSON object on stdout.

```json
{
	"ok": false,
	"command": "validate",
	"kind": "message",
	"issues": [
		{
			"severity": "error",
			"code": "EMBED_TITLE_TOO_LONG",
			"path": "$.embeds[0].title",
			"message": "Embed title is 300 characters; the limit is 256.",
			"hint": "Shorten the embed title to at most 256 characters.",
			"docs": "developers/resources/message.mdx#L...",
			"limit": 256,
			"actual": 300
		}
	]
}
```

## Rules that bite most often

- Classic messages: up to 5 action rows; a row holds up to 5 buttons **or** exactly 1 select; `custom_id` is 1-100 characters and unique in the message; link buttons (`style: 5`) take `url` and no `custom_id`; every other button needs a `custom_id`, disabled ones included. An ephemeral reply is `flags: 64`.
- Embeds: up to 10; title 256, description 4096, 25 fields (name 256, value 1024), footer 2048, author 256, and 6000 characters across all embeds.
- Components V2: set `flags: 32768` (`MessageFlags.IsComponentsV2`); then `content` and `embeds` are not allowed, text goes in Text Display (`type: 10`) components. A Section (`type: 9`) needs 1-3 text displays and an accessory (button, thumbnail or Overflow Menu). Buttons and selects inside a Container still sit in an action row (`type: 1`); only a Section's accessory button stands alone.
- Collapsible (`type: 24`) and Overflow Menu (`type: 25`) are Components V2 only.
  - A Collapsible goes at the top level or in a Container, never inside another Collapsible. It has 1-10 `items`: `{ "label", "description"?, "expanded"?, "components": [...] }`, label and description 1-100 characters. An item holds action rows, sections, text displays, media galleries, files and separators.
  - An Overflow Menu goes in an action row beside buttons (5 in total, never beside a select) or as a Section's accessory. It has 1-8 `groups`: `{ "label"?, "components": [...] }`, with at most 8 items across all groups. An item is `{ "type": 26, "style", "label", "description"? }`, label 1-80 characters. Style 1 is default, 2 is danger (both need `custom_id`) and 3 is a link (needs `url`, takes no `custom_id`). To preview one open, set `"preview": { "openOverflow": "<JSON path of the menu>" }`.
- Modals: title 1-45 characters, 1-5 top-level components; wrap inputs in Label (`type: 18`) components; text inputs inside a Label take no `label` of their own.

## Examples

Raw JSON, ticket panel:

```json
{
	"author": { "name": "Ticket Bot", "bot": true },
	"embeds": [
		{
			"title": "Need help?",
			"description": "Open a ticket and staff will reply here.",
			"color": 5793266
		}
	],
	"components": [
		{
			"type": 1,
			"components": [
				{ "type": 2, "style": 1, "label": "Open ticket", "custom_id": "ticket:open" },
				{ "type": 2, "style": 5, "label": "FAQ", "url": "https://example.com/faq" }
			]
		}
	]
}
```

discord.js builders (`panel.mjs`, rendered with `previewcord render panel.mjs`; needs `discord.js` installed in the project; in a `.ts` file write `new ActionRowBuilder<ButtonBuilder>()`):

```js
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";

export default {
	embeds: [
		new EmbedBuilder().setTitle("Need help?").setDescription("Open a ticket.").setColor(0x5865f2),
	],
	components: [
		new ActionRowBuilder().addComponents(
			new ButtonBuilder()
				.setCustomId("ticket:open")
				.setLabel("Open ticket")
				.setStyle(ButtonStyle.Primary),
		),
	],
};
```

Components V2 card with a section, a gallery and a select:

```json
{
	"flags": 32768,
	"components": [
		{
			"type": 17,
			"accent_color": 5793266,
			"components": [
				{
					"type": 9,
					"components": [{ "type": 10, "content": "## Welcome messages\nGreet new members." }],
					"accessory": { "type": 2, "style": 3, "label": "On", "custom_id": "welcome:toggle" }
				},
				{ "type": 14, "divider": true, "spacing": 1 },
				{
					"type": 12,
					"items": [
						{
							"media": { "url": "https://cdn.discordapp.com/embed/avatars/1.png" },
							"description": "Alt text"
						}
					]
				},
				{
					"type": 1,
					"components": [
						{
							"type": 3,
							"custom_id": "language",
							"options": [{ "label": "English", "value": "en" }]
						}
					]
				}
			]
		}
	]
}
```

A thumbnail accessory is `{ "type": 11, "media": { "url": "..." } }`.

Modal: `{ "title": "Report a bug", "custom_id": "bug", "components": [{ "type": 18, "label": "What happened?", "component": { "type": 4, "custom_id": "what", "style": 2 } }] }`.

From code instead of the shell:

```ts
import { render, validate } from "previewcord";
const result = validate(payload); // { ok, kind, issues }
const png = await render(payload, { format: "png", theme: "dark" }); // { data: Uint8Array, size, validation }
```

## Limits of the preview

Fonts: Discord's gg sans and gg mono are not bundled. Run `previewcord fonts` once to cache them. Without them, text uses a fallback font and can wrap differently. Modals render as a static mockup. Mentions show `@unknown-user`, `@unknown-role` and `unknown` unless you name them: `"mentions": { "users": { "<id>": "Nova" }, "roles": { "<id>": { "name": "Mods" } }, "channels": { "<id>": "general" } }`. In a modal the same names label the `default_values` of user, role, mentionable and channel selects. Remote images load only from Discord's CDN unless `--allow-remote`. Rendering waits up to 5 seconds for fonts and images; if they have not settled, the image is still written and the result, stderr and `--json` carry an `ASSET_TIMEOUT` warning. The mention highlight is drawn with `--mentioned` or `"mentioned": true`, and derived only when the payload makes it certain (an ephemeral reply mentioning the interaction user, or `@everyone`/`@here` not suppressed by `allowed_mentions`).
