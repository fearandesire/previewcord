# previewcord

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/gallery/hero.png">
  <img src="docs/gallery/hero.gif" width="340" align="right" alt="Eight Discord previews drawn by previewcord, one after another: an event card with buttons, a shop with three items, an order update with its menu open, release notes with sections that open and close, a bug report form, a poll, a music player and a support ticket.">
</picture>

**Let your AI agent see the Discord messages it builds.**

A CLI and agent skill that turns embeds, buttons, menus and modals into pictures, right in your project.

**Fast, lightweight, easy:** a check in under a second, a picture in about one, a 1.3 MB package with one dependency, and no bot token.

**[See every preview](docs/previews/README.md)** · **[Browse the image files](docs/previews/images)**

## Setup

Pick one. You need [Node.js](https://nodejs.org) 22.20 or newer.

> **On npm 0.1.0:** `doctor`, `fonts`, `mcp` and the `ash` and `onyx` themes need the next version. Until then the plugin's skill works and its MCP server shows as failed.

**Tell your agent** (Claude Code, Codex, Cursor or any agent that runs commands):

```text
Set up previewcord from https://github.com/fearandesire/previewcord,
then show me a preview of one of my bot's messages.
```

**Add the skill yourself** (run it in your bot's folder):

```bash
npx -y skills add fearandesire/previewcord -y
```

**Claude Code plugin** (the skill and the MCP tools, Claude Code 2.1.292 or newer):

```bash
claude plugin install previewcord --marketplace fearandesire/previewcord
```

**Just the command** (no agent). This draws an example to `preview.png`:

```bash
npx -y previewcord demo
```

To keep the `previewcord` command, run `npm install -g previewcord`.

Pictures are drawn in Chrome, Chromium or Edge. If you have none, the first one downloads Chromium once, about 270 MB. On a bare Linux server, run `npx -y playwright install-deps chromium` first. Run `npx -y previewcord doctor` to check Node, the browser and the font cache; it prints the exact fix command for anything missing.

### Add Discord's fonts (optional)

Discord's gg sans and gg mono are not bundled with previewcord. Without them, text uses Noto Sans, Helvetica or Arial and long lines can wrap in a different place. To download Discord's current faces from its web client into your user cache (about 464 KiB, 12 faces):

```bash
previewcord fonts
```

If you haven't installed the command globally, run `npx -y previewcord fonts` instead. Rendering picks the cached fonts up automatically. The command prints the cache path and how to remove it; `previewcord fonts --force` downloads them again after a Discord update. The fonts belong to Discord Inc. and are not redistributed by previewcord: they are fetched only when you run this command, never during render, and they stay on your machine. `PREVIEWCORD_FONT_DIR` overrides the cache location.

## Ask your agent

```text
Preview the ticket panel and show me.
Make the "Open a ticket" button green, then show me before and after.
Discord rejects our rules message with a 400. Find out why and fix it.
```

A before and after comes back as one picture:

![A support ticket message before and after an edit, side by side. The average first reply drops from 4 minutes to 2, and Billing goes from 3 waiting to 0.](docs/gallery/panel-compare.png)

## How accurate is it?

**44 of 45** agent tasks were right on the first try, across three light or free models. [Eval results](eval/results/README.md)

On 8 held-out briefs written after the tool existed (none used to build it; some echo development topics), the previewcord arm passed **15 of 16** brief-runs and a no-previewcord control arm passed **14 of 16** across two light models — a small gap, judged by the local 141-rule validator (not posted to Discord). The control arm's two misses were a wrong Collapsible component type and a plain code fence instead of an `ansi` block; the previewcord arm's one miss was a wrong giveaway hex color. [Benchmark](eval/results/README.md)

**213 of 218** test messages got the same yes or no as Discord itself; the 5 misses are custom emoji that don't exist (not a blind test). [How it was compared](packages/validate/tests/README.md)

**1,026 of 1,026** message parts are drawn, across 222 examples, checked on every change. [The check](docs/fidelity.md#nothing-dropped)

The look is matched by eye and there is no measured match score yet. The pictures on this page were drawn with Discord's gg sans font installed; it isn't bundled, so without it yours use a fallback font and a long line may wrap in a different place. Run `previewcord fonts` once to download Discord's current faces into your user cache. [Known limitations](KNOWN-LIMITATIONS.md)

## Why I made this

I have a lot of bots and do a lot of work with Discord. I wanted a quick, accurate way to make and preview embeds without going to Discohook or another outside preview tool. With this, your agent can do it right where the bot's code lives.

## Use it yourself

These work after `npm install -g previewcord`. Without it, write `npx -y previewcord` in place of `previewcord`.

```bash
previewcord validate message.json                                  # what Discord would reject, and the fix
previewcord render message.json -o message.png                     # a picture
previewcord compare git:HEAD:panel.json panel.json -o change.png   # what your last edit changed
```

It reads JSON or a discord.js builder module. `previewcord --help` lists every option, and the [CLI guide](packages/cli/README.md) explains them.

## Use it in your code

```bash
npm install previewcord
```

```js
import { writeFile } from "node:fs/promises";
import { closeBrowser, render, validate } from "previewcord";

const message = {
	embeds: [{ title: "Need help?", description: "Open a ticket.", color: 0x5865f2 }],
};

const { ok, issues } = validate(message);
if (!ok) console.error(issues);

// installBrowser downloads Chromium once if the machine has no Chrome, Chromium or Edge.
const { data } = await render(message, { installBrowser: true });
await writeFile("message.png", data);
await closeBrowser();
```

Smaller pieces: [React components](packages/core/README.md), [PNG and HTML output](packages/png/README.md), [discord.js conversion](packages/builders/README.md) and [just the checks](packages/validate/README.md), which have no dependencies.

## Use it in GitHub Actions

Put your message JSON in a `payloads/` folder, then add the example workflow to your bot's repository:

```bash
mkdir -p .github/workflows && curl -fsSL https://raw.githubusercontent.com/fearandesire/previewcord/main/examples/github-actions/previewcord.yml -o .github/workflows/previewcord.yml
```

A pull request that touches `payloads/` fails if a message breaks one of Discord's limits. Before and after pictures are attached to the run as `previewcord-renders`.

## More

- [CLI guide](packages/cli/README.md): options, exit codes and JSON output
- [Every check it runs](packages/validate/README.md), each linked to Discord's docs
- [Playground](apps/playground/README.md): edit JSON in the browser and watch the preview change
- [Changelog](CHANGELOG.md): what changed in each version
- [Contributing](CONTRIBUTING.md), and [AGENTS.md](AGENTS.md) for agents working on this repository
- [Report a security problem](SECURITY.md)

previewcord is an independent project. It isn't affiliated with or endorsed by Discord Inc., and "Discord" is their trademark. It is released under the [MIT license](LICENSE); third-party work keeps its own license, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
