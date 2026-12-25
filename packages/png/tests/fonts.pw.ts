import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import { closeBrowser, renderMessageToHtml, renderMessageToPng } from "../src/index.js";

const require = createRequire(import.meta.url);
const TEST_FONT =
	require.resolve("@fontsource/noto-sans-mono/files/noto-sans-mono-latin-400-normal.woff2");

test("renders with the cached gg sans face when present", async () => {
	const bytes = await readFile(TEST_FONT);
	const cache = await mkdtemp(join(tmpdir(), "previewcord-font-cache-"));
	const empty = await mkdtemp(join(tmpdir(), "previewcord-font-empty-"));
	const previous = process.env.PREVIEWCORD_FONT_DIR;
	try {
		await writeFile(join(cache, "gg-sans-400-normal.woff2"), bytes);
		await writeFile(
			join(cache, "manifest.json"),
			JSON.stringify({
				source: "https://discord.com/app",
				fetchedAt: new Date().toISOString(),
				faces: [
					{
						family: "gg sans",
						weight: 400,
						style: "normal",
						file: "gg-sans-400-normal.woff2",
						url: "https://discord.com/assets/test.woff2",
						bytes: bytes.length,
					},
				],
			}),
		);
		const message = {
			content: "The quick brown fox jumps over the lazy dog. ".repeat(8),
			width: 420,
		};

		process.env.PREVIEWCORD_FONT_DIR = cache;
		const cachedHtml = await renderMessageToHtml(message);
		expect(cachedHtml).toContain('font-family:"gg sans"');
		expect(cachedHtml).toContain("data:font/woff2;base64,");
		const cachedPng = await renderMessageToPng(message, { deviceScaleFactor: 1 });

		process.env.PREVIEWCORD_FONT_DIR = empty;
		const plainHtml = await renderMessageToHtml(message);
		expect(plainHtml).not.toContain("data:font/woff2;base64,");
		const plainPng = await renderMessageToPng(message, { deviceScaleFactor: 1 });

		expect(cachedPng.readUInt32BE(20)).not.toBe(plainPng.readUInt32BE(20));

		process.env.PREVIEWCORD_FONT_DIR = cache;
		const explicit = await renderMessageToHtml(message, { fontCss: "" });
		expect(explicit).not.toContain("data:font/woff2;base64,");
	} finally {
		if (previous === undefined) delete process.env.PREVIEWCORD_FONT_DIR;
		else process.env.PREVIEWCORD_FONT_DIR = previous;
		await rm(cache, { recursive: true, force: true });
		await rm(empty, { recursive: true, force: true });
		await closeBrowser();
	}
});
