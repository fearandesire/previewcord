/* eslint-disable no-console -- experiment output is printed on purpose */
// Renders each smoke fixture with Chromium (reference), satori+resvg and takumi, then pixel-diffs.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { Renderer } from "@takumi-rs/core";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { Message } from "../../packages/core/src/index.ts";
import { fromBuilders } from "../../packages/builders/src/index.ts";

const FIXTURES = process.env.FIXTURES ?? join(import.meta.dir, "../../fixtures/smoke");
const OUT = process.env.OUT ?? join(import.meta.dir, "out-smoke");
const DPR = 2;
mkdirSync(OUT, { recursive: true });

const fontDir = "/usr/share/fonts/truetype/noto";
const fonts = [
	{ file: "NotoSans-Regular.ttf", weight: 400 as const, style: "normal" as const },
	{ file: "NotoSans-Bold.ttf", weight: 700 as const, style: "normal" as const },
	{ file: "NotoSans-Italic.ttf", weight: 400 as const, style: "italic" as const },
	{ file: "NotoSansMono-Regular.ttf", weight: 400 as const, style: "normal" as const, mono: true },
].map((f) => ({ ...f, data: readFileSync(join(fontDir, f.file)) }));

const fontCss = fonts
	.map(
		(f) =>
			`@font-face{font-family:"${f.mono ? "Noto Sans Mono" : "Noto Sans"}";font-weight:${f.weight};font-style:${f.style};src:url(data:font/ttf;base64,${f.data.toString("base64")})}`,
	)
	.join("");

function decode(buf: Buffer) {
	return PNG.sync.read(buf);
}

function diff(a: Buffer, b: Buffer, name: string) {
	const A = decode(a);
	const B = decode(b);
	const w = Math.max(A.width, B.width);
	const h = Math.max(A.height, B.height);
	const pad = (p: PNG) => {
		const out = new PNG({ width: w, height: h });
		out.data.fill(0);
		PNG.bitblt(p, out, 0, 0, p.width, p.height, 0, 0);
		return out;
	};
	const pa = pad(A);
	const pb = pad(B);
	const d = new PNG({ width: w, height: h });
	const n = pixelmatch(pa.data, pb.data, d.data, w, h, { threshold: 0.1 });
	writeFileSync(join(OUT, `${name}.diff.png`), PNG.sync.write(d));
	return { pct: (100 * n) / (w * h), ref: [A.width, A.height], cand: [B.width, B.height] };
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
const takumi = new Renderer();
for (const f of fonts)
	await takumi.registerFont({
		name: f.mono ? "Noto Sans Mono" : "Noto Sans",
		data: f.data,
		weight: f.weight,
		style: f.style,
		generic: f.mono ? "monospace" : "sans-serif",
	});

const rows: Record<string, unknown>[] = [];
for (const file of readdirSync(FIXTURES).filter((f) => f.endsWith(".json"))) {
	const name = basename(file, ".json");
	const data = fromBuilders(JSON.parse(readFileSync(join(FIXTURES, file), "utf8")));
	const markup = renderToStaticMarkup(React.createElement(Message, { data }));

	// Chromium reference (same HTML shell as packages/png/src/render.ts)
	const page = await browser.newPage({
		deviceScaleFactor: DPR,
		viewport: { width: 1280, height: 900 },
	});
	await page.setContent(
		`<!DOCTYPE html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{display:inline-block;max-width:100%}${fontCss}</style></head><body><div id="root">${markup}</div></body></html>`,
	);
	await page.evaluate(() => document.fonts.ready);
	const box = (await page.locator("#root").boundingBox())!;
	const width = Math.round(box.width);
	const ref = Buffer.from(await page.locator("#root").screenshot({ type: "png" }));
	await page.close();
	writeFileSync(join(OUT, `${name}.chromium.png`), ref);

	const row: Record<string, unknown> = {
		fixture: name,
		size: `${width}x${Math.round(box.height)}`,
	};

	// satori + resvg
	try {
		const t0 = performance.now();
		const svg = await satori(React.createElement(Message, { data }) as never, {
			width,
			fonts: fonts.map((f) => ({
				name: f.mono ? "Noto Sans Mono" : "Noto Sans",
				data: f.data,
				weight: f.weight,
				style: f.style,
			})),
		});
		const png = Buffer.from(
			new Resvg(svg, { fitTo: { mode: "zoom", value: DPR } }).render().asPng(),
		);
		row.satoriMs = Math.round(performance.now() - t0);
		writeFileSync(join(OUT, `${name}.satori.png`), png);
		row.satoriDiff = diff(ref, png, `${name}.satori`);
	} catch (e) {
		row.satoriError = String(e).slice(0, 200);
	}

	// takumi (HTML string input)
	try {
		const t0 = performance.now();
		const png = Buffer.from(
			await takumi.render(`<div style="box-sizing:border-box">${markup}</div>`, {
				width: width * DPR,
				devicePixelRatio: DPR,
				format: "png",
				css: ["*{box-sizing:border-box;margin:0;padding:0}"],
			} as never),
		);
		row.takumiMs = Math.round(performance.now() - t0);
		writeFileSync(join(OUT, `${name}.takumi.png`), png);
		row.takumiDiff = diff(ref, png, `${name}.takumi`);
	} catch (e) {
		row.takumiError = String(e).slice(0, 200);
	}
	rows.push(row);
}
await browser.close();
writeFileSync(join(OUT, "fidelity.json"), JSON.stringify(rows, null, 2));
console.log(JSON.stringify(rows, null, 2));
