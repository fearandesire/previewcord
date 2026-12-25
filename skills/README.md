# previewcord for Claude Code

This plugin lets Claude Code see the Discord messages it builds: embeds, buttons, select menus, Components V2 layouts and modals. No bot token.

```bash
claude plugin install previewcord --marketplace fearandesire/previewcord
```

It installs two things:

- The [previewcord skill](previewcord/SKILL.md), which tells the agent how to run the `previewcord` command.
- The previewcord MCP server, started with `npx -y previewcord@<version> mcp` at the version in [plugin.json](.claude-plugin/plugin.json). It needs a previewcord newer than 0.1.0.

## What it runs and fetches

It needs [Node.js](https://nodejs.org) 20.19 or newer. `npx` downloads the previewcord package from npm. The server runs on your machine over stdin and stdout and opens no port. Payload modules you ask it to preview run on your machine. Drawing a picture uses an installed Chrome, Chromium or Edge, or downloads a headless Chromium once. Images in a payload load only from `data:` URLs and Discord's own image hosts unless you allow others. Discord's fonts are downloaded only if you run `previewcord fonts`.

[Source, documentation and support](https://github.com/fearandesire/previewcord). MIT license.
