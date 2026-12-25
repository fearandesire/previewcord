import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, renderableNodes, type RenderMessage } from "../src/index.js";

const paths = (html: string) => [...html.matchAll(/data-dp-path="([^"]+)"/g)].map((m) => m[1]!);
const render = (data: RenderMessage) => renderToStaticMarkup(<Message data={data} />);
const expected = (data: RenderMessage) => renderableNodes(data).map((n) => n.path);

const image = (name: string) => ({ url: `https://a.test/${name}.png`, width: 40, height: 40 });
const file = (id: string, filename: string) => ({
	id,
	filename,
	size: 10,
	url: `https://a.test/${filename}`,
	proxy_url: `https://a.test/${filename}`,
});

const spacer = { name: "s", value: "s", inline: true };

const payloads: Record<string, RenderMessage> = {
	"full embeds, a merged gallery and rows": {
		content: "hello",
		embeds: [
			{
				url: "https://a.test",
				title: "Title",
				description: "Text",
				provider: { name: "Provider" },
				author: { name: "Author", icon_url: "https://a.test/i.png" },
				thumbnail: image("t"),
				image: image("1"),
				footer: { text: "Footer", icon_url: "https://a.test/f.png" },
				timestamp: "2026-01-01T00:00:00.000Z",
				fields: [
					{ name: "a", value: "1", inline: true },
					{ name: "b", value: "2" },
					{ name: "c", value: "3", inline: true },
				],
			},
			{ title: "Between" },
			{ url: "https://a.test", image: image("2") },
		],
		components: [
			{
				type: 1,
				components: [
					{ type: 2, style: 1, label: "Go", custom_id: "a" },
					{ type: 2, style: 5, label: "Link", url: "https://a.test" },
				],
			},
			{
				type: 1,
				components: [
					{ type: 3, custom_id: "s", options: [{ label: "One", value: "1", default: true }] },
				],
			},
		],
	},
	"mixed attachments keep payload indexes": {
		attachments: [
			file("1", "a.txt"),
			file("2", "b.png"),
			file("3", "shown.png"),
			file("4", "c.png"),
		],
		embeds: [{ title: "x", image: { url: "attachment://shown.png" } }],
		files: [{ name: "shown.png", url: "https://a.test/shown.png" }],
	},
	"a poll": {
		poll: {
			question: { text: "Q" },
			answers: [
				{ answer_id: 1, poll_media: { text: "A", emoji: { id: null, name: "🎉" } } },
				{ answer_id: 2, poll_media: { text: "B" } },
			],
			expiry: null,
			allow_multiselect: false,
			layout_type: 1,
		},
	} as unknown as RenderMessage,
	"an image link": {
		content: "https://a.test/cat.png",
		embeds: [{ type: "image", url: "https://a.test/cat.png", thumbnail: image("cat") }],
	} as unknown as RenderMessage,
	"an image embed with its own text keeps its card": {
		embeds: [
			{
				type: "image",
				title: "Weekly chart",
				description: "Signups are up.",
				image: image("chart"),
				fields: [{ name: "a", value: "1" }],
			},
		],
	} as unknown as RenderMessage,
	"an image embed without media keeps the link": {
		content: "https://a.test/x",
		embeds: [{ type: "image", url: "https://a.test/x" }],
	} as unknown as RenderMessage,
	"a GIF with only a video": {
		content: "https://a.test/x",
		embeds: [
			{
				type: "gifv",
				url: "https://a.test/x",
				video: { url: "https://a.test/x.mp4", width: 200, height: 100 },
			},
		],
	} as unknown as RenderMessage,
	"more images than one embed shows": {
		embeds: ["1", "2", "3", "4", "5"].map((n) => ({ url: "https://a.test", image: image(n) })),
	},
	"videos with and without a poster": {
		embeds: [
			{ title: "a", video: { url: "https://a.test/a.mp4" }, image: image("a") },
			{
				title: "b",
				video: { url: "https://a.test/b.mp4" },
				image: image("b"),
				thumbnail: image("t"),
			},
		],
	} as unknown as RenderMessage,
	"whitespace text and a repeated field object": {
		content: "  ",
		embeds: [
			{ title: " ", description: "\n", fields: [spacer, { name: "a", value: "1" }, spacer] },
		],
	},
	"numbers where text belongs": {
		content: 42,
		embeds: [
			{ title: 2026, description: "Season recap" },
			{ title: "Score", description: 42 },
		],
	} as unknown as RenderMessage,
	"images that follow a video with the same url": {
		embeds: [
			{ url: "https://a.test", video: { url: "https://a.test/a.mp4" }, thumbnail: image("t") },
			{ url: "https://a.test", image: image("1") },
		],
	} as unknown as RenderMessage,
	"video and thumbnail without a url": {
		embeds: [{ title: "a", video: {}, thumbnail: {}, image: image("a") }],
	} as unknown as RenderMessage,
	"an image embed with a timestamp keeps its card": {
		embeds: [{ type: "image", image: image("a"), timestamp: "2026-01-01T00:00:00.000Z" }],
	} as unknown as RenderMessage,
	"an attachment name with a quote": {
		attachments: [file("1", 'a"b.png')],
		embeds: [{ image: { url: 'attachment://a"b.png' } }],
		files: [{ name: 'a"b.png', url: "https://a.test/ab.png" }],
	},
};

describe("data-dp-path on classic messages", () => {
	it("marks every node exactly once", () => {
		const failures: string[] = [];
		for (const [name, payload] of Object.entries(payloads)) {
			try {
				expect(paths(render(payload)).sort()).toEqual(expected(payload).sort());
			} catch (error) {
				failures.push(`${name}: ${(error as Error).message}`);
			}
		}
		expect(failures).toEqual([]);
	});

	it("marks the options of an open select", () => {
		const html = render({
			preview: { openSelect: "s" },
			components: [
				{
					type: 1,
					components: [{ type: 3, custom_id: "s", options: [{ label: "One", value: "1" }] }],
				},
			],
		});
		expect(paths(html)).toContain("$.components[0].components[0].options[0]");
	});

	it("never empties a message whose embed has nothing to show", () => {
		expect(render(payloads["an image embed without media keeps the link"]!)).toContain(
			'href="https://a.test/x"',
		);
		expect(render(payloads["a GIF with only a video"]!)).toContain('role="img"');
		expect(render(payloads["an image embed with its own text keeps its card"]!)).toContain(
			"Signups are up.",
		);
	});

	it("draws an unfurled image link as the image alone", () => {
		const html = render(payloads["an image link"]!);
		expect(html).not.toContain("<article");
		expect(html).toContain('src="https://a.test/cat.png"');
	});
});
