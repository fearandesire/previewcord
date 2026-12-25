# @previewcord/builders

Part of [previewcord](https://www.npmjs.com/package/previewcord), the CLI and agent skill that lets your AI agent see the Discord messages it builds. Use this package to turn discord.js builders into previewcord input.

Turns whatever a bot author has into previewcord input: raw API JSON, interaction responses, webhook bodies, bare embeds, arrays, and discord.js builders (anything with `toJSON()`).

```bash
npm install @previewcord/builders
```

```ts
import { normalize } from "@previewcord/builders";

const result = normalize({ type: 4, data: { embeds: [new EmbedBuilder().setTitle("Hi")] } });
// { kind: "message", payload: { embeds: [{ title: "Hi" }] }, message: RenderMessage, notes: ["Unwrapped ..."] }
```

`payload` is what Discord receives; `message` (or `modal`) is what the renderer draws. `discord.js` is an optional peer: builders are recognized by `toJSON()`, so nothing imports discord.js. `fromBuilders(input)` remains for the older `BuildersInput` shape. It accepts builder objects anywhere it accepts embeds or components, calls `.toJSON()` on any object that has one and passes raw JSON through unchanged. Install discord.js yourself if you use its builders.
