/* eslint-disable no-console -- experiment output is printed on purpose */
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { markup, t0 } from "./common.tsx";
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const page = await browser.newPage({ deviceScaleFactor: 2 });
await page.setContent(
	`<!DOCTYPE html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{display:inline-block}</style><div id="root">${markup}</div>`,
);
const png = await page.locator("#root").screenshot();
writeFileSync("out.png", png);
await browser.close();
console.log(
	JSON.stringify({
		backend: "chromium",
		renderMs: Math.round(performance.now() - t0),
		bytes: png.length,
	}),
);
