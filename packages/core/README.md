# @previewcord/core

Part of [previewcord](https://www.npmjs.com/package/previewcord), the CLI and agent skill that lets your AI agent see the Discord messages it builds. Use this package to draw them inside your own React app.

React components that draw Discord messages, embeds, classic components, Components V2 and modals from `discord-api-types/v10` JSON. No browser, no Playwright.

```bash
npm install @previewcord/core
```

```tsx
import { Message, Modal } from "@previewcord/core";
import { renderToStaticMarkup } from "react-dom/server";

const html = renderToStaticMarkup(
	<Message data={{ content: "Hello", embeds: [{ title: "Hi" }] }} />,
);
```

## Example

```tsx
import { Message, type RenderMessage } from "@previewcord/core";

const message: RenderMessage = {
	author: { name: "Release Bot", bot: true },
	content: "Build **#482** passed.",
	embeds: [
		{
			title: "Deploy summary",
			description: "3 services updated.",
			color: 0x5865f2,
			fields: [
				{ name: "Region", value: "us-east", inline: true },
				{ name: "Duration", value: "2m 14s", inline: true },
			],
		},
	],
};

export function Preview() {
	return <Message data={message} />;
}
```

The package also exports the individual components: `Embed`, `Button`, `ActionRow`, `Container`, `Modal` and others.

## Props

`data` is a `RenderMessage`: the Discord message body plus display keys (`author`, `theme`, `appearance`, `width`, `files`, `cdnBase`, `mentions`, `timestamp`, `now`, `timeZone`, `locale`, `preview`). Peer dependencies: `react` and `react-dom` 18 or 19. Styles are inline; `@previewcord/core/styles` is an optional precompiled stylesheet.

The keys that need explaining:

- `theme` is `"dark"` (the default), `"light"`, `"ash"` or `"onyx"`.
- `flags` is the message flags bitfield. Set bit 15 (`1 << 15`, `IS_COMPONENTS_V2`) to render `components` as a Components V2 tree.
- `files` is a list of `{ name, url }` entries. They resolve `attachment://name` URIs in the payload. An image with no matching file draws the client's "Image failed to load." tile.
- `preview.openOverflow` draws one Components V2 overflow menu open. Name the menu by its JSON path, such as `$.components[1].components[2]`.
- `appearance: "refresh"` renders pill buttons. The message background and containers follow the client's own values either way. See [KNOWN-LIMITATIONS.md](https://github.com/fearandesire/previewcord/blob/main/KNOWN-LIMITATIONS.md) for how close it is to the client.
- `width` sets the message width in CSS pixels.
- `cdnBase` sets the custom emoji URL base in message content, embed descriptions and fields, and Components V2 text displays (including those nested in containers and sections). It defaults to `https://cdn.discordapp.com`. In PNG output, a host other than Discord's CDN loads only if it is also in `allowRemoteHosts`.

The full type is in [src/types.ts](https://github.com/fearandesire/previewcord/blob/main/packages/core/src/types.ts).
