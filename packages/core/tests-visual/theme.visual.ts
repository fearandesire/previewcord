import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { setVisualContent } from "./support.js";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, type RenderMessage } from "../dist/index.js";

const fixtures = [
	"classic-embed",
	"embed-field-markdown",
	"v2-container",
	"v2-section-accessory",
	"v2-subtext",
] as const;

for (const name of fixtures) {
	for (const theme of ["dark", "light"] as const) {
		test(`${name} ${theme} theme`, async ({ page }) => {
			const url = new URL(`../../../fixtures/smoke/${name}.json`, import.meta.url);
			const fixture = JSON.parse(await readFile(url, "utf8")) as RenderMessage;
			const markup = renderToStaticMarkup(
				React.createElement(Message, { data: { ...fixture, theme } }),
			);

			await setVisualContent(
				page,
				`<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{display:inline-block}</style></head><body><div id="root">${markup}</div></body></html>`,
				{ waitUntil: "domcontentloaded" },
			);
			await expect(page.locator("#root")).toHaveScreenshot(`${name}-${theme}.png`);
		});
	}
}
