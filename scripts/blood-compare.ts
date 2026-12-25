/**
 * Measures a Blood (blood-lang WASM) renderer against the Chromium PNG pipeline:
 * pixel parity, diff images and cold render time in fresh processes.
 *
 *   bun scripts/blood-compare.ts compare --payload fixtures/smoke/classic-embed.json \
 *     --chromium chromium.png --blood blood.png --out .blood-compare
 *   bun scripts/blood-compare.ts time --renderer chromium --payload fixtures/smoke/classic-embed.json --runs 5
 *   bun scripts/blood-compare.ts time --renderer blood --blood-cmd path/to/render --payload fixtures/smoke/classic-embed.json
 *   bun scripts/blood-compare.ts bench --payload fixtures/smoke/classic-embed.json \
 *     --blood-cmd "bun path/to/render.ts" --runs 5 --out .blood-compare
 *
 * Options:
 *   --payload <path>    JSON payload fixture (any input `previewcord render` accepts)
 *   --chromium <png>    Chromium render for compare
 *   --blood <png>       Blood render for compare
 *   --blood-cmd <cmd>   Blood renderer command, invoked as: <cmd> <payload> <output.png>
 *   --renderer <name>   chromium or blood (time)
 *   --runs <n>          Fresh-process runs per renderer (default 5)
 *   --out <dir>         Output folder (default .blood-compare for compare and bench)
 *   --pad               Compare after padding to the larger size instead of failing on a
 *                       size difference; uncovered area is filled like fidelity's diff
 *                       (green for chromium, magenta for blood) and counts as mismatch
 *
 * compare writes side-by-side.png, diff.png and compare.json.
 * bench times both renderers, then writes chromium.png, blood.png, side-by-side.png,
 * diff.png, table.json and table.md.
 *
 * Match % and the diff image come from packages/fidelity/src/diff.ts (pixelmatch threshold
 * 0.1). MAE is the mean of |chromium - blood| over the R, G and B channels (0..255). The
 * repository has no SSIM library (fidelity uses pixelmatch and pngjs), so SSIM is not reported.
 */
/* eslint-disable no-console -- harness output is intentional */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { PNG } from "pngjs";
import { diffPngs, median, PIXEL_THRESHOLD } from "../packages/fidelity/src/diff.js";

const PNG_SIGNATURE = "89504e470d0a1a0a";
const SIDE_BY_SIDE_GAP = 8;
const CHROMIUM_PAD: readonly [number, number, number] = [0, 255, 0];
const BLOOD_PAD: readonly [number, number, number] = [255, 0, 255];

export interface ImageInfo {
	width: number;
	height: number;
	bytes: number;
}

export interface CompareMetrics {
	chromium: ImageInfo;
	blood: ImageInfo;
	/** Compared canvas: the union of both sizes, in pixels. */
	width: number;
	height: number;
	/** Share of pixels that differ, 0..1, from packages/fidelity/src/diff.ts. */
	mismatch: number;
	diffPixels: number;
	matchPct: number;
	/** Mean absolute RGB error over the compared canvas, 0..255. */
	mae: number;
	padded: boolean;
}

export interface CompareImagesResult {
	metrics: CompareMetrics;
	diffPng: Buffer;
	sideBySidePng: Buffer;
}

export interface TimingStats {
	runsMs: number[];
	medianMs: number;
	p90Ms: number;
	worstMs: number;
}

export interface TimedRenderer {
	stats: TimingStats;
	pngBytes: number;
}

export interface BenchRow {
	renderer: "chromium" | "blood";
	coldMedianMs: number;
	coldP90Ms: number;
	coldWorstMs: number;
	runsMs: number[];
	pngBytes: number;
	width: number;
	height: number;
	matchPct: number;
	mae: number;
}

export interface BenchArtifacts {
	chromiumPng: string;
	bloodPng: string;
	sideBySide: string;
	diff: string;
	tableJson: string;
	tableMarkdown: string;
}

export interface BenchReport {
	payload: string;
	runs: number;
	padded: boolean;
	renderers: BenchRow[];
	compare: CompareMetrics;
	artifacts: BenchArtifacts;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function decodePng(bytes: Buffer, label: string): PNG {
	try {
		return PNG.sync.read(bytes);
	} catch (error) {
		throw new Error(`could not decode ${label}: ${errorMessage(error)}`, { cause: error });
	}
}

/** Reads and decodes an input PNG, naming the input that is missing or unreadable. */
export async function readPngInput(path: string, label: string): Promise<Buffer> {
	if (!existsSync(path)) throw new Error(`${label} PNG not found: ${path}`);
	const bytes = await readFile(path);
	decodePng(bytes, `${label} PNG ${path}`);
	return bytes;
}

function meanAbsoluteError(chromium: PNG, blood: PNG, width: number, height: number): number {
	let sum = 0;
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			for (let c = 0; c < 3; c++) {
				const a =
					x < chromium.width && y < chromium.height
						? chromium.data[(y * chromium.width + x) * 4 + c]!
						: CHROMIUM_PAD[c]!;
				const b =
					x < blood.width && y < blood.height
						? blood.data[(y * blood.width + x) * 4 + c]!
						: BLOOD_PAD[c]!;
				sum += Math.abs(a - b);
			}
		}
	}
	return sum / (width * height * 3);
}

