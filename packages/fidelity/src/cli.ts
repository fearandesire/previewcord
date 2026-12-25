/**
 * bun run fidelity [options]
 *
 * Renders every coverage row and corpus UI and pixel-diffs it against its reference capture from the
 * real Discord client. Prints per-row mismatch and the median per theme, and writes renders,
 * diffs, results.json and report.html to the output directory.
 *
 *   --theme dark|light|dark,light   themes to score (default dark,light)
 *   --filter <text>                 only fixtures whose id contains <text>
 *   --refs <dir>                    reference captures (default fixtures/coverage/references)
 *   --out <dir>                     output directory (default .fidelity)
 *   --render-only                   render every row, skip diffs; exit 1 on any render error
 *   --update-scores                 write docs/fidelity/scores.json and refresh docs/coverage.md
 *   --max-median <percent>          exit 1 when a theme's median mismatch is above this
 *   --font-dir <dir>                render with the fonts in <dir> as "gg sans" (or FIDELITY_FONT_DIR);
 *                                   scoring against real captures should use the client's font
 *   --json                          print results as JSON instead of a table
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { closeBrowser } from "@previewcord/png";
import { type FidelityScores, renderCoverageMarkdown } from "./coverage.js";
import { diffPngs, median } from "./diff.js";
import { loadAll, type LoadedFixture, loadFixtures, REPO_ROOT } from "./fixture.js";
import { fontCssFromDir } from "./fonts.js";
import { oxfmt } from "./format.js";
import { DEFAULT_REFS_DIR, readReference, type Theme } from "./references.js";
import { renderInputToPng } from "./render.js";
import { renderReportHtml, type RowResult } from "./report.js";
import { fixtureToRenderInput } from "./toRender.js";

/** Message width used when a row has no reference to copy the width from. */
export const DEFAULT_WIDTH = 800;
const CONCURRENCY = 4;

const { values: args } = parseArgs({
	options: {
		theme: { type: "string", default: "dark,light" },
		filter: { type: "string" },
		refs: { type: "string" },
		out: { type: "string", default: ".fidelity" },
		"render-only": { type: "boolean", default: false },
		"update-scores": { type: "boolean", default: false },
		"max-median": { type: "string" },
		json: { type: "boolean", default: false },
		"font-dir": { type: "string" },
	},
});

const themes = (args.theme ?? "")
	.split(",")
	.filter((t): t is Theme => t === "dark" || t === "light");
if (themes.length === 0) throw new Error(`--theme must be dark, light or dark,light`);
const refsDir = resolve(args.refs ?? process.env.FIDELITY_REFS_DIR ?? DEFAULT_REFS_DIR);
const outDir = resolve(args.out ?? ".fidelity");
const renderOnly = args["render-only"] ?? false;
const fontDir = args["font-dir"] ?? process.env.FIDELITY_FONT_DIR;
const fontCss = fontDir ? await fontCssFromDir(resolve(fontDir)) : undefined;

async function scoreRow(fixture: LoadedFixture, theme: Theme): Promise<RowResult> {
	const base = { id: fixture.id, title: fixture.title, area: fixture.area, theme, files: {} };
	try {
		const reference = renderOnly ? undefined : await readReference(refsDir, theme, fixture.id);
		const input = await fixtureToRenderInput(fixture, {
			theme,
			width: reference?.meta.width ?? DEFAULT_WIDTH,
		});
		const unfurled = reference?.meta.message?.embeds;
		if (input.kind === "message" && fixture.capture?.waitForEmbeds && unfurled)
			input.message.embeds = unfurled as NonNullable<typeof input.message.embeds>;
		const width = reference?.meta.width ?? DEFAULT_WIDTH;
		const png = await renderInputToPng(input, {
			deviceScaleFactor: reference?.meta.deviceScaleFactor ?? 1,
			viewportWidth: Math.max(width + 64, 480),
			...(fontCss ? { fontCss } : {}),
		});
		if (png.byteLength < 100) throw new Error("render produced an empty PNG");
		const dir = join(outDir, theme);
		const files: RowResult["files"] = { render: `${theme}/${fixture.id}.render.png` };
		await writeFile(join(dir, `${fixture.id}.render.png`), png);
		if (!reference) return { ...base, status: "no-reference", mismatch: null, files };
		const diff = diffPngs(png, reference.png);
		files.reference = `${theme}/${fixture.id}.reference.png`;
		files.diff = `${theme}/${fixture.id}.diff.png`;
		await writeFile(join(dir, `${fixture.id}.reference.png`), reference.png);
		await writeFile(join(dir, `${fixture.id}.diff.png`), diff.diffPng);
		return {
			...base,
			status: "measured",
			mismatch: diff.mismatch,
			sizeDelta: diff.sizeDelta,
			referenceSource: reference.meta.source,
			files,
		};
	} catch (err) {
		return { ...base, status: "error", mismatch: null, error: (err as Error).message };
	}
}

