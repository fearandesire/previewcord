/* eslint-disable no-console -- experiment output is printed on purpose */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { chromium } from "playwright-core";
import { closeBrowser, screenshotHtml } from "../../packages/png/src/index.ts";
import { diffPngs } from "../../packages/fidelity/src/diff.ts";
import { payloadToHtml } from "./html.ts";

/**
 * Fails on errors, empty renders, neutral mismatches or a lost passing.json entry. Usage: bun sweep.ts [--update] [OUT_DIR] [folder ...]
 *
 * A fixture passes when both pictures have content, are the same size, and differ in under 1% of pixels.
 */
const args = process.argv.slice(2);
const update = args[0] === "--update";
const [dir = join(import.meta.dirname, "dist/sweep"), ...only] = update ? args.slice(1) : args;
const host = process.env.HOST_TEXT === "1";
const out = host ? join(dir, "host-default") : dir;
if (update && (host || only.length)) throw new Error("--update needs the full neutral sweep");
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
if (host) {
	process.env.REAL_CHROME = process.env.PREVIEWCORD_CHROME ?? headlessShell();
	process.env.PREVIEWCORD_CHROME = join(import.meta.dirname, "host-chrome.sh");
}

const FIXTURES = join(import.meta.dirname, "../../fixtures");
const PASSING = join(import.meta.dirname, "passing.json");
const LIMIT = 0.01;

type Result = { file: string } & (
	| { status: "pass" | "differs"; size: string; off: string; percent: number }
	| { status: "refused" | "empty" | "error"; why: string }
);

/** Width and height from a PNG header. */
const sizeOf = (png: Buffer) => `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;

const draw = (html: string, png: string) =>
	execFileSync(join(import.meta.dirname, "dist/embed-render"), [html, png], {
		timeout: 20_000,
		stdio: ["ignore", "pipe", "pipe"],
	});

/** Chromium's picture, kept while the HTML stays the same. */
async function reference(at: string, html: string): Promise<Buffer> {
	const [page, png] = [`${at}.html`, `${at}.chromium.png`];
	if (existsSync(png) && existsSync(page) && readFileSync(page, "utf8") === html)
		return readFileSync(png);
	const shot = await screenshotHtml(html);
	writeFileSync(png, shot);
	writeFileSync(page, html);
	return shot;
}

async function compare(file: string, emptySize: string): Promise<Result> {
	const at = join(out, file.replaceAll("/", "__"));
	try {
		const wanted = await reference(at, await payloadToHtml(join(FIXTURES, `${file}.json`), "noto"));
		if (sizeOf(wanted) === emptySize)
			return { file, status: "empty", why: "Chromium drew an empty message" };
		draw(`${at}.html`, `${at}.blood.png`);
		const { mismatch, width, height, sizeDelta } = diffPngs(
			readFileSync(`${at}.blood.png`),
			wanted,
		);
		const same = sizeDelta.width === 0 && sizeDelta.height === 0;
		return {
			file,
			status: same && mismatch < LIMIT ? "pass" : "differs",
			size: `${width}x${height}`,
			off: `${sizeDelta.width},${sizeDelta.height}`,
			percent: Number((mismatch * 100).toFixed(3)),
		};
	} catch (error) {
		const { stderr, message } = error as Error & { stderr?: Buffer };
		const why = (stderr?.toString().trim() || message).split("\n")[0]!;
		return { file, status: why.startsWith("unsupported: ") ? "refused" : "error", why };
	}
}

mkdirSync(out, { recursive: true });
const folders = only.length ? only : ["smoke", "classic", "components-v2", "corpus", "coverage"];
const files = folders
	.flatMap((folder) =>
		readdirSync(join(FIXTURES, folder), { recursive: true, encoding: "utf8" })
			.filter((file) => file.endsWith(".json") && !/modal/.test(file))
			.map((file) =>
				join(folder, file.replace(/\.json$/, ""))
					.split(sep)
					.join("/"),
			),
	)
	.sort();

writeFileSync(join(out, "empty.json"), JSON.stringify({ author: { name: "" } }));
const emptySize = sizeOf(
	await reference(join(out, "empty"), await payloadToHtml(join(out, "empty.json"), "noto")),
);

const results: Result[] = [];
for (const file of files) {
	const result = await compare(file, emptySize);
	results.push(result);
	console.log(JSON.stringify(result));
}
await closeBrowser();

const passing = results.filter(({ status }) => status === "pass").map(({ file }) => file);
console.error(`${passing.length} of ${results.length} pass`);
const expected: string[] = existsSync(PASSING) ? JSON.parse(readFileSync(PASSING, "utf8")) : [];
const lost = expected.filter(
	(file) => (!only.length || files.includes(file)) && !passing.includes(file),
);
if (
	results.some(
		({ status }) => status === "error" || status === "empty" || (!host && status === "differs"),
	)
)
	process.exitCode = 1;
if (!host && lost.length) {
	console.error(`no longer passing:\n${lost.join("\n")}`);
	process.exitCode = 1;
}
if (update && !process.exitCode) writeFileSync(PASSING, `${JSON.stringify(passing, null, "\t")}\n`);
