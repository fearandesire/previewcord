/**
 * Measure the README command path (`npx -y previewcord demo`) in a clean directory:
 * once with a browser already available and once with no browser, where previewcord
 * downloads Playwright's headless Chromium first. The median of 3 runs is compared
 * with budgets.json, so a slower first picture fails CI.
 *
 *   bun scripts/first-picture.ts [--report=first-picture-report.json]
 *
 * The command resolves previewcord and playwright-core through scripts/local-registry.ts,
 * which serves the packed workspace build and caches the one upstream dependency. Set
 * PLAYWRIGHT_BROWSERS_PATH to a directory with Playwright's Chromium headless shell
 * installed for the with-browser run (the CI job installs it before this step). The
 * without-browser runs get a fresh, empty browser directory each time.
 */
/* eslint-disable no-console -- script progress is intentional */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startLocalRegistry, type LocalPackage, type LocalRegistry } from "./local-registry.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGES = ["core", "builders", "png", "validate", "cli"] as const;
const RUNS = 3;
const reportPath = process.argv
	.find((arg) => arg.startsWith("--report="))
	?.slice("--report=".length);

const budgets = JSON.parse(await readFile(join(root, "budgets.json"), "utf8")) as {
	firstPictureWithBrowserSec?: number;
	firstPictureNoBrowserSec?: number;
};
const withBrowserBudget = budgets.firstPictureWithBrowserSec;
const noBrowserBudget = budgets.firstPictureNoBrowserSec;
if (withBrowserBudget === undefined || noBrowserBudget === undefined) {
	throw new Error("budgets.json needs firstPictureWithBrowserSec and firstPictureNoBrowserSec.");
}

function run(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = {}): string {
	const result = spawnSync(command, args, {
		cwd,
		encoding: "utf8",
		env: { ...process.env, ...env },
		maxBuffer: 16 * 1024 * 1024,
	});
	if (result.status !== 0) {
		throw new Error(
			`${command} ${args.join(" ")} failed (${result.status})\n${result.stdout}\n${result.stderr}`,
		);
	}
	return result.stdout;
}

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)]!;
}

