/**
 * Draws every message and modal fixture of jamie5w/discord-ui-mcp with that tool and with
 * previewcord under the same conditions, then times and weighs both. Developer tool only:
 * nothing is posted to Discord and no Discord client is opened.
 *
 *   bun scripts/head-to-head.ts [--work=.head-to-head] [--theme=ash] [--runs=5] [--images-only]
 *
 * discord-ui-mcp is MIT licensed, Copyright (c) 2026 deluxejamie
 * (https://github.com/jamie5w/discord-ui-mcp). It is fetched at a pinned commit into the work
 * folder, never vendored, and its `init` command (which edits AI client settings) is never run.
 *
 * Needs git, npm, bun and Chromium (PREVIEWCORD_CHROME, else Playwright's). Each tool downloads
 * gg sans with its own font command into its own folder under the work folder.
 */
/* eslint-disable no-console -- script output is the interface */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { cpus, totalmem } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { EXPECTED, missingFixtures } from "./head-to-head/expected.ts";

const REPO = "https://github.com/jamie5w/discord-ui-mcp.git";
const COMMIT = "0bb9e808db7652718e45fca2f9dad9884723cc90";
/**
 * The two tools disagree on which client theme each name means. previewcord's names come from the
 * client bundle (Ash is `.theme-dark`); discord-ui-mcp calls `.theme-dark` "dark" and
 * `.theme-dark.theme-darker` "ash" (its scripts/calibration/discord-page-helpers.js). Ask each for
 * the name that means the same client theme.
 */
const THEIR_THEME: Record<string, string> = {
	ash: "dark",
	dark: "ash",
	onyx: "onyx",
	light: "light",
};
const TIMED = ["03-embed-full", "18-ephemeral"];
const WARM_RUNS = 10;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { values } = parseArgs({
	options: {
		work: { type: "string", default: join(root, ".head-to-head") },
		theme: { type: "string", default: "ash" },
		runs: { type: "string", default: "5" },
		"images-only": { type: "boolean", default: false },
	},
});
const work = resolve(values.work);
const out = join(work, "out");
const theirTheme = THEIR_THEME[values.theme];
if (!theirTheme) throw new Error(`--theme must be one of ${Object.keys(THEIR_THEME).join(", ")}.`);
const theirs = join(work, "discord-ui-mcp");
const tsx = join(theirs, "node_modules", ".bin", "tsx");
const helpers = join(root, "scripts", "head-to-head");
const cli = join(root, "packages", "cli");

function chrome(): string {
	const require = createRequire(join(root, "packages", "png", "package.json"));
	const path =
		process.env.PREVIEWCORD_CHROME || require("playwright-core").chromium.executablePath();
	if (!existsSync(path)) throw new Error(`No Chromium at ${path}; set PREVIEWCORD_CHROME.`);
	return path;
}

const browser = chrome();
/** The other tool's install, build and renderer need no Discord credential. */
const inherited = Object.fromEntries(
	Object.entries(process.env).filter(([name]) => !name.startsWith("DISCORD_")),
);
const env = {
	...inherited,
	PREVIEWCORD_CHROME: browser,
	DISCORD_UI_CHROME: browser,
	PREVIEWCORD_FONT_DIR: join(work, "fonts", "previewcord"),
	DISCORD_UI_FONT_DIR: join(work, "fonts", "discord-ui-mcp"),
	TZ: "UTC",
};

function run(command: string, args: string[], cwd = root): string {
	const result = spawnSync(command, args, {
		cwd,
		env,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
		maxBuffer: 64 * 1024 * 1024,
	});
	if (result.status !== 0)
		throw new Error(`${command} ${args.join(" ")} failed\n${result.stdout}\n${result.stderr}`);
	if (result.stderr.match(/^(ours|theirs) /m)) process.stderr.write(result.stderr);
	return result.stdout.trim();
}

