# Fidelity oracle

The oracle is how previewcord will be measured against the real Discord client instead of judged
by eye. No row has a measured pixel-diff score yet. It has three parts:

1. **Coverage matrix** ([coverage.md](coverage.md)): one fixture per row under
   `fixtures/coverage/<area>/<id>.json`, generated into the matrix by `bun run coverage`.
2. **Reference captures**: screenshots of each fixture in the signed-in Discord web client.
3. **Score**: `bun run fidelity` renders every fixture and pixel-diffs it against its capture.

## Geometry against measured live-client rectangles

An interim, dev-only check measures previewcord against the live-client rectangles published by
[discord-ui-mcp](https://github.com/jamie5w/discord-ui-mcp/tree/0bb9e808db7652718e45fca2f9dad9884723cc90)
(MIT). It covers 27 message cases and 10 modal cases. The two V2 gallery fixtures whose y positions
come from that renderer rather than Discord are excluded. The source checkout supplies the fixtures
and rectangles at run time; neither is vendored into previewcord.

At source commit `0bb9e80`, **280 rectangles were compared: 269 were within the source's 0.55 px
bar, 11 were over it, median error was 0.00 px and worst error was 32 px**. The first run of this
check measured 94 of 269 within the bar. The set grew by 11 rows as parts that were missing or not
drawn became measurable, so the two counts are not over the same rows. Another 36 rows are excluded
because they have no element to map to, among them message and modal chrome, reaction parts and the
inner parts of a text preview. This is a geometry measurement, not a pixel-diff or a parity score.

The 11 rows over the bar:

- 8 rows in one collapsible fixture are 0.625 px off, from an uploaded image with no size in the
  payload.
- 2 modal upload hints are about 1.9 px narrower, because previewcord says 10 MB and the source
  says 20 MB.
- 1 file card's size line is 32 px narrower, because previewcord draws a download button and the
  source draws none.

[KNOWN-LIMITATIONS.md](../KNOWN-LIMITATIONS.md#geometry-rows-over-the-bar) explains each.

The source measured Discord's visual refresh in Ash at a 1264 px message width, with en-GB and gg
sans. This run matched the theme, width, locale, UTC clock and cached gg sans/gg mono fonts, in
Playwright's full Chromium build. The modal upload hint differs as above, and modal rectangles are
from the source's static mockup. The rectangles are mapped selectors, not our own client capture;
[the mapping table](fidelity/geometry-mappings.md) documents every target and exclusion.
[The full result](fidelity/geometry.md) has each fixture and every row over the bar. Reproduce with
`bun run fidelity:geometry --rival /path/to/discord-ui-mcp --write-docs` after running
`previewcord fonts`.

## Nothing dropped

On every change CI draws 222 examples: the 178 coverage fixtures ([coverage.md](coverage.md)) and 44
whole bot screens (`fixtures/corpus`). It checks that all 1,026 parts of their payloads (text,
buttons, images, emoji and so on) show up in the drawing. Run it with `bun run presence`. It shows
that nothing is left out, not that the drawing looks like Discord.

## Fixture format

A fixture is the Discord API payload, plus how to make Discord show it.

```jsonc
{
	"id": "embed-thumbnail", // kebab-case, equals the file name
	"title": "Thumbnail", // what the row shows
	"area": "embeds", // folder: message-chrome, markdown, embeds, attachments, polls,
	// components-v1, components-v2, modals
	"covers": ["embed:thumbnail"], // coverage keys this row proves
	"docs": "https://discord.com/developers/docs/resources/message#embed-object",
	"delivery": "message", // message | interaction | modal
	"files": ["square.png"], // uploaded from fixtures/coverage/assets/, used as attachment://
	"payload": {
		"embeds": [{ "title": "Thumbnail", "thumbnail": { "url": "attachment://square.png" } }],
	},
}
```

Optional keys:

| Key                           | Meaning                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `setup.replyTo`               | Post this message first and send `payload` as a reply to it.                                    |
| `setup.initial`, `setup.edit` | Post `initial`, then edit the message to `edit` so the client shows "(edited)".                 |
| `setup.reactions`             | Reactions the bot adds after posting (`name:id` for custom emoji).                              |
| `setup.expirePoll`            | End the poll right away; `capture.target: "poll-result"` captures Discord's result message.     |
| `client.action`               | `open-select` or `open-overflow`: open the first select or overflow menu before the screenshot. |
| `capture.waitForEmbeds`       | The payload is a link; wait for Discord to unfurl it before capturing.                          |
| `requires`                    | Template variables without which the row cannot be captured (skipped instead of failing).       |

Deliveries:

- `message`: the test bot posts `payload` to the test channel.
- `interaction`: the signed-in client runs `/fixture id:<id>` and the bot replies with `payload`
  (interaction header, ephemeral notice).
- `modal`: the signed-in client runs `/fixture id:<id>` and the bot opens `payload` as a modal.

Template variables (`{{USER_ID}}`, `{{ROLE_ID}}`, `{{CHANNEL_ID}}`, `{{EMOJI_ID}}`,
`{{ANIMATED_EMOJI_ID}}`, `{{COMMAND_ID}}`, `{{SKU_ID}}`) stand for objects that exist only in
the test guild; the capture pipeline fills them in.

## Adding a row

1. Add `fixtures/coverage/<area>/<id>.json`. Put new images in `fixtures/coverage/assets/`.
2. If it proves something new, add its key to `CONTRACT` in `packages/fidelity/src/coverage.ts`.
   Keys from discord-api-types enums are added for you.
3. Run `bun run coverage` and commit `docs/coverage.md`. CI runs `bun run coverage --check`.

## Scoring

```bash
bun run fidelity                    # every row, dark and light, against fixtures/coverage/references
bun run fidelity --filter embed-    # only rows whose id contains "embed-"
bun run fidelity --render-only      # render the whole matrix without diffing (CI runs this)
bun run fidelity --update-scores    # also write docs/fidelity/scores.json and the matrix columns
bun run fidelity --max-median 1     # exit 1 if a theme's median mismatch is above 1%
bun run fidelity --font-dir ~/fonts/gg-sans  # render with the client's font (never committed)
```

For each row and theme the command renders the fixture through the shipped PNG pipeline
(`renderMessageToPng`; modals through `<Modal>`) at the reference's width and device scale, then
compares it with `pixelmatch` (per-pixel threshold 0.1, anti-aliasing ignored). Both images are
anchored top-left; area only one of them covers counts as mismatched, so wrong heights and widths
cost score. **Mismatch** is differing pixels over the union area; the summary is the median over
measured rows. Rows without a reference render but are not scored. Scores against real captures should render with
Discord's font: run `previewcord fonts` to cache Discord's current gg sans and gg mono, or point `--font-dir` (or `FIDELITY_FONT_DIR`) at a local folder of gg sans files (when
some file names start with `ggsans`, only those are used); weight
and style come from the file names. gg sans is proprietary, so it never enters the repository, CI or
an artifact; without it, text metrics differ from the client and the score includes that gap.

Output goes to `.fidelity/`: `<theme>/<id>.{render,reference,diff}.png`, `results.json`, and
`report.html` (worst rows first, reference beside render beside diff).

References live in `fixtures/coverage/references/<theme>/<id>.png` with a `<id>.json` sidecar
(`width`, `deviceScaleFactor`, `source`, `capturedAt`, `clientBuild`, and the `message` Discord
returned, which supplies unfurled embeds). Override the directory with `--refs` or
`FIDELITY_REFS_DIR`. Discohook and other renderers are never references.

## Capturing references

`bun run fidelity:capture --theme dark` makes Discord show every fixture and screenshots it in
the signed-in web client, writing `fixtures/coverage/references/dark/<id>.{png,json}`. It needs a
test bot, a test server and a dedicated test user. Nothing is read from files except the client
session; every secret comes from the environment.

| Variable                                                      | Required | What it is                                                         |
| ------------------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| `DISCORD_BOT_TOKEN`                                           | yes      | Bot token of the test application                                  |
| `DISCORD_APPLICATION_ID`                                      | yes      | The test application's id                                          |
| `DISCORD_GUILD_ID`                                            | yes      | Test server id; the bot is a member                                |
| `DISCORD_CHANNEL_ID`                                          | yes      | Text channel fixtures are posted to                                |
| `FIDELITY_CLIENT_STATE`                                       | yes      | Path to the test user's saved session (`bun run fidelity:login`)   |
| `FIDELITY_USER_ID`                                            | no       | User for mentions and user-select defaults (usually the test user) |
| `FIDELITY_ROLE_ID`                                            | no       | Role for mentions and role-select defaults                         |
| `FIDELITY_EMOJI_ID`                                           | no       | Custom emoji named `fidelity` in the test server                   |
| `FIDELITY_ANIMATED_EMOJI_ID`                                  | no       | Animated custom emoji named `fidelity_animated`                    |
| `FIDELITY_SKU_ID`                                             | no       | SKU for the premium button row (monetized apps only)               |
| `FIDELITY_VIEWPORT_WIDTH`                                     | no       | Client window width in CSS px (default 1280)                       |
| `FIDELITY_DEVICE_SCALE`                                       | no       | Device scale factor of captures (default 1)                        |
| `DISCORD_API_BASE`, `DISCORD_WEB_BASE`, `DISCORD_GATEWAY_URL` | no       | Overrides, used by the stub-Discord test                           |

Rows whose optional variables are unset are skipped and reported, never captured wrong.
`bun run fidelity:capture --env` prints this list.

### One-time setup

1. In the Developer Portal, create the test application. Name its bot **Fidelity** and set its
   avatar to `fixtures/coverage/assets/avatar.png`, so message-chrome rows compare like for like.
2. Invite it to a private test server with the `bot` and `applications.commands` scopes and the
   View Channel, Send Messages, Embed Links, Attach Files, Add Reactions, Read Message History and
   Manage Messages permissions. The pipeline registers a guild command `/fixture`.
3. In the server, add a role, a custom emoji `fidelity` and an animated emoji `fidelity_animated`.
4. Create a dedicated test user and join it to the server. Set its client to the theme you capture,
   100% zoom, 16px font scaling, cozy message display, and embeds and link previews on.
5. On a machine with a display, run `bun run fidelity:login`, sign in, and keep the saved
   `.fidelity/client-state.json` private: it is that account's session.

### Each capture

```bash
bun run fidelity:capture --theme dark            # the test user's client must be in Dark
# switch the test user to Light, then
bun run fidelity:capture --theme light
bun run fidelity --update-scores                 # score, and fill the matrix columns
```

`--filter <text>` captures a subset, `--keep` leaves posted messages in the channel (they are
deleted by default), `--headed` shows the browser.

How each delivery is produced: `message` rows are posted by the bot over REST (replies, edits,
reactions and poll expiry included); `interaction` and `modal` rows are typed as
`/fixture id:<id>` in the client, and the bot answers over the gateway with the payload or modal.
Open-select and open-overflow rows open the menu and capture the message together with its popout. Unfurl rows
wait for Discord's embed and store the returned message, which `bun run fidelity` renders.

The client's DOM selectors live in one place, `SELECTORS` in
`packages/fidelity/src/capture/client.ts`. `packages/fidelity/tests/capture.e2e.ts` runs the whole
pipeline against a stub Discord (REST, gateway and a client page with the same DOM contract) in CI.

## The bot UI corpus

`fixtures/coverage` isolates one feature per row. `fixtures/corpus` holds whole bot UIs, the
combinations people build: ticket panels, music players, shops, polls, settings pages, modals. The
file format is the same without `area` and `covers`, and images come from the same
`fixtures/coverage/assets`. To add one, write `fixtures/corpus/<id>.json`, then run `bun test
packages/fidelity` (the payload must pass `@previewcord/validate`) and `bun run presence`.
`bun run fidelity` and the capture pipeline cover both sets.

## The presence gate

`bun run presence` renders every row and UI, then looks up each payload node by its `data-dp-path`
([contract](dp-path.md)). The element must exist once, be visible, and show the node's text,
image and emoji. The gate reads the page, not a screenshot, so it says which node was dropped.

Nodes that fail are recorded in `packages/fidelity/presence-gaps.json`: some are not drawn, others are
drawn but their component does not write `data-dp-path` yet. **The gate cannot catch the loss of a
recorded node.** It protects a node only once its component writes the path and the gap leaves the
file. The first line `bun run presence` prints says how many nodes are protected ("drawn").

CI fails on a gap that is not in the file, and on a recorded gap that has been fixed: run
`bun run presence --update` and commit the smaller file. The file should only shrink.
