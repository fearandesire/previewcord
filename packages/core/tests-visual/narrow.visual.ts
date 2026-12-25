import { test, expect } from "@playwright/test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, type RenderMessage } from "../dist/index.js";
import { setVisualContent } from "./support.js";

const url = "https://cdn.test/image.png";
const author = { username: "Preview Bot", bot: true };

const show = (page: Parameters<typeof setVisualContent>[0], data: RenderMessage) =>
	setVisualContent(
		page,
		`<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}</style></head><body>${renderToStaticMarkup(React.createElement(Message, { data }))}</body></html>`,
		{ waitUntil: "load" },
	);

for (const width of [390, 600]) {
	test(`single attachments keep their shape at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		await show(page, {
			author,
			width,
			attachments: [
				{ id: "0", filename: "wide.png", url, width: 1100, height: 500 },
				{ id: "1", filename: "notes.txt", url },
			],
		});
		const image = page.locator(`img[src="${url}"]`);
		const box = (await image.boundingBox())!;
		const clip = (await image.locator("..").boundingBox())!;
		expect(box.x + box.width).toBeLessThanOrEqual(width);
		expect(box.width).toBeCloseTo(clip.width, 0);
		expect(box.width / box.height).toBeCloseTo(2.2, 1);
		if (width === 600) expect(box.width).toBeGreaterThan(450);
	});

	test(`the spoiler pill is the client's size on every thumbnail at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await show(page, {
			author,
			width,
			flags: 32768,
			components: [1, 3, 4].map((size) => ({
				type: 9,
				components: [{ type: 10, content: "Spoilered thumbnail" }],
				accessory: { type: 11, size, media: { url }, spoiler: true },
			})),
		} as RenderMessage);
		const pills = page.getByText("Spoiler", { exact: true });
		await expect(pills).toHaveCount(3);
		for (const pill of await pills.all()) {
			const inner = (await pill.boundingBox())!;
			const cover = (await pill.locator("..").boundingBox())!;
			expect(inner.height).toBeCloseTo(31, 1);
			expect(inner.width).toBeGreaterThan(cover.width);
			expect(inner.x + inner.width / 2).toBeCloseTo(cover.x + cover.width / 2, 0);
		}
	});
}
