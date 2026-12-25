import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { thumbnailPixels } from "../src/components/v2/Thumbnail.js";
import { Message, type RenderMessage } from "../src/index.js";
import { rgbToHsv } from "../src/lib/hsv.js";
import { isWideLayout, maxRowWidth } from "../src/lib/layoutWidth.js";
import { mediaSource } from "../src/lib/mediaSource.js";

test("thumbnail sizes follow the client's table", () => {
	const sizes = [undefined, 0, 1, 2, 3, 4];
	expect(sizes.map((s) => thumbnailPixels(s, true))).toEqual([85, 85, 85, 60, 60, 40]);
	expect(sizes.map((s) => thumbnailPixels(s, false))).toEqual([60, 60, 85, 40, 60, 40]);
});

test("a layout is wide above 480px with 440px left inside the container", () => {
	expect(isWideLayout(undefined, true)).toBe(true);
	expect(isWideLayout(480, false)).toBe(false);
	expect(isWideLayout(481, false)).toBe(true);
	expect(isWideLayout(481, true)).toBe(true);
	expect(isWideLayout(400, true)).toBe(false);
});

test("a row takes at most 600px, less the container's padding and border", () => {
	expect(maxRowWidth(undefined, false)).toBe(600);
	expect(maxRowWidth(undefined, true)).toBe(566);
	expect(maxRowWidth(400, true)).toBe(366);
});

test("rgbToHsv", () => {
	expect(rgbToHsv(0x000000)).toEqual({ h: 0, s: 0, v: 0 });
	expect(rgbToHsv(0xff0000)).toEqual({ h: 0, s: 1, v: 1 });
	expect(Math.round(rgbToHsv(0xd19245).h)).toBe(33);
	expect(rgbToHsv(0x0000ff).h).toBe(240);
});

describe("mediaSource", () => {
	const files = [
		{ name: "a.png", url: "data:image/png;base64,AA==" },
		{ name: "clip.mp4", url: "data:video/mp4;base64,AA==" },
	];
	test("resolves attachments, remote media and unsafe urls", () => {
		const cases: Array<[string, unknown]> = [
			["attachment://a.png", { kind: "image", src: files[0]!.url }],
			["attachment://clip.mp4", { kind: "video", src: files[1]!.url }],
			[
				"https://example.com/clip.webm?x=1",
				{ kind: "video", src: "https://example.com/clip.webm?x=1" },
			],
			["attachment://gone.png", { kind: "missing" }],
			["javascript:alert(1)", { kind: "missing" }],
			["javascript:alert(1)//.mp4", { kind: "video" }],
		];
		for (const [url, expected] of cases)
			expect(mediaSource({ url }, files), url).toEqual(expected as never);
	});
});

test("collapsed items leave their content out and expanded items show it", () => {
	const item = (label: string, expanded: boolean) => ({
		label,
		expanded,
		components: [{ type: 10, content: `${label} body` }],
	});
	const data = {
		flags: 1 << 15,
		components: [{ type: 24, items: [item("Open", true), item("Shut", false)] }],
	} as unknown as RenderMessage;
	const html = renderToStaticMarkup(<Message data={data} />);
	expect(html).toContain("Open body");
	expect(html).toContain("Shut");
	expect(html).not.toContain("Shut body");
});

test("a text display has no space above a leading heading or below a trailing one", () => {
	const margins = (content: string) => {
		const data = {
			flags: 1 << 15,
			components: [{ type: 10, content }],
		} as unknown as RenderMessage;
		const html = renderToStaticMarkup(<Message data={data} />);
		return [...html.matchAll(/<h\d style="[^"]*?margin:([^;]*);/g)].map((m) => m[1]);
	};
	expect(margins("# Title")).toEqual(["0px 0 0px"]);
	expect(margins("# Title\nBody")).toEqual(["0px 0 8px"]);
	expect(margins("Body\n# Title")).toEqual(["16px 0 0px"]);
	expect(margins("\n# Title\n")).toEqual(["0px 0 0px"]);
	expect(margins("Intro\n> # Quoted\nMore")).toEqual(["8px 0 8px"]);
});

test("the timestamp sits further from an app tag than from a plain name", () => {
	const time = (bot: boolean) =>
		renderToStaticMarkup(
			<Message
				data={{
					author: { name: "Ticket Bot", bot },
					content: "Hi",
					timestamp: "2026-12-20T17:49:00Z",
				}}
			/>,
		).match(/<time[^>]*margin-left:([^;]*);/)?.[1];
	expect(time(true)).toBe("0.5rem");
	expect(time(false)).toBe("0.25rem");
});

test("text that is not a string draws nothing instead of failing", () => {
	for (const content of [{}, { toString: null }, 5, null, undefined]) {
		const text = { type: 10, content };
		const button = { type: 2, style: 2, label: "Go", custom_id: "go" };
		const thumbnail = { type: 11, media: { url: "https://example.com/a.png" } };
		const data = {
			flags: 32768,
			components: [
				text,
				{ type: 9, components: [text], accessory: button },
				{ type: 9, components: [text], accessory: thumbnail },
			],
		} as unknown as RenderMessage;
		expect(renderToStaticMarkup(<Message data={data} />)).toContain("Go");
	}
});