async function setUp() {
	await mkdir(work, { recursive: true });
	if (!existsSync(theirs)) {
		run("git", ["clone", "--quiet", "--no-checkout", REPO, theirs]);
		run("git", ["checkout", "--quiet", COMMIT], theirs);
	}
	const head = run("git", ["rev-parse", "HEAD"], theirs);
	if (head !== COMMIT) throw new Error(`${theirs} is at ${head}, expected ${COMMIT}.`);
	// Deleted fixtures are left for the count to name; an edited or added one would not be noticed.
	const changed = run("git", ["status", "--porcelain", "--untracked-files=all"], theirs)
		.split("\n")
		.filter((line) => line && !/^ ?D /.test(line.trim()));
	if (changed.length) throw new Error(`${theirs} has local changes:\n${changed.join("\n")}`);
	if (!existsSync(join(theirs, "node_modules")))
		run("npm", ["ci", "--no-audit", "--no-fund"], theirs);
	run("npm", ["run", "build"], theirs);
	run("bun", ["run", "build"]);
	run("node", ["dist/cli.js", "fetch-fonts"], theirs);
	run("node", [join(cli, "dist", "cli.js"), "fonts"]);
}

/** Both tools load these while drawing; an unreachable one would look like a renderer defect. */
async function checkRemoteImages() {
	const dir = join(theirs, "test", "fixtures");
	const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith(".json"));
	const urls = new Set<string>();
	for (const file of files) {
		const text = await readFile(join(dir, file), "utf8");
		for (const [url] of text.matchAll(/https:\/\/[^"]+\.(?:png|jpg)/g)) urls.add(url);
	}
	for (const url of urls) {
		const response = await fetch(url);
		if (!response.ok) throw new Error(`Fixture image ${url} answered ${response.status}.`);
	}
}

const pngNames = async (dir: string) =>
	(await readdir(dir)).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4));

/** Fixtures where an image did not load or gg sans was not used, on either side. */
async function brokenPictures(): Promise<Set<string>> {
	const read = async (file: string): Promise<Record<string, string[]>> =>
		JSON.parse(await readFile(join(out, file), "utf8"));
	const broken = new Set<string>();
	for (const [name, warnings] of Object.entries(await read("theirs-warnings.json")))
		for (const warning of warnings)
			if (/failed to load|fonts .*not found/i.test(warning)) {
				broken.add(name);
				console.error(`theirs ${name}: ${warning}`);
			}
	for (const [name, urls] of Object.entries(await read("ours-broken.json"))) {
		broken.add(name);
		console.error(`ours ${name}: images failed to load: ${urls.join(", ")}`);
	}
	return broken;
}

async function pictures(): Promise<number> {
	await rm(out, { recursive: true, force: true });
	await mkdir(out, { recursive: true });
	await checkRemoteImages();
	run(tsx, [join(helpers, "theirs.mts"), "all", theirs, out, theirTheme]);
	run("node", [join(helpers, "ours.mjs"), "all", join(cli, "dist", "index.js"), out, values.theme]);
	const broken = await brokenPictures();
	const drawn = async (side: "theirs" | "ours") =>
		(await pngNames(join(out, side))).filter((name) => !broken.has(name));
	const missing = missingFixtures(await drawn("theirs"), await drawn("ours"));
	const ran = EXPECTED.length - missing.length;
	console.log(`Fixtures drawn by both tools: ${ran} of ${EXPECTED.length} expected.`);
	if (missing.length) console.error(`Missing: ${missing.join(", ")}`);
	const sha = run("git", ["rev-parse", "--short", "HEAD"]);
	run("node", [
		join(helpers, "compose.mjs"),
		out,
		browser,
		`discord-ui-mcp ${COMMIT.slice(0, 7)} (its "${theirTheme}")`,
		`previewcord ${sha} (${values.theme})`,
		...EXPECTED.filter((name) => !missing.includes(name)),
	]);
	return missing.length;
}

