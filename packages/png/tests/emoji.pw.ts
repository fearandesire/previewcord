import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test, expect } from "@playwright/test";
import { TWEMOJI_BASE } from "@previewcord/core";
import { closeBrowser, getBrowser } from "../src/browser.js";
import { inlineEmoji, stillEmoji } from "../src/emoji.js";
import { renderMessageToHtml, renderMessageToPng, renderModalToHtml } from "../src/index.js";

const requests: string[] = [];
let server: Server;
let cdnBase: string;

test.beforeAll(async () => {
	server = createServer((req, res) => {
		requests.push(req.url ?? "");
		res.writeHead(404).end();
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	cdnBase = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.beforeEach(() => {
	requests.length = 0;
});

test.afterAll(async () => {
	await closeBrowser();
	server.close();
});

/** Distinct colors in a render, to tell artwork from an empty box. */
async function colors(png: Buffer): Promise<Set<string>> {
	const page = await (await getBrowser()).newPage();
	try {
		const pixels = await page.evaluate(
			async (src) => {
				const image = new Image();
				image.src = src;
				await image.decode();
				const canvas = document.createElement("canvas");
				canvas.width = image.width;
				canvas.height = image.height;
				const context = canvas.getContext("2d")!;
				context.drawImage(image, 0, 0);
				const { data } = context.getImageData(0, 0, image.width, image.height);
				const seen = new Set<string>();
				for (let i = 0; i < data.length; i += 4)
					seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
				return [...seen];
			},
			`data:image/png;base64,${png.toString("base64")}`,
		);
		return new Set(pixels);
	} finally {
		await page.close();
	}
}

test("draws unicode emoji without any network request", async () => {
	const png = await renderMessageToPng({ content: "🎉", cdnBase }, { allowAllRemote: true });
	expect(requests).toEqual([]);
	// The party popper's red, straight from the bundled Twemoji file.
	expect(await colors(png)).toContain("221,46,68");
});

test("inlines every unicode emoji and leaves nothing pointing at the Twemoji CDN", async () => {
	const src = (name: string) => `<img src="${TWEMOJI_BASE}/${name}.svg" alt="x">`;
	const html = await inlineEmoji(`<p>${src("1f389")}${src("2764")}${src("1f389")}</p>`);
	expect(html).not.toContain(TWEMOJI_BASE);
	expect(html.match(/src="data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+" alt="x"/g)).toHaveLength(3);
});

test("asks for the static frame of an animated custom emoji", async () => {
	await renderMessageToPng({ content: "hi <a:wave:123>", cdnBase }, { allowAllRemote: true });
	expect(requests).toEqual(["/emojis/123.webp?size=96"]);
});

test("only image sources lose the animated flag, never message text", async () => {
	const url = "https://cdn.discordapp.com/emojis/123.webp?size=96&animated=true";
	const html = await renderMessageToHtml({ content: `<a:wave:123> \`${url}\`` });
	expect(html).toContain('/emojis/123.webp?size=96&amp;animated=true"');
	const still = stillEmoji(html);
	expect(still).toContain('/emojis/123.webp?size=96"');
	expect(still).toContain("/emojis/123.webp?size=96&amp;animated=true</code>");
});

test("standalone message and modal HTML carry their unicode emoji inline", async () => {
	const option = { label: "Party", value: "p", emoji: { name: "🎉" }, default: true };
	const modal = {
		custom_id: "m",
		title: "Pick",
		components: [
			{ type: 18, label: "Mood", component: { type: 3, custom_id: "s", options: [option] } },
		],
	} as unknown as Parameters<typeof renderModalToHtml>[0]["modal"];
	for (const html of [
		await renderMessageToHtml({ content: "🎉" }),
		await renderModalToHtml({ modal }),
	]) {
		expect(html).not.toContain(TWEMOJI_BASE);
		expect(html).toContain('src="data:image/svg+xml;base64,');
	}
});

test("a blocked custom emoji becomes a placeholder of the same size", async () => {
	const options = { deviceScaleFactor: 1 };
	const blocked = await renderMessageToPng({ content: "a <:wave:123> b", cdnBase }, options);
	const drawn = await renderMessageToPng({ content: "a 🎉 b", cdnBase }, options);
	expect(requests).toEqual([]);
	const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];
	expect(size(blocked)).toEqual(size(drawn));
	// #80848e at 40% over the #1a1a1e message background.
	expect(await colors(blocked)).toContain("66,68,75");
});