async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const results: R[] = new Array(items.length);
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(limit, items.length) }, async () => {
			while (next < items.length) {
				const i = next++;
				results[i] = await fn(items[i] as T);
			}
		}),
	);
	return results;
}

const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(2)}%`);

async function main(): Promise<number> {
	const fixtures = (await loadAll()).filter((f) => !args.filter || f.id.includes(args.filter));
	for (const theme of themes) await mkdir(join(outDir, theme), { recursive: true });
	const jobs = themes.flatMap((theme) => fixtures.map((fixture) => ({ fixture, theme })));
	const started = performance.now();
	const rows = await pool(jobs, CONCURRENCY, ({ fixture, theme }) => scoreRow(fixture, theme));
	const seconds = (performance.now() - started) / 1000;

	const medians: Record<string, number | null> = {};
	for (const theme of themes)
		medians[theme] = median(
			rows.filter((r) => r.theme === theme && r.mismatch !== null).map((r) => r.mismatch as number),
		);
	await writeFile(
		join(outDir, "results.json"),
		`${JSON.stringify({ refsDir: relative(REPO_ROOT, refsDir), medians, rows }, null, "\t")}\n`,
	);
	await writeFile(join(outDir, "report.html"), renderReportHtml(rows, medians));

	const errors = rows.filter((r) => r.status === "error");
	if (args.json) process.stdout.write(`${JSON.stringify({ medians, rows }, null, 2)}\n`);
	else {
		const out: string[] = [];
		if (!renderOnly) {
			out.push("row".padEnd(36) + themes.map((t) => t.padStart(10)).join(""));
			for (const f of fixtures)
				out.push(
					f.id.padEnd(36) +
						themes
							.map((t) => {
								const r = rows.find((x) => x.id === f.id && x.theme === t);
								return (r?.status === "error" ? "error" : pct(r?.mismatch ?? null)).padStart(10);
							})
							.join(""),
				);
			out.push("");
		}
		for (const theme of themes) {
			const themed = rows.filter((r) => r.theme === theme);
			const measured = themed.filter((r) => r.status === "measured").length;
			out.push(
				`${theme}: ${themed.length - errors.filter((e) => e.theme === theme).length}/${themed.length} rendered, ` +
					(renderOnly
						? "diffs skipped"
						: `${measured} measured, median mismatch ${pct(medians[theme] ?? null)}`),
			);
		}
		for (const e of errors) out.push(`error ${e.theme}/${e.id}: ${e.error}`);
		out.push(
			`${rows.length} renders in ${seconds.toFixed(1)}s → ${relative(process.cwd(), join(outDir, "report.html"))}`,
		);
		process.stdout.write(`${out.join("\n")}\n`);
	}

	if (args["update-scores"] && !renderOnly) {
		const scores: FidelityScores = {};
		for (const r of rows) if (r.status !== "error") (scores[r.id] ??= {})[r.theme] = r.mismatch;
		await mkdir(join(REPO_ROOT, "docs/fidelity"), { recursive: true });
		await writeFile(
			join(REPO_ROOT, "docs/fidelity/scores.json"),
			`${JSON.stringify(scores, null, "\t")}\n`,
		);
		await writeFile(
			join(REPO_ROOT, "docs/coverage.md"),
			await oxfmt(renderCoverageMarkdown(await loadFixtures(), scores), "coverage.md"),
		);
	}

	if (errors.length) return 1;
	const max = args["max-median"] === undefined ? undefined : Number(args["max-median"]) / 100;
	if (max !== undefined) {
		const unmeasured = Object.entries(medians).filter(([, m]) => m === null);
		if (unmeasured.length) {
			process.stderr.write(
				`--max-median: no measured rows for ${unmeasured.map(([t]) => t).join(", ")}\n`,
			);
			return 1;
		}
		if (Object.values(medians).some((m) => m !== null && m > max)) return 1;
	}
	return 0;
}

let code = 1;
try {
	code = await main();
} finally {
	await closeBrowser();
}
process.exit(code);
