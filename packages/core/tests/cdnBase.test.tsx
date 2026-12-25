import { describe, expect, it } from "bun:test";
import { ButtonStyle, ComponentType } from "discord-api-types/v10";
import { renderToStaticMarkup } from "react-dom/server";
import { Message } from "../src/components/Message.js";
import type { RenderMessage } from "../src/types.js";

const content = "<:x:123>";
const embeds: RenderMessage["embeds"] = [
	{ description: "<:description:234>", fields: [{ name: "<:name:345>", value: "<:value:456>" }] },
];
const section = {
	type: ComponentType.Section as const,
	components: [{ type: ComponentType.TextDisplay as const, content: "<:section:789>" }],
	accessory: {
		type: ComponentType.Button as const,
		style: ButtonStyle.Primary as const,
		custom_id: "test",
		label: "Test",
	},
};
const components: RenderMessage["components"] = [
	{ type: ComponentType.TextDisplay, content: "<:top:567>" },
	section,
	{
		type: ComponentType.Container,
		components: [{ type: ComponentType.TextDisplay, content: "<:container:678>" }, section],
	},
];

function expectEmojiSources(html: string, base: string, ids: string[]) {
	const sources = [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1]);
	expect(sources).toHaveLength(ids.length);
	for (const [index, id] of ids.entries()) {
		expect(sources[index]).toStartWith(`${base}/emojis/${id}.`);
	}
}

describe("Message cdnBase", () => {
	it("uses the custom CDN for content emoji", () => {
		const html = renderToStaticMarkup(
			<Message data={{ content, cdnBase: "https://example.test" }} />,
		);
		expectEmojiSources(html, "https://example.test", ["123"]);
	});

	it("uses the custom CDN for embed descriptions and field names and values", () => {
		const html = renderToStaticMarkup(
			<Message data={{ embeds, cdnBase: "https://example.test" }} />,
		);
		expectEmojiSources(html, "https://example.test", ["234", "345", "456"]);
	});

	it("uses the custom CDN for top-level and nested V2 text displays", () => {
		const html = renderToStaticMarkup(
			<Message data={{ flags: 1 << 15, components, cdnBase: "https://example.test" }} />,
		);
		expectEmojiSources(html, "https://example.test", ["567", "789", "678", "789"]);
	});

	it("keeps the default Discord CDN throughout both component trees", () => {
		const classic = renderToStaticMarkup(<Message data={{ content, embeds }} />);
		const v2 = renderToStaticMarkup(<Message data={{ flags: 1 << 15, components }} />);
		expectEmojiSources(classic, "https://cdn.discordapp.com", ["123", "234", "345", "456"]);
		expectEmojiSources(v2, "https://cdn.discordapp.com", ["567", "789", "678", "789"]);
		expect(classic + v2).not.toContain("example.test");
	});
});
