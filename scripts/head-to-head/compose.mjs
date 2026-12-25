/**
 * One side-by-side image per fixture (both at full size) and one contact sheet.
 *
 *   node compose.mjs <out> <chrome> <theirs label> <ours label> <fixture...>
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const { chromium } = createRequire(new URL("../../packages/png/package.json", import.meta.url))(
	"playwright-core",
);
const [out, executablePath, theirsLabel, oursLabel, ...names] = process.argv.slice(2);

const source = async (path) => `data:image/png;base64,${(await readFile(path)).toString("base64")}`;
const style = `<style>
body{margin:0;background:#000;color:#fff;font:14px sans-serif;display:inline-block}
.pair{display:flex;gap:8px;align-items:flex-start}
h2{font-size:16px;margin:0;padding:8px}
p{margin:0;padding:4px 8px;color:#949ba4;font-size:12px}
img{display:block}
.sheet{display:grid;grid-template-columns:repeat(3,808px);gap:16px;padding:8px}
.sheet img{width:400px;max-height:700px;object-fit:contain;object-position:top left}
</style>`;

const browser = await chromium.launch({ executablePath });
try {
	const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
	const shoot = async (body, path) => {
		await page.setContent(`<!DOCTYPE html>${style}<body>${body}</body>`);
		await writeFile(path, await page.locator("body").screenshot());
	};
	await mkdir(join(out, "pairs"), { recursive: true });
	const cells = [];
	for (const name of names) {
		const sides = await Promise.all(
			[
				["theirs", theirsLabel],
				["ours", oursLabel],
			].map(async ([side, label]) => ({
				label,
				src: await source(join(out, side, `${name}.png`)),
			})),
		);
		const columns = sides
			.map(({ label, src }) => `<div><p>${label}</p><img src="${src}"></div>`)
			.join("");
		await shoot(
			`<h2>${name}</h2><div class="pair">${columns}</div>`,
			join(out, "pairs", `${name}.png`),
		);
		cells.push(`<div><h2>${name}</h2><div class="pair">${columns}</div></div>`);
	}
	await shoot(`<div class="sheet">${cells.join("")}</div>`, join(out, "contact-sheet.png"));
} finally {
	await browser.close();
}
