import { readdir, readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageList, type RenderMessage } from "../dist/index.js";
import { setVisualContent } from "./support.js";

const dir = new URL("../../../fixtures/classic/", import.meta.url);
const names = (await readdir(dir)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));

// Light theme repeats each dark layout with different colors. One light snapshot per component
// family proves the palette; the rest of the light snapshots added nothing over dark.
const LIGHT = new Set([
	"chrome-basic",
	"embed-full",
	"embed-fields-inline",
	"markdown-text",
	"poll",
	"reactions",
	"select-open",
	"attachments",
	"emoji-surfaces",
	"buttons-styles",
]);

// One snapshot per extra base theme, on a message that shows the message and embed surfaces.
const EXTRA_THEMES: Record<string, readonly ("ash" | "onyx")[]> = {
	"embed-full": ["ash", "onyx"],
};

for (const name of names) {
	const themes = [
		...(LIGHT.has(name) ? (["dark", "light"] as const) : (["dark"] as const)),
		...(EXTRA_THEMES[name] ?? []),
	];
	for (const theme of themes) {
		test(`classic ${name} ${theme}`, async ({ page }) => {
			const raw = JSON.parse(await readFile(new URL(`${name}.json`, dir), "utf8")) as
				| RenderMessage
				| RenderMessage[];
			const messages = (Array.isArray(raw) ? raw : [raw]).map((m) => ({
				...m,
				theme,
				width: 800,
				timeZone: "UTC",
				now: "2026-12-21T21:00:00.000Z",
			}));
			const markup = renderToStaticMarkup(React.createElement(MessageList, { messages }));
			await setVisualContent(
				page,
				`<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{display:inline-block}</style></head><body><div id="root" style="width:800px">${markup}</div></body></html>`,
				{ waitUntil: "load" },
			);
			await page.evaluate(() =>
				Promise.all(Array.from(document.images, (image) => image.decode().catch(() => undefined))),
			);
			await expect(page.locator("#root")).toHaveScreenshot(`${name}-${theme}.png`);
		});
	}
}
