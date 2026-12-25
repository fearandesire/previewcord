import { readdirSync, readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, Modal } from "../dist/index.js";
import { setVisualContent } from "./support.js";

const root = new URL("../../../fixtures/", import.meta.url);

for (const dir of ["components-v2", "modals"] as const) {
	const files = readdirSync(new URL(`${dir}/`, root)).filter((f) => f.endsWith(".json"));
	for (const file of files.sort()) {
		const name = file.replace(/\.json$/, "");
		test(`${dir}/${name}`, async ({ page }) => {
			const data = JSON.parse(readFileSync(new URL(`${dir}/${file}`, root), "utf8"));
			const theme = data.theme ?? "dark";
			const element = data.modal
				? React.createElement(Modal, {
						modal: data.modal,
						theme,
						application: data.application,
						state: data.state,
					})
				: React.createElement(Message, { data });
			await page.setViewportSize({ width: data.width ? data.width + 40 : 900, height: 900 });
			await setVisualContent(
				page,
				`<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{display:inline-block}</style></head><body><div id="root" style="display:inline-block">${renderToStaticMarkup(element)}</div></body></html>`,
				{ waitUntil: "load" },
			);
			await expect(page.locator("#root")).toHaveScreenshot(`${dir}-${name}.png`);
		});
	}
}
