# previewcord

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/gallery/hero.png">
  <img src="docs/gallery/hero.gif" width="340" align="right" alt="Eight Discord previews drawn by previewcord, one after another: an event card with buttons, a shop with three items, an order update with its menu open, release notes with sections that open and close, a bug report form, a poll, a music player and a support ticket.">
</picture>

**Let your AI agent see the Discord messages it builds.**

A fast little CLI and agent skill that turns embeds, buttons, menus and modals into pictures, right in your project.

**Fast, lightweight, easy:** a check in under a second, a picture in about one, a 1.3 MB package with one dependency, and no bot token.

**[See every preview](docs/previews/README.md)** · **[Browse the image files](docs/previews/images)**

## Setup

Pick one. You need [Node.js](https://nodejs.org) 22.20 or newer.

**Tell your agent** (Claude Code, Codex, Cursor or any agent that runs commands):

```text
Set up previewcord from https://github.com/fearandesire/previewcord,
then show me a preview of one of my bot's messages.
```

**Add the skill yourself** (run it in your bot's folder):

```bash
npx -y skills add fearandesire/previewcord -y
```

**Just the command** (no agent). This draws a first message to `preview.png`:

```bash
echo '{"embeds":[{"title":"Need help?","color":5793266,
  "description":"Open a ticket and staff will reply here."}],
  "components":[{"type":1,"components":[
    {"type":2,"style":1,"label":"Open ticket","custom_id":"open"}]}]}' |
  npx -y previewcord render -o preview.png
```

To keep the `previewcord` command, run `npm install -g previewcord`.

Pictures are drawn in Chrome, Chromium or Edge. If you have none, the first one downloads Chromium once, about 270 MB. On a bare Linux server or container, run `npx -y playwright install-deps chromium` as root first.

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

**213 of 218** test messages got the same yes or no as Discord itself; the 5 misses are custom emoji that don't exist (not a blind test). [How it was compared](packages/validate/tests/README.md)

**1,026 of 1,026** message parts are drawn, across 222 examples, checked on every change. [The check](docs/fidelity.md#nothing-dropped)

The look is matched by eye and there is no measured match score yet. The font differs too, so a long line may wrap in a different place. [Known limitations](KNOWN-LIMITATIONS.md)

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
- [Contributing](CONTRIBUTING.md), and [AGENTS.md](AGENTS.md) for agents working on this repository
- [Report a security problem](SECURITY.md)

previewcord is an independent project. It isn't affiliated with or endorsed by Discord Inc., and "Discord" is their trademark. It is released under the [MIT license](LICENSE); third-party work keeps its own license, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
