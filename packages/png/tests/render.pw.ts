import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test, expect } from "@playwright/test";
import { closeBrowser, renderMessageToPng, type RenderWarning } from "../src/index.js";

const hits: string[] = [];
let server: Server;
let origin: string;

test.beforeAll(async () => {
	server = createServer((req, res) => {
		hits.push(req.url ?? "");
		if (req.url === "/drip.png") {
			res.writeHead(200, { "Content-Type": "image/png", "Content-Length": "100000" });
			res.write(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
			return;
		}
		res.writeHead(404).end();
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.beforeEach(() => {
	hits.length = 0;
});

test.afterAll(async () => {
	await closeBrowser();
	server.closeAllConnections();
	server.close();
});

test("blocks remote fetches from message JSON unless the caller opts in", async () => {
	const message = { author: { name: "a", avatar: `${origin}/avatar.png` }, content: "hi" };

	await renderMessageToPng(message, { allowRemoteHosts: ["127.0.0.1"] });
	expect(hits).toEqual([]);

	await renderMessageToPng(message, { allowAllRemote: true });
	expect(hits).toEqual(["/avatar.png"]);
});

test("a never-finishing image does not hang the render and reports ASSET_TIMEOUT", async () => {
	const warnings: RenderWarning[] = [];
	const buf = await renderMessageToPng(
		{ author: { name: "a", avatar: `${origin}/drip.png` }, content: "hi" },
		{ allowAllRemote: true, assetTimeoutMs: 300, onWarning: (warning) => warnings.push(warning) },
	);
	expect(hits).toEqual(["/drip.png"]);
	expect(buf.subarray(1, 4).toString()).toBe("PNG");
	expect(warnings.map((warning) => warning.code)).toEqual(["ASSET_TIMEOUT"]);
	expect(warnings[0]!.message).toContain("300 ms");
});

test("reports no warning when assets settle in time", async () => {
	const warnings: RenderWarning[] = [];
	await renderMessageToPng({ content: "hi" }, { onWarning: (warning) => warnings.push(warning) });
	expect(warnings).toEqual([]);
});

test("fontCss cannot close the style element in any letter case", async () => {
	await renderMessageToPng(
		{ content: "hi" },
		{ allowAllRemote: true, fontCss: `</STYLE><img src="${origin}/escaped.png">` },
	);
	expect(hits).toEqual([]);
});

test("returns a PNG buffer (magic bytes 89 50 4E 47)", async () => {
	const buf = await renderMessageToPng({
		content: "Hello, Discord!",
		theme: "dark",
	});

	expect(buf[0]).toBe(0x89);
	expect(buf[1]).toBe(0x50); // P
	expect(buf[2]).toBe(0x4e); // N
	expect(buf[3]).toBe(0x47); // G
});

test("renders dark theme without throwing", async () => {
	const buf = await renderMessageToPng({
		author: { name: "TestBot", bot: true },
		content: "Test message",
		embeds: [
			{
				title: "Embed Title",
				description: "Embed body",
				color: 0x5865f2,
			},
		],
		theme: "dark",
	});

	expect(buf.length).toBeGreaterThan(0);
});

test("respects the requested mobile viewport without clipping the message", async () => {
	const buf = await renderMessageToPng(
		{ appearance: "refresh", width: 780, content: "Export loaded" },
		{ viewportWidth: 390, deviceScaleFactor: 1 },
	);
	expect(buf.readUInt32BE(16)).toBeLessThanOrEqual(390);
});

async function bottomLeftPixel(buf: Buffer): Promise<number[]> {
	const { getBrowser } = await import("../src/browser.js");
	const page = await (await getBrowser()).newPage();
	try {
		return await page.evaluate(
			async (data) => {
				const image = new Image();
				image.src = data;
				await image.decode();
				const canvas = document.createElement("canvas");
				canvas.width = image.width;
				canvas.height = image.height;
				const context = canvas.getContext("2d")!;
				context.drawImage(image, 0, 0);
				return Array.from(context.getImageData(0, image.height - 1, 1, 1).data);
			},
			`data:image/png;base64,${buf.toString("base64")}`,
		);
	} finally {
		await page.close();
	}
}

test("fractional message height does not leave a white bottom strip", async () => {
	const buf = await renderMessageToPng(
		{
			appearance: "refresh",
			width: 780,
			flags: 32768,
			components: [
				{
					type: 17,
					components: [
						{ type: 10, content: "### Sim Highlights\nPreview\n-# Season 10 | Free Agency" },
					],
				},
			],
		},
		{ deviceScaleFactor: 1 },
	);
	expect(await bottomLeftPixel(buf)).toEqual([26, 26, 30, 255]);
});

test("an https image, which React preloads, does not bring the white strip back", async () => {
	const buf = await renderMessageToPng({
		author: { name: "Ticket Bot", bot: true },
		content: "🎉 party\n-# sub",
	});
	expect(await bottomLeftPixel(buf)).toEqual([26, 26, 30, 255]);
});