const temporary = await mkdtemp(join(tmpdir(), "previewcord-first-picture-"));
let registry: LocalRegistry | undefined;
try {
	const packed = join(temporary, "packed");
	await mkdir(packed);
	const packages: LocalPackage[] = [];
	for (const name of PACKAGES) {
		const directory = join(root, "packages", name);
		const manifest = JSON.parse(await readFile(join(directory, "package.json"), "utf8")) as Record<
			string,
			unknown
		>;
		const out = run("bun", ["pm", "pack", "--destination", packed, "--quiet"], directory).trim();
		const tarball = out.split("\n").at(-1)!.trim();
		packages.push({
			name: String(manifest.name),
			manifest,
			tarball: tarball.startsWith("/") ? tarball : join(packed, tarball),
		});
	}

	const playwrightManifest = JSON.parse(
		await readFile(join(root, "node_modules/playwright-core/package.json"), "utf8"),
	) as { version: string };
	registry = await startLocalRegistry(packages, {
		pin: { "playwright-core": playwrightManifest.version },
	});

	const childNode = run("node", ["--version"], temporary).trim();
	const npx = process.platform === "win32" ? "npx.cmd" : "npx";

	function cleanEnv(
		runDirectory: string,
		browsersPath: string | undefined,
		hideSystemBrowser: boolean,
	): NodeJS.ProcessEnv {
		const env: NodeJS.ProcessEnv = { ...process.env };
		for (const key of [
			"PREVIEWCORD_CHROME",
			"PLAYWRIGHT_EXECUTABLE_PATH",
			"PREVIEWCORD_NO_DOWNLOAD",
			"PREVIEWCORD_SANDBOX",
			"PREVIEWCORD_FONT_DIR",
			"PREVIEWCORD_FONT_ORIGIN",
			"PLAYWRIGHT_BROWSERS_PATH",
		]) {
			delete env[key];
		}
		const home = join(runDirectory, "home");
		const next: NodeJS.ProcessEnv = {
			...env,
			HOME: home,
			XDG_CACHE_HOME: join(home, ".cache"),
			LOCALAPPDATA: join(home, "AppData", "Local"),
			npm_config_registry: registry!.url,
			npm_config_cache: join(home, ".npm"),
			npm_config_audit: "false",
			npm_config_fund: "false",
			npm_config_update_notifier: "false",
			NO_COLOR: "1",
		};
		if (browsersPath) next.PLAYWRIGHT_BROWSERS_PATH = browsersPath;
		if (hideSystemBrowser) {
			next.NODE_OPTIONS = [next.NODE_OPTIONS, `--require ${shimPath}`].filter(Boolean).join(" ");
		}
		return next;
	}

	function runCommand(
		runDirectory: string,
		browsersPath: string | undefined,
		hideSystemBrowser: boolean,
	): Promise<{ seconds: number; stderr: string }> {
		return new Promise((done, reject) => {
			const started = performance.now();
			const child = spawn(npx, ["-y", "previewcord", "demo"], {
				cwd: runDirectory,
				env: cleanEnv(runDirectory, browsersPath, hideSystemBrowser),
				stdio: ["ignore", "pipe", "pipe"],
			});
			let stdout = "";
			let stderr = "";
			child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
			child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
			const timer = setTimeout(() => child.kill("SIGKILL"), 180_000);
			child.on("error", (error) => {
				clearTimeout(timer);
				reject(error);
			});
			child.on("close", (code, signal) => {
				clearTimeout(timer);
				const seconds = (performance.now() - started) / 1000;
				if (code !== 0) {
					reject(
						new Error(`npx -y previewcord demo failed (${code ?? signal})\n${stdout}\n${stderr}`),
					);
					return;
				}
				const png = join(runDirectory, "preview.png");
				if (!existsSync(png)) {
					reject(new Error(`npx previewcord demo wrote no ${png}`));
					return;
				}
				if (
					!readFileSync(png)
						.subarray(0, 4)
						.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
				) {
					reject(new Error(`${png} is not a PNG`));
					return;
				}
				done({ seconds, stderr });
			});
		});
	}

	async function freshRunDirectory(name: string): Promise<string> {
		const directory = join(temporary, name);
		await mkdir(join(directory, "home"), { recursive: true });
		return directory;
	}

	const sharedBrowsers = process.env.PLAYWRIGHT_BROWSERS_PATH
		? resolve(process.env.PLAYWRIGHT_BROWSERS_PATH)
		: undefined;
	const shimPath = join(temporary, "hide-system-browser.cjs");
	await writeFile(
		shimPath,
		`const fs = require("node:fs");
const mod = require("node:module");
const orig = fs.existsSync;
const hide = (p) => /(^|[\\\\/])(google-chrome|google-chrome-stable|chromium|chromium-browser|microsoft-edge|msedge)(\\\\.exe)?$/i.test(String(p));
fs.existsSync = (p, ...rest) => (hide(p) ? false : orig(p, ...rest));
if (typeof mod.syncBuiltinESMExports === "function") mod.syncBuiltinESMExports();
`,
	);

	// Warm the registry cache and dependency install before anything is timed.
	const warm = await freshRunDirectory("warmup");
	const warmResult = await runCommand(warm, sharedBrowsers, false);
	if (/downloading headless Chromium/i.test(warmResult.stderr)) {
		throw new Error(
			"The with-browser run downloaded a browser. Install Playwright's Chromium headless shell into PLAYWRIGHT_BROWSERS_PATH before running this benchmark.",
		);
	}
	await rm(warm, { recursive: true, force: true });

	async function measure(condition: "with" | "without"): Promise<number[]> {
		const samples: number[] = [];
		for (let index = 0; index < RUNS; index++) {
			const runDirectory = await freshRunDirectory(`${condition}-${index}`);
			const browsersPath = condition === "with" ? sharedBrowsers : join(runDirectory, "browsers");
			try {
				const { seconds, stderr } = await runCommand(
					runDirectory,
					browsersPath,
					condition === "without",
				);
				const downloaded = /downloading headless Chromium/i.test(stderr);
				if (condition === "with" && downloaded) {
					throw new Error("A with-browser run downloaded Chromium unexpectedly.");
				}
				if (condition === "without" && !downloaded) {
					throw new Error(
						"A without-browser run did not download Chromium; is a system browser visible?",
					);
				}
				samples.push(seconds);
				console.log(`  ${condition} browser run ${index + 1}: ${seconds.toFixed(2)} s`);
			} finally {
				await rm(runDirectory, { recursive: true, force: true });
			}
		}
		return samples;
	}

	console.log(`Node ${childNode}: measuring npx -y previewcord demo (median of ${RUNS})`);
	const withBrowserSamples = await measure("with");
	const noBrowserSamples = await measure("without");
	await registry.close();
	registry = undefined;

	const withBrowserSec = median(withBrowserSamples);
	const noBrowserSec = median(noBrowserSamples);
	const failures: string[] = [];
	if (withBrowserSec > withBrowserBudget) {
		failures.push(
			`firstPictureWithBrowserSec: ${withBrowserSec.toFixed(2)} s > ${withBrowserBudget} s`,
		);
	}
	if (noBrowserSec > noBrowserBudget) {
		failures.push(`firstPictureNoBrowserSec: ${noBrowserSec.toFixed(2)} s > ${noBrowserBudget} s`);
	}
	console.log(
		`with browser: ${withBrowserSec.toFixed(2)} s (samples ${withBrowserSamples.map((v) => v.toFixed(2)).join(", ")}; budget ${withBrowserBudget} s)`,
	);
	console.log(
		`without browser: ${noBrowserSec.toFixed(2)} s (samples ${noBrowserSamples.map((v) => v.toFixed(2)).join(", ")}; budget ${noBrowserBudget} s)`,
	);
	const report = {
		ok: failures.length === 0,
		node: childNode,
		bun: process.versions.bun ?? process.version,
		platform: `${process.platform}-${process.arch}`,
		runs: RUNS,
		method:
			"npx -y previewcord demo in a clean HOME and npm cache, packed workspace packages served by scripts/local-registry.ts",
		measured: {
			firstPictureWithBrowserSec: Number(withBrowserSec.toFixed(3)),
			firstPictureNoBrowserSec: Number(noBrowserSec.toFixed(3)),
			withBrowserSamplesSec: withBrowserSamples.map((v) => Number(v.toFixed(3))),
			noBrowserSamplesSec: noBrowserSamples.map((v) => Number(v.toFixed(3))),
		},
		budgets: {
			firstPictureWithBrowserSec: withBrowserBudget,
			firstPictureNoBrowserSec: noBrowserBudget,
		},
		failures,
	};
	if (reportPath) await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
	if (failures.length > 0) {
		console.error(`Over budget:\n${failures.join("\n")}`);
		process.exitCode = 1;
	}
} finally {
	await registry?.close().catch(() => undefined);
	await rm(temporary, { recursive: true, force: true });
}