function composeSideBySide(chromium: PNG, blood: PNG): Buffer {
	const height = Math.max(chromium.height, blood.height);
	const width = chromium.width + SIDE_BY_SIDE_GAP + blood.width;
	const out = new PNG({ width, height });
	const separator = Buffer.from([128, 128, 128, 255]);
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) separator.copy(out.data, (y * width + x) * 4);
	const place = (image: PNG, left: number) => {
		for (let y = 0; y < image.height; y++)
			image.data.copy(
				out.data,
				(y * width + left) * 4,
				y * image.width * 4,
				(y + 1) * image.width * 4,
			);
	};
	place(chromium, 0);
	place(blood, chromium.width + SIDE_BY_SIDE_GAP);
	return PNG.sync.write(out);
}

/**
 * Compares a Chromium PNG with a Blood PNG. Sizes must match unless `pad` is set; padded
 * area uses the same fills as fidelity's diffPngs and counts as mismatched.
 */
export function compareImages(
	chromiumPng: Buffer,
	bloodPng: Buffer,
	opts: { pad?: boolean; names?: { chromium?: string; blood?: string } } = {},
): CompareImagesResult {
	const names = opts.names ?? {};
	const chromium = decodePng(
		chromiumPng,
		names.chromium ? `chromium PNG ${names.chromium}` : "chromium PNG",
	);
	const blood = decodePng(bloodPng, names.blood ? `blood PNG ${names.blood}` : "blood PNG");
	const sizesDiffer = chromium.width !== blood.width || chromium.height !== blood.height;
	if (sizesDiffer && !opts.pad)
		throw new Error(
			`PNGs differ in size: ${names.chromium ?? "chromium"} is ${chromium.width}x${chromium.height}, ` +
				`${names.blood ?? "blood"} is ${blood.width}x${blood.height}. Re-render both at the same size or pass --pad to compare after padding.`,
		);
	const width = Math.max(chromium.width, blood.width);
	const height = Math.max(chromium.height, blood.height);
	const diff = diffPngs(bloodPng, chromiumPng);
	const metrics: CompareMetrics = {
		chromium: { width: chromium.width, height: chromium.height, bytes: chromiumPng.byteLength },
		blood: { width: blood.width, height: blood.height, bytes: bloodPng.byteLength },
		width,
		height,
		mismatch: diff.mismatch,
		diffPixels: diff.diffPixels,
		matchPct: (1 - diff.mismatch) * 100,
		mae: meanAbsoluteError(chromium, blood, width, height),
		padded: sizesDiffer,
	};
	return { metrics, diffPng: diff.diffPng, sideBySidePng: composeSideBySide(chromium, blood) };
}

/** Median, p90 (nearest rank) and worst of the fresh-process timings. */
export function summarizeTimes(runsMs: number[]): TimingStats {
	if (runsMs.length === 0) throw new Error("no timing samples");
	const sorted = [...runsMs].sort((a, b) => a - b);
	const p90Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1);
	return {
		runsMs: [...runsMs],
		medianMs: median(runsMs) ?? 0,
		p90Ms: sorted[p90Index]!,
		worstMs: sorted[sorted.length - 1]!,
	};
}

