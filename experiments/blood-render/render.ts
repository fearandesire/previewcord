/* eslint-disable no-console -- command-line output is printed on purpose */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { payloadToHtml } from "./html.ts";
import { loadRenderer } from "./wasm.mjs";

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: { noto: { type: "boolean" }, hybrid: { type: "boolean" } },
});
const [input, output] = positionals;
if (!input || !output || positionals.length !== 2) {
	console.error("usage: render.ts [--noto] [--hybrid] IN.json OUT.png");
	process.exit(2);
}

async function chromium(html: string, reason: string): Promise<Buffer> {
	console.error(`Chromium fallback: ${reason}`);
	const { closeBrowser, screenshotHtml } = await import("../../packages/png/src/index.ts");
	try {
		return await screenshotHtml(html);
	} finally {
		await closeBrowser();
	}
}

const renderer = loadRenderer();
const html = await payloadToHtml(input, values.noto ? "noto" : "cached");
const png = values.hybrid ? await renderer.renderOr(html, chromium) : renderer.render(html);
writeFileSync(output, png);
