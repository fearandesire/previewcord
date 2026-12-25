# previewcord

Power your AI tools with 1:1 previews of the embeds, message components and action rows your Discord bots send.

**Fast, lightweight and easy to use.** A check takes under a second and a picture about a second. The command is a 1.3 MB package with one dependency, and one prompt sets it up. You don't need a bot token or a test server.

Give it JSON or discord.js builders, and you get back a picture plus anything that breaks Discord's limits and how to fix it, for classic messages, Components V2 and modals.

**Have a coding agent?** [Copy one prompt](#use-it-with-your-ai-agent) and it sets everything up for you.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/gallery/hero.png">
  <img src="docs/gallery/hero.gif" width="640" alt="Eight Discord previews drawn by previewcord, one after another: an event card with buttons, a shop with three items, an order update with its menu open, release notes with sections that open and close, a bug report form, a poll, a music player and a support ticket.">
</picture>

**[See every preview](docs/previews/README.md)** · **[Browse the image files](docs/previews/images)**

## How accurate is it?

**44 of 45** agent tasks were right on the first try, across three light or free models. [Eval results](eval/results/README.md)

**213 of 218** test messages got the same yes or no as Discord itself; the 5 misses are custom emoji that don't exist (not a blind test). [How it was compared](packages/validate/tests/README.md)

**1,026 of 1,026** message parts are drawn, across 222 examples, checked on every change. [The check](docs/fidelity.md#nothing-dropped)

The look is matched by eye and there is no measured match score yet. The font differs too, so a long line may wrap in a different place. [Known limitations](KNOWN-LIMITATIONS.md)

## Use it with your AI agent

This tool was built for coding agents first. An agent can write a perfectly good embed and still have no idea what it looks like. With previewcord it can look, notice the button in the wrong place, and fix it before you ever see it.

Paste this into Claude Code, Codex, Cursor, or any agent that can run commands:

<!-- before-npm: drop the npm sentence from this prompt once the package is published -->

```text
Set up previewcord for this project.

Clone https://github.com/fearandesire/previewcord.git
to ~/previewcord, then follow "Install" in its
README.md, including "Add the skill". It is not on
npm yet, so don't install it from there.

Then render one of my bot's messages and show me.
```

After that, ask for what you want in plain words. Swap in the names of your own messages:

```text
Preview the ticket panel and show me.
```

```text
Make the "Open a ticket" button green,
then show me before and after.
```

```text
Discord rejects our rules message with a 400.
Find out why, fix it, and show me the result.
```

```text
Add a GitHub Actions check for our bot's messages,
using previewcord's example workflow.
```

A before and after comes back as one picture. In this one, the reply time and the queue counts changed:

![A support ticket message before and after an edit, side by side. The average first reply drops from 4 minutes to 2, and Billing goes from 3 waiting to 0.](docs/gallery/panel-compare.png)

## Why I made this

I have a lot of bots and do a lot of work with Discord. I wanted a quick, accurate way to make and preview embeds without going to Discohook or another outside preview tool. With this, your agent can do it right where the bot's code lives.

## Install

You need [Git](https://git-scm.com), [Bun](https://bun.sh) and [Node.js](https://nodejs.org) 22.20 or newer.

<!-- before-npm: replace this block with the npm install once the package is published -->

previewcord isn't on npm yet, so you build it once from source.

```bash
git clone https://github.com/fearandesire/previewcord.git ~/previewcord
cd ~/previewcord
bun install
bun run build
cd packages/cli
bun link
```

<!-- /before-npm -->

Check that it worked:

```bash
previewcord --version
```

This installs the command for your whole computer, so your bot's `package.json` doesn't change. If your shell can't find the command, add `~/.bun/bin` to your `PATH`. Keep the `~/previewcord` folder, because the command runs from it. To update, run `git pull`, `bun install` and `bun run build` there.

### Add the skill

The [skill](skills/previewcord/SKILL.md) is a short guide that teaches your agent when to reach for the command and how to use it. Run this in your bot's folder:

```bash
npx skills add fearandesire/previewcord --skill previewcord --agent claude-code codex -y
```

It adds the skill to your project in the two folders agents look in:

| Your agent                           | Where it reads the skill | To call it by name |
| ------------------------------------ | ------------------------ | ------------------ |
| Claude Code                          | `.claude/skills/`        | `/previewcord`     |
| Codex                                | `.agents/skills/`        | `$previewcord`     |
| Cursor                               | `.agents/skills/`        | `/previewcord`     |
| GitHub Copilot, Gemini CLI, OpenCode | `.agents/skills/`        | Just ask           |

You rarely need the name. The agent picks the skill up on its own when you ask about a Discord message. Start a new session if it doesn't notice the skill right away.

If your agent doesn't support skills, add this line to your project's `AGENTS.md`:

```md
Before you change any message this bot sends, read .agents/skills/previewcord/SKILL.md and preview the result.
```

## Use it yourself

Check a message. This one has a color Discord won't accept:

```bash
echo '{"embeds":[{"title":"Hi","color":16777216}]}' | previewcord validate
```

```text
1 error(s), 0 warning(s):
error  $.embeds[0].color  EMBED_COLOR_OUT_OF_RANGE  Embed color 16777216 is outside the RGB range 0-16777215. Fix: Use an RGB integer such as 0x5865f2 (5793266).
```

Every problem comes with the exact field, the limit and the fix. Next, draw a message. The repository has examples to try:

```bash
cd ~/previewcord/docs/gallery
previewcord render shop-card.json -o ~/shop-card.png
previewcord render overflow-menu.json -o ~/overflow-menu.png
```

| Pictures and buttons                                                                                                                                                           | An open menu                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![A shop card for a Crystal Sword at 450 coins, with a small picture of the sword, a large picture of a snowy forge, and Buy and Wishlist buttons](docs/gallery/shop-card.png) | ![An order update with its three-dot menu open, listing Change address, Get the invoice, Cancel order in red, and Returns policy](docs/gallery/overflow-menu.png) |

| Sections that open and close                                                                                                | A modal                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| ![Release notes for Pixel Garden 2.4, with What's new open and Fixes and Known issues closed](docs/gallery/collapsible.png) | ![A Report a bug form with a summary field, a severity menu, a longer text box, and Cancel and Submit buttons](docs/gallery/bug-modal.png) |

See what your last edit did, by comparing a file with the version in your last commit:

```bash
previewcord compare git:HEAD:panel.json panel.json -o change.png
```

Pictures are drawn in Chrome, Chromium or Edge. If you have none of them, the first render downloads a copy of Chromium once, about 270 MB. Checking a message never opens a browser.

`previewcord --help` lists every option, and the [CLI guide](packages/cli/README.md) explains them.

## Use it in your code

Pack the folder you built above into a file, then install that file in your bot. Swap `~/my-bot` for your bot's folder:

<!-- before-npm: replace this block with the npm install once the package is published -->

```bash
cd ~/previewcord/packages/cli
bun pm pack --destination ~/my-bot
cd ~/my-bot
npm install --save-dev ./previewcord-0.0.1.tgz
```

<!-- /before-npm -->

Commit the `.tgz` file too, so the install works for your teammates and in CI.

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

The repository is also split into smaller packages, if you only want one piece. They aren't on npm yet either, so for now you use them from inside the cloned folder: [React components](packages/core/README.md), [PNG and HTML output](packages/png/README.md), [discord.js conversion](packages/builders/README.md), or [just the checks](packages/validate/README.md), which has no dependencies.

## Use it in GitHub Actions

Put your message JSON in a `payloads/` folder, then copy the example workflow into your bot's repository:

```bash
mkdir -p .github/workflows
cp ~/previewcord/examples/github-actions/previewcord.yml .github/workflows/
```

Each pull request that touches `payloads/` fails if a message breaks one of Discord's limits. Before and after pictures are attached to the run as `previewcord-renders`. The [workflow file](examples/github-actions/previewcord.yml) installs everything it needs.

## More

- [CLI guide](packages/cli/README.md): options, exit codes and JSON output
- [Every check it runs](packages/validate/README.md), each linked to Discord's docs
- [Playground](apps/playground/README.md): edit JSON in the browser and watch the preview change
- [Contributing](CONTRIBUTING.md), and [AGENTS.md](AGENTS.md) for agents working on this repository
- [Report a security problem](SECURITY.md)

previewcord is an independent project. It isn't affiliated with or endorsed by Discord Inc., and "Discord" is their trademark. It is released under the [MIT license](LICENSE); third-party work keeps its own license, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