const median = (all: number[]) => {
	const sorted = [...all].sort((a, b) => a - b);
	const middle = sorted.length >> 1;
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

function draw(tool: "theirs" | "ours", fixture: string, warm: number): { warm: number[] } {
	const stdout =
		tool === "theirs"
			? run(tsx, [join(helpers, "theirs.mts"), "time", theirs, out, theirTheme, fixture, `${warm}`])
			: run("node", [
					join(helpers, "ours.mjs"),
					"time",
					join(cli, "dist", "index.js"),
					out,
					values.theme,
					fixture,
					`${warm}`,
				]);
	return JSON.parse(stdout);
}

/** tsx compiles the loader on start, which the built package never does; measure it to subtract. */
function tsxOverhead(): number {
	const time = (command: string) => {
		const started = performance.now();
		run(command, ["-e", "0"]);
		return performance.now() - started;
	};
	const runs = Array.from({ length: 5 }, () => time(tsx) - time("node"));
	return median(runs);
}

function timings() {
	const rows: string[] = [];
	for (const fixture of TIMED) {
		const cold = { theirs: [] as number[], ours: [] as number[] };
		for (let i = 0; i < Number(values.runs); i++) {
			for (const tool of ["theirs", "ours"] as const) {
				const started = performance.now();
				draw(tool, fixture, 0);
				cold[tool].push(performance.now() - started);
			}
		}
		const cell = (all: number[]) =>
			`${Math.round(median(all))} / ${Math.round(Math.max(...all))} ms`;
		rows.push(
			`| Cold to PNG, ${fixture} (median / worst) | ${cell(cold.theirs)} | ${cell(cold.ours)} |`,
		);
		const warm = (tool: "theirs" | "ours") =>
			`${Math.round(median(draw(tool, fixture, WARM_RUNS).warm))} ms`;
		rows.push(
			`| Warm, ${fixture} (median of ${WARM_RUNS}) | ${warm("theirs")} | ${warm("ours")} |`,
		);
	}
	rows.push(`| tsx start-up included in the cold rows | ${Math.round(tsxOverhead())} ms | 0 ms |`);
	return rows;
}

async function folderBytes(dir: string): Promise<number> {
	let bytes = 0;
	for (const entry of await readdir(dir, { recursive: true, withFileTypes: true }))
		if (entry.isFile()) bytes += (await stat(join(entry.parentPath, entry.name))).size;
	return bytes;
}

async function weigh(name: string, source: string, pack: [string, string[]]) {
	const dir = join(work, "size", name);
	await rm(dir, { recursive: true, force: true });
	await mkdir(dir, { recursive: true });
	run(pack[0], [...pack[1], dir], source);
	const tarball = join(dir, (await readdir(dir)).find((f) => f.endsWith(".tgz"))!);
	const install = join(dir, "install");
	await mkdir(install);
	await writeFile(join(install, "package.json"), "{}");
	run("npm", ["install", "--omit=dev", "--no-audit", "--no-fund", tarball], install);
	const installed = run("npm", ["ls", "--all", "--parseable"], install).split("\n").slice(1);
	return {
		tarball: (await stat(tarball)).size,
		install: await folderBytes(join(install, "node_modules")),
		dependencies: new Set(installed).size - 1,
	};
}

async function sizes() {
	const a = await weigh("theirs", theirs, ["npm", ["pack", "--pack-destination"]]);
	const b = await weigh("ours", cli, ["bun", ["pm", "pack", "--destination"]]);
	const mb = (bytes: number) => `${(bytes / 1e6).toFixed(2)} MB`;
	return [
		`| Package (tarball) | ${mb(a.tarball)} | ${mb(b.tarball)} |`,
		`| Full install, without a browser or fonts | ${mb(a.install)} | ${mb(b.install)} |`,
		`| Installed dependencies | ${a.dependencies} | ${b.dependencies} |`,
	];
}

await setUp();
const missing = await pictures();
if (!missing && !values["images-only"]) {
	const table = [
		`Machine: ${cpus().length} x ${cpus()[0]!.model}, ${Math.round(totalmem() / 2 ** 30)} GiB, node ${run("node", ["-v"])}`,
		`Browser: ${browser}`,
		"",
		"| Measure | discord-ui-mcp | previewcord |",
		"| --- | --- | --- |",
		...timings(),
		...(await sizes()),
		"",
	].join("\n");
	await writeFile(join(out, "table.md"), table);
	console.log(table);
}
console.log(`Images: ${join(out, "pairs")} and ${join(out, "contact-sheet.png")}`);
if (missing) process.exit(1);