function parseCommand(command: string): string[] {
	const tokens = command.match(/"[^"]*"|'[^']*'|\S+/g);
	if (!tokens || tokens.length === 0) throw new Error("--blood-cmd is empty");
	return tokens.map((token) => token.replace(/^(["'])([\s\S]*)\1$/, "$2"));
}

type CliOptions = Record<string, string | boolean | undefined>;

function stringOption(options: CliOptions, name: string): string | undefined {
	const value = options[name];
	return typeof value === "string" ? value : undefined;
}

function requiredOption(options: CliOptions, name: string): string {
	const value = stringOption(options, name);
	if (value === undefined || value === "") throw new Error(`missing --${name}`);
	return value;
}

function parseRuns(raw: string): number {
	if (!/^\d+$/.test(raw)) throw new Error(`--runs must be a positive integer, got "${raw}"`);
	const runs = Number(raw);
	if (runs < 1) throw new Error(`--runs must be at least 1, got "${raw}"`);
	return runs;
}

async function requirePayload(path: string | undefined): Promise<string> {
	if (!path) throw new Error("missing --payload <fixture.json>");
	const absolute = resolve(path);
	if (!existsSync(absolute)) throw new Error(`payload fixture not found: ${absolute}`);
	try {
		JSON.parse(await readFile(absolute, "utf8"));
	} catch (error) {
		throw new Error(`payload fixture is not valid JSON: ${absolute}: ${errorMessage(error)}`, {
			cause: error,
		});
	}
	return absolute;
}

/** Child process: render one payload through packages/png (Chromium) to a PNG file. */
async function renderChromium(payloadPath: string, outPath: string): Promise<void> {
	const [{ normalize }, { closeBrowser, renderMessageToPng, renderModalToPng }] = await Promise.all(
		[import("@previewcord/builders"), import("@previewcord/png")],
	);
	try {
		const payload: unknown = JSON.parse(await readFile(payloadPath, "utf8"));
		const normalized = normalize(payload);
		const png =
			normalized.kind === "message"
				? await renderMessageToPng(normalized.message, {
						deviceScaleFactor: 2,
						viewportWidth: 1280,
					})
				: await renderModalToPng({
						modal: normalized.modal,
						...(normalized.display.theme !== undefined && { theme: normalized.display.theme }),
						...(normalized.display.appearance !== undefined && {
							appearance: normalized.display.appearance,
						}),
						...(normalized.display.state !== undefined && { state: normalized.display.state }),
						...(normalized.display.application !== undefined && {
							application: normalized.display.application,
						}),
					});
		await writeFile(outPath, png);
	} finally {
		await closeBrowser();
	}
}

function spawnPngCommand(command: string, args: string[], label: string): void {
	const result = spawnSync(command, args, { encoding: "utf8" });
	if (result.error) throw new Error(`could not start ${label}: ${result.error.message}`);
	if (result.status !== 0) {
		const detail = (result.stderr || result.stdout || "").trim();
		throw new Error(
			`${label} exited with code ${result.status ?? "unknown"}${detail ? `: ${detail}` : ""}`,
		);
	}
}

function runChromiumProcess(payload: string, out: string): void {
	spawnPngCommand(
		process.execPath,
		["--conditions=@previewcord/source", import.meta.path, "__chromium", payload, out],
		"chromium render",
	);
}

function runBloodProcess(tokens: string[], payload: string, out: string): void {
	spawnPngCommand(tokens[0]!, [...tokens.slice(1), payload, out], `blood command "${tokens[0]}"`);
}

async function validateOutput(path: string, label: string): Promise<number> {
	let bytes: Buffer;
	try {
		bytes = await readFile(path);
	} catch {
		throw new Error(`${label} did not write ${path}`);
	}
	if (bytes.length < 8 || bytes.subarray(0, 8).toString("hex") !== PNG_SIGNATURE)
		throw new Error(`${label} did not write a PNG: ${path}`);
	decodePng(bytes, `${label} PNG ${path}`);
	return bytes.length;
}

async function timeRenderer(
	renderer: "chromium" | "blood",
	payload: string,
	runs: number,
	bloodTokens: string[] | undefined,
	keepPath: string | undefined,
): Promise<TimedRenderer> {
	const temp = await mkdtemp(join(tmpdir(), "blood-compare-"));
	try {
		const samples: number[] = [];
		let pngBytes = 0;
		for (let run = 0; run < runs; run++) {
			const out = join(temp, `run-${run}.png`);
			const started = performance.now();
			if (renderer === "chromium") runChromiumProcess(payload, out);
			else {
				if (!bloodTokens) throw new Error("missing --blood-cmd");
				runBloodProcess(bloodTokens, payload, out);
			}
			samples.push(performance.now() - started);
			pngBytes = await validateOutput(out, `${renderer} run ${run + 1}`);
			if (keepPath && run === runs - 1) {
				await mkdir(dirname(keepPath), { recursive: true });
				await copyFile(out, keepPath);
			}
		}
		return { stats: summarizeTimes(samples), pngBytes };
	} finally {
		await rm(temp, { recursive: true, force: true });
	}
}

const formatMs = (value: number): string => String(Math.round(value * 10) / 10);

function compareSummary(metrics: CompareMetrics): string {
	return [
		`Chromium: ${metrics.chromium.width}x${metrics.chromium.height}, ${metrics.chromium.bytes} bytes`,
		`Blood:    ${metrics.blood.width}x${metrics.blood.height}, ${metrics.blood.bytes} bytes`,
		`Area:     ${metrics.width}x${metrics.height}${metrics.padded ? " (padded)" : ""}`,
		`Match:    ${metrics.matchPct.toFixed(2)}% (pixelmatch threshold ${PIXEL_THRESHOLD})`,
		`MAE:      ${metrics.mae.toFixed(2)} / 255`,
	].join("\n");
}

export function renderTableMarkdown(report: BenchReport): string {
	const rows = report.renderers.map(
		(row) =>
			`| ${row.renderer} | ${formatMs(row.coldMedianMs)} | ${row.pngBytes} | ${row.matchPct.toFixed(2)}% | ${row.mae.toFixed(2)} |`,
	);
	const detail = report.renderers
		.map(
			(row) =>
				`${row.renderer} p90 ${formatMs(row.coldP90Ms)} ms, worst ${formatMs(row.coldWorstMs)} ms`,
		)
		.join("; ");
	return [
		"# Blood vs Chromium",
		"",
		`Payload: \`${report.payload}\` · ${report.runs} fresh-process ${report.runs === 1 ? "run" : "runs"} per renderer`,
		"",
		"| Renderer | Cold median ms | PNG bytes | Match % | MAE |",
		"| --- | ---: | ---: | ---: | ---: |",
		...rows,
		"",
		`Timing detail: ${detail}.`,
		`Artifacts: ${Object.values(report.artifacts).join(", ")}.`,
		"",
	].join("\n");
}

async function commandCompare(options: CliOptions): Promise<number> {
	const payload = await requirePayload(stringOption(options, "payload"));
	const chromiumPath = resolve(requiredOption(options, "chromium"));
	const bloodPath = resolve(requiredOption(options, "blood"));
	const outDir = resolve(stringOption(options, "out") ?? ".blood-compare");
	const chromiumPng = await readPngInput(chromiumPath, "chromium");
	const bloodPng = await readPngInput(bloodPath, "blood");
	const comparison = compareImages(chromiumPng, bloodPng, {
		pad: options.pad === true,
		names: { chromium: chromiumPath, blood: bloodPath },
	});
	await mkdir(outDir, { recursive: true });
	const sidePath = join(outDir, "side-by-side.png");
	const diffPath = join(outDir, "diff.png");
	const metricsPath = join(outDir, "compare.json");
	await writeFile(sidePath, comparison.sideBySidePng);
	await writeFile(diffPath, comparison.diffPng);
	await writeFile(
		metricsPath,
		`${JSON.stringify({ payload: relative(process.cwd(), payload), ...comparison.metrics }, null, "\t")}\n`,
	);
	console.log(compareSummary(comparison.metrics));
	console.log(`Wrote ${sidePath}, ${diffPath} and ${metricsPath}`);
	return 0;
}

async function commandTime(options: CliOptions): Promise<number> {
	const renderer = requiredOption(options, "renderer");
	if (renderer !== "chromium" && renderer !== "blood")
		throw new Error(`--renderer must be chromium or blood, got "${renderer}"`);
	const payload = await requirePayload(stringOption(options, "payload"));
	const runs = parseRuns(stringOption(options, "runs") ?? "5");
	const bloodTokens =
		renderer === "blood" ? parseCommand(requiredOption(options, "blood-cmd")) : undefined;
	const outDir = stringOption(options, "out");
	let keepPath: string | undefined;
	if (outDir) {
		const dir = resolve(outDir);
		await mkdir(dir, { recursive: true });
		keepPath = join(dir, `${renderer}.png`);
	}
	const timed = await timeRenderer(renderer, payload, runs, bloodTokens, keepPath);
	console.log(
		[
			`renderer: ${renderer}`,
			`payload: ${relative(process.cwd(), payload)}`,
			`runs: ${runs}`,
			`cold median: ${formatMs(timed.stats.medianMs)} ms`,
			`p90: ${formatMs(timed.stats.p90Ms)} ms`,
			`worst: ${formatMs(timed.stats.worstMs)} ms`,
			`png bytes: ${timed.pngBytes}`,
			...(keepPath ? [`last render: ${relative(process.cwd(), keepPath)}`] : []),
		].join("\n"),
	);
	return 0;
}

async function commandBench(options: CliOptions): Promise<number> {
	const payload = await requirePayload(stringOption(options, "payload"));
	const bloodTokens = parseCommand(requiredOption(options, "blood-cmd"));
	const runs = parseRuns(stringOption(options, "runs") ?? "5");
	const outDir = resolve(stringOption(options, "out") ?? ".blood-compare");
	await mkdir(outDir, { recursive: true });
	const chromiumPath = join(outDir, "chromium.png");
	const bloodPath = join(outDir, "blood.png");
	const chromium = await timeRenderer("chromium", payload, runs, undefined, chromiumPath);
	const blood = await timeRenderer("blood", payload, runs, bloodTokens, bloodPath);
	const comparison = compareImages(await readFile(chromiumPath), await readFile(bloodPath), {
		pad: options.pad === true,
		names: { chromium: chromiumPath, blood: bloodPath },
	});
	const metrics = comparison.metrics;
	await writeFile(join(outDir, "side-by-side.png"), comparison.sideBySidePng);
	await writeFile(join(outDir, "diff.png"), comparison.diffPng);
	const report: BenchReport = {
		payload: relative(process.cwd(), payload),
		runs,
		padded: metrics.padded,
		renderers: [
			{
				renderer: "chromium",
				coldMedianMs: chromium.stats.medianMs,
				coldP90Ms: chromium.stats.p90Ms,
				coldWorstMs: chromium.stats.worstMs,
				runsMs: chromium.stats.runsMs,
				pngBytes: chromium.pngBytes,
				width: metrics.chromium.width,
				height: metrics.chromium.height,
				matchPct: 100,
				mae: 0,
			},
			{
				renderer: "blood",
				coldMedianMs: blood.stats.medianMs,
				coldP90Ms: blood.stats.p90Ms,
				coldWorstMs: blood.stats.worstMs,
				runsMs: blood.stats.runsMs,
				pngBytes: blood.pngBytes,
				width: metrics.blood.width,
				height: metrics.blood.height,
				matchPct: metrics.matchPct,
				mae: metrics.mae,
			},
		],
		compare: metrics,
		artifacts: {
			chromiumPng: "chromium.png",
			bloodPng: "blood.png",
			sideBySide: "side-by-side.png",
			diff: "diff.png",
			tableJson: "table.json",
			tableMarkdown: "table.md",
		},
	};
	await writeFile(join(outDir, "table.json"), `${JSON.stringify(report, null, "\t")}\n`);
	const markdown = renderTableMarkdown(report);
	await writeFile(join(outDir, "table.md"), markdown);
	console.log(markdown.trimEnd());
	return 0;
}

const USAGE = `Usage: bun scripts/blood-compare.ts <compare|time|bench> [options]

  compare   pixel-compare a Chromium PNG with a Blood PNG and write side-by-side.png, diff.png
  time      time one renderer over --runs fresh processes (cold start each run)
  bench     time chromium and blood on one fixture and write table.json and table.md

Options:
  --payload <path>    JSON payload fixture (required)
  --chromium <png>    Chromium render (compare)
  --blood <png>       Blood render (compare)
  --blood-cmd <cmd>   Blood renderer command, invoked as: <cmd> <payload> <output.png>
  --renderer <name>   chromium or blood (time)
  --runs <n>          fresh processes per renderer (default 5)
  --out <dir>         output folder (default .blood-compare)
  --pad               compare after padding when the PNG sizes differ instead of failing
`;

async function main(): Promise<number> {
	const argv = process.argv.slice(2);
	const command = argv[0];
	if (command === "__chromium") {
		const [payloadPath, outPath] = argv.slice(1);
		if (!payloadPath || !outPath) throw new Error("__chromium expects <payload> <output.png>");
		await renderChromium(payloadPath, outPath);
		return 0;
	}
	if (command === undefined) {
		console.log(USAGE);
		return 2;
	}
	if (command === "--help" || command === "-h") {
		console.log(USAGE);
		return 0;
	}
	const { values } = parseArgs({
		args: argv.slice(1),
		options: {
			payload: { type: "string" },
			chromium: { type: "string" },
			blood: { type: "string" },
			"blood-cmd": { type: "string" },
			renderer: { type: "string" },
			runs: { type: "string" },
			out: { type: "string" },
			pad: { type: "boolean", default: false },
			help: { type: "boolean", short: "h", default: false },
		},
		allowPositionals: false,
	});
	const options = { ...values } as CliOptions;
	if (options.help === true) {
		console.log(USAGE);
		return 0;
	}
	if (command === "compare") return commandCompare(options);
	if (command === "time") return commandTime(options);
	if (command === "bench") return commandBench(options);
	throw new Error(`unknown command "${command}". Use compare, time or bench (--help for usage).`);
}

if (import.meta.main) {
	let code = 1;
	try {
		code = await main();
	} catch (error) {
		console.error(`blood-compare: ${errorMessage(error)}`);
		code = 1;
	}
	process.exit(code);
}
