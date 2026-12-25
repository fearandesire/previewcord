import { describe, expect, test } from "bun:test";
import { childPath, dpPath, renderableNodes } from "../src/lib/dpPath.js";

const paths = (payload: unknown) => renderableNodes(payload).map((n) => n.path);

describe("data-dp-path contract", () => {
	test("builds paths the way validate reports them", () => {
		expect(childPath("$", "components", 0)).toBe("$.components[0]");
		expect(childPath("$.components[0]", "accessory")).toBe("$.components[0].accessory");
		expect(childPath("$.embeds[1]", "fields", 2)).toBe("$.embeds[1].fields[2]");
		expect(childPath(undefined, "fields", 2)).toBeUndefined();
		expect(dpPath("$.embeds[0]")).toEqual({ "data-dp-path": "$.embeds[0]" });
		expect(dpPath(undefined)).toEqual({});
	});

	test("walks sections, galleries and rows inside a container", () => {
		const nodes = renderableNodes({
			flags: 32768,
			components: [
				{
					type: 17,
					components: [
						{
							type: 9,
							components: [{ type: 10, content: "hi" }],
							accessory: { type: 11, media: { url: "attachment://a.png" } },
						},
						{ type: 12, items: [{ media: { url: "attachment://b.png" } }] },
						{ type: 1, components: [{ type: 2, label: "Go", emoji: { id: "1", name: "x" } }] },
					],
				},
			],
		});
		expect(nodes.map((n) => n.path)).toEqual([
			"$.components[0]",
			"$.components[0].components[0]",
			"$.components[0].components[0].components[0]",
			"$.components[0].components[0].accessory",
			"$.components[0].components[1]",
			"$.components[0].components[1].items[0]",
			"$.components[0].components[2]",
			"$.components[0].components[2].components[0]",
		]);
		expect(nodes.at(-1)).toMatchObject({ text: "Go", emoji: { id: "1", name: "x" } });
		expect(nodes[3]).toMatchObject({ media: true });
	});

	test("embeds sharing a url keep only the image of the later ones", () => {
		const image = { url: "attachment://a.png" };
		expect(
			paths({
				embeds: [
					{ url: "https://x.test", title: "T", image },
					{ url: "https://x.test", image },
				],
			}),
		).toEqual(["$.embeds[0]", "$.embeds[0].title", "$.embeds[0].image", "$.embeds[1].image"]);
	});

	test("expects unfurled media links the way Discord draws them", () => {
		const url = "https://x.test/a";
		const thumbnail = { url: "https://x.test/a.png" };
		const video = { url: "https://x.test/a.mp4" };
		for (const type of ["image", "gifv"]) {
			const embeds = [{ type, url, thumbnail, video, provider: { name: "P" } }];
			const bare = [{ path: "$.embeds[0]", kind: "embed", media: true as const }];
			expect(renderableNodes({ content: url, embeds })).toEqual(bare);
			expect(paths({ content: `look ${url}`, embeds })).toEqual(["$.content", "$.embeds[0]"]);
		}
		expect(
			paths({ content: url, embeds: [{ type: "video", url, title: "T", thumbnail, video }] }),
		).toEqual(["$.content", "$.embeds[0]", "$.embeds[0].title", "$.embeds[0].video"]);
		expect(paths({ content: url, embeds: [{ type: "article", url, thumbnail }] })).toEqual([
			"$.content",
			"$.embeds[0]",
			"$.embeds[0].thumbnail",
		]);
	});

	test("keeps payload indexes when an entry is malformed", () => {
		expect(
			paths({
				embeds: ["oops", { title: "T", fields: [null, { name: "n", value: "v" }] }],
				components: [null, { type: 1, components: [7, { type: 2, label: "Go" }] }],
			}),
		).toEqual([
			"$.embeds[1]",
			"$.embeds[1].title",
			"$.embeds[1].fields[1]",
			"$.components[1]",
			"$.components[1].components[1]",
		]);
	});

	test("lists an uploaded file only when nothing else shows it", () => {
		const attachments = [{ filename: "a.png" }, { filename: "b.png" }];
		const embeds = [{ image: { url: "attachment://a.png" } }];
		expect(paths({ attachments, embeds })).toEqual([
			"$.embeds[0]",
			"$.embeds[0].image",
			"$.attachments[1]",
		]);
		expect(paths({ attachments, flags: 32768 })).toEqual([]);
	});

	test("leaves out nodes hidden until a click", () => {
		expect(
			paths({
				components: [
					{ type: 1, components: [{ type: 3, options: [{ label: "A" }] }] },
					{
						type: 24,
						items: [
							{ label: "Open", expanded: true, components: [{ type: 10, content: "x" }] },
							{ label: "Shut", components: [{ type: 10, content: "y" }] },
						],
					},
				],
			}),
		).toEqual([
			"$.components[0]",
			"$.components[0].components[0]",
			"$.components[1]",
			"$.components[1].items[0]",
			"$.components[1].items[0].components[0]",
			"$.components[1].items[1]",
		]);
	});

	test("covers modals and polls", () => {
		expect(
			paths({
				title: "Report",
				custom_id: "m",
				components: [
					{ type: 18, label: "Kind", component: { type: 21, options: [{ label: "Bug" }] } },
				],
			}),
		).toEqual([
			"$.title",
			"$.components[0]",
			"$.components[0].component",
			"$.components[0].component.options[0]",
		]);
		expect(
			paths({ poll: { question: { text: "Q" }, answers: [{ poll_media: { text: "Yes" } }] } }),
		).toEqual(["$.poll", "$.poll.answers[0]"]);
	});
});
