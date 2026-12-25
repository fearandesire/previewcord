/* eslint-disable no-console -- experiment output is printed on purpose */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { chromium } from "playwright-core";
import { closeBrowser, screenshotHtml } from "../../packages/png/src/index.ts";
import { diffPngs } from "../../packages/fidelity/src/diff.ts";
import { payloadToHtml } from "./html.ts";

/** Draws every message fixture with both engines. Usage: bun sweep.ts OUT_DIR [folder ...] */
const [out = "dist/sweep", ...only] = process.argv.slice(2);
/** Playwright names only the full browser's path, but runs the headless shell beside it on Linux. */
function headlessShell(): string {
	const shell = chromium
		.executablePath()
		.replace(
			/chromium-(\d+).*$/,
			"chromium_headless_shell-$1/chrome-headless-shell-linux64/chrome-headless-shell",
		);
	if (!existsSync(shell))
		throw new Error("no headless shell: npx playwright-core install --only-shell chromium");
	return shell;
}

// The reference must not depend on this machine's text settings. HOST_TEXT=1 keeps them.
if (process.env.HOST_TEXT !== "1") {
	process.env.REAL_CHROME = process.env.PREVIEWCORD_CHROME ?? headlessShell();
	process.env.PREVIEWCORD_CHROME = join(import.meta.dirname, "neutral-chrome.sh");
}

const FIXTURES = join(import.meta.dirname, "../../fixtures");
const folders = only.length ? only : ["smoke", "classic", "components-v2", "corpus", "coverage"];

const files = folders.flatMap((folder) =>
	readdirSync(join(FIXTURES, folder), { recursive: true, encoding: "utf8" })
		.filter((file) => file.endsWith(".json") && !/modal/.test(file))
		.map((file) => join(folder, file)),
);

for (const file of files.sort()) {
	const name = file.replace(/\.json$/, "").replaceAll("/", "__");
	const at = join(out, name);
	mkdirSync(dirname(at), { recursive: true });
	let line: Record<string, unknown> = { file: join(dirname(file), basename(file, ".json")) };
	try {
		const html = await payloadToHtml(join(FIXTURES, file), "noto");
		writeFileSync(`${at}.html`, html);
		const reference = await screenshotHtml(html);
		writeFileSync(`${at}.chromium.png`, reference);
		const started = performance.now();
		execFileSync(
			join(import.meta.dirname, "dist/embed-render"),
			[`${at}.html`, `${at}.blood.png`],
			{
				timeout: 20_000,
				stdio: ["ignore", "pipe", "pipe"],
			},
		);
		line.ms = Math.round(performance.now() - started);
		const drawn = readFileSync(`${at}.blood.png`);
		const { mismatch, width, height, sizeDelta } = diffPngs(drawn, reference);
		line = {
			...line,
			size: `${width}x${height}`,
			off: `${sizeDelta.width},${sizeDelta.height}`,
			percent: Number((mismatch * 100).toFixed(3)),
		};
	} catch (error) {
		const { stderr, message } = error as Error & { stderr?: Buffer };
		line.error = (stderr?.toString().trim() || message).split("\n")[0];
	}
	console.log(JSON.stringify(line));
}
await closeBrowser();
