/**
 * bun run fidelity:geometry -- --rival /path/to/discord-ui-mcp [options]
 *
 * Measures previewcord rectangles against the live-client rectangles recorded by discord-ui-mcp.
 * The rival checkout supplies fixtures and numbers at run time; neither is vendored or shipped.
 *
 *   --out <dir>       full JSON and previewcord PNGs (default .fidelity/geometry)
 *   --filter <text>   only case ids containing this text
 *   --write-docs      write docs/fidelity/geometry.md and geometry-mappings.md
 */
/* eslint-disable no-console -- a CLI writes to stdout on purpose */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageList } from "@previewcord/core";
import { loadCachedFontCss, renderModalToHtml } from "@previewcord/png";
import { closeBrowser, getBrowser } from "../../png/src/browser.js";
import { inlineEmoji, stillEmoji } from "../../png/src/emoji.js";
import { oxfmt } from "./format.js";
import {
	geometrySummary,
	loadRivalCases,
	mapExpectation,
	MEASURED_AT,
	MESSAGE_WIDTH,
	SENT_AT,
	rectangleError,
	rivalMessage,
	rivalModal,
	summarizeFixture,
	type FixtureGeometryResult,
	type GeometryRow,
	type GeometryTarget,
	type Rect,
	type SourceCase,
} from "./geometry.js";

const { values: args } = parseArgs({
	options: {
		rival: { type: "string" },
		out: { type: "string", default: ".fidelity/geometry" },
		filter: { type: "string" },
		"write-docs": { type: "boolean", default: false },
	},
});
if (!args.rival) throw new Error("--rival must point to a discord-ui-mcp checkout");
const rivalDir = resolve(args.rival);
const outDir = resolve(args.out ?? ".fidelity/geometry");
const { commit, cases: allCases } = await loadRivalCases(rivalDir);
const cases = allCases.filter((c) => !args.filter || c.id.includes(args.filter));
if (cases.length === 0) throw new Error("no geometry cases matched");

const cachedFontCss = await loadCachedFontCss();
if (!cachedFontCss) throw new Error("Discord fonts are not cached; run `previewcord fonts` first");
const fontCss: string = cachedFontCss;
const PRELOAD_LINKS = /^(?:<link rel="preload" as="image"[^>]*>)+/;

function documentFor(markup: string): string {
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { display: inline-block; max-width: 100%; }
${fontCss.replace(/<\/style/gi, "<\\/style")}
</style></head><body><div id="root">${markup}</div></body></html>`;
}

async function messageHtml(sourceCase: SourceCase): Promise<string> {
	const { data, grouped } = await rivalMessage(rivalDir, sourceCase);
	const previous = {
		author: data.author!,
		...(data.flags === undefined ? {} : { flags: data.flags }),
		theme: "dark",
		width: MESSAGE_WIDTH,
		timestamp: SENT_AT,
		now: MEASURED_AT,
		timeZone: "UTC",
	} as const;
	const markup = renderToStaticMarkup(
		React.createElement(MessageList, { messages: grouped ? [previous, data] : [data] }),
	).replace(PRELOAD_LINKS, "");
	return documentFor(await inlineEmoji(markup));
}

async function caseHtml(sourceCase: SourceCase): Promise<string> {
	return sourceCase.kind === "message"
		? messageHtml(sourceCase)
		: renderModalToHtml(await rivalModal(rivalDir, sourceCase), { fontCss });
}

async function inlineRemoteImages(
	html: string,
): Promise<{ html: string; fetched: number; failures: string[] }> {
	const matches = [...html.matchAll(/(<img\b[^>]*?\ssrc=")(https:\/\/[^"]+)(")/g)];
	const urls = [
		...new Set(
			matches
				.map((match) => match[2]!)
				.filter((url) => {
					const host = new URL(url).hostname;
					return (
						host === "picsum.photos" ||
						host === "cdn.discordapp.com" ||
						host === "media.discordapp.net"
					);
				}),
		),
	];
	const replacements = new Map<string, string>();
	const failures: string[] = [];
	for (const url of urls) {
		try {
			const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const type =
				response.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream";
			const bytes = Buffer.from(await response.arrayBuffer());
			replacements.set(url, `data:${type};base64,${bytes.toString("base64")}`);
		} catch (error) {
			failures.push(`${url}: ${(error as Error).message}`);
		}
	}
	const inlined = html.replace(
		/(<img\b[^>]*?\ssrc=")(https:\/\/[^"]+)(")/g,
		(all, before: string, url: string, after: string) =>
			replacements.has(url) ? `${before}${replacements.get(url)}${after}` : all,
	);
	return { html: inlined, fetched: replacements.size, failures };
}

function mappingText(target: GeometryTarget | undefined): string {
	if (!target) return "–";
	if (target.root) return `${target.root} rectangle root`;
	const base = target.path ? `[data-dp-path="${target.path}"]` : "";
	const descendant = target.selector ? ` ${target.selector}` : "";
	const index = target.index === undefined ? "" : ` [${target.index}]`;
	const text = target.text === undefined ? "" : ` with exact text ${JSON.stringify(target.text)}`;
	const parent = target.parent ? `, parent ×${target.parent}` : "";
	return `${base}${descendant}${index}${text}${parent}`;
}

function fmt(value: number | null | undefined): string {
	return value === null || value === undefined ? "–" : value.toFixed(2);
}

function rect(value: Rect | undefined): string {
	return value ? `[${value.map((n) => n.toFixed(2)).join(", ")}]` : "–";
}

function reportMarkdown(
	results: FixtureGeometryResult[],
	summary: ReturnType<typeof geometrySummary>,
): string {
	const lines = [
		"# Geometry results",
		"",
		`Source: jamie5w/discord-ui-mcp at \`${commit}\`. Its expected rectangles were measured from the live Discord web client; this is not previewcord's own capture.`,
		"",
		"Conditions: Ash theme and 1264 px message list, en-GB, UTC, gg sans. This run matched the width, UTC clock and cached gg sans/gg mono fonts. previewcord does not support Ash or en-GB, so it rendered Dark with its en-US timestamp formatting. Modal upload hints are 10 MB in previewcord rather than the source's 20 MB. Rectangle error is the largest absolute difference among x, y, width and height; the bar is 0.55 px.",
		"",
		`| Cases | Rectangles compared | Passed | Failed over 0.55 px | Excluded | Missing targets | Worst error px | Median error px |`,
		`| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
		`| ${summary.fixtures} | ${summary.compared} | ${summary.passed} | ${summary.failed} | ${summary.excluded} | ${summary.missing} | ${fmt(summary.worst)} | ${fmt(summary.median)} |`,
		"",
		"## Per fixture",
		"",
		"| Fixture | Kind | Compared | Excluded | Missing | Failed | Worst error px | Median error px |",
		"| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
		...results.map(
			(result) =>
				`| ${result.id} | ${result.kind} | ${result.compared} | ${result.excluded} | ${result.missing} | ${result.failed} | ${fmt(result.worst)} | ${fmt(result.median)} |`,
		),
		"",
		"## Rows over the 0.55 px bar",
		"",
		"| Fixture | Source row | Error px | Δx | Δy | Δwidth | Δheight | Expected | Actual |",
		"| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |",
	];
	for (const result of results) {
		for (const row of result.rows.filter((candidate) => candidate.pass === false)) {
			lines.push(
				`| ${result.id} | \`${row.selector}[${row.index}]\` | ${fmt(row.error)} | ${fmt(row.diffs?.[0])} | ${fmt(row.diffs?.[1])} | ${fmt(row.diffs?.[2])} | ${fmt(row.diffs?.[3])} | \`${rect(row.expected)}\` | \`${rect(row.actual)}\` |`,
			);
		}
	}
	lines.push(
		"",
		"## Missing mapped targets",
		"",
		"| Fixture | Source row | Target |",
		"| --- | --- | --- |",
	);
	for (const result of results) {
		for (const row of result.rows.filter(
			(candidate) => !candidate.excluded && candidate.error === undefined,
		)) {
			lines.push(
				`| ${result.id} | \`${row.selector}[${row.index}]\` | ${mappingText(row.target)} |`,
			);
		}
	}
	return `${lines.join("\n")}\n`;
}

function mappingsMarkdown(results: FixtureGeometryResult[]): string {
	const lines = [
		"# Geometry selector mappings",
		"",
		"Every measured or explicitly excluded source row in the 37 eligible cases and its previewcord target. The two wholly excluded gallery fixtures are documented in `docs/fidelity.md`. `parent` selects the semantic container around a payload node. Exact-text descendant selection is used only where previewcord has no finer `data-dp-path` attribute. Exclusions are not counted as measurements.",
		"",
		"| Fixture | Source row | previewcord target | Mapping / exclusion |",
		"| --- | --- | --- | --- |",
	];
	for (const result of results) {
		for (const row of result.rows) {
			lines.push(
				`| ${result.id} | \`${row.selector}[${row.index}]\` | ${row.excluded ? "–" : mappingText(row.target)} | ${row.excluded ?? row.mapping ?? ""} |`,
			);
		}
	}
	return `${lines.join("\n")}\n`;
}

const browser = await getBrowser();
const results: FixtureGeometryResult[] = [];
const assetFailures: Record<string, string[]> = {};
try {
	for (const sourceCase of cases) {
		const input =
			sourceCase.kind === "message"
				? (await rivalMessage(rivalDir, sourceCase)).data
				: (await rivalModal(rivalDir, sourceCase)).modal;
		const rawHtml = await caseHtml(sourceCase);
		const inlined = await inlineRemoteImages(rawHtml);
		if (inlined.failures.length) assetFailures[sourceCase.id] = inlined.failures;
		const page = await browser.newPage({
			deviceScaleFactor: 1,
			viewport: { width: sourceCase.kind === "message" ? MESSAGE_WIDTH : 480, height: 900 },
		});
		try {
			await page.setContent(stillEmoji(inlined.html), { waitUntil: "domcontentloaded" });
			const decodeFailures = await page.evaluate(async () => {
				await document.fonts.ready;
				await Promise.all(
					Array.from(document.images, (image) => image.decode().catch(() => undefined)),
				);
				return Array.from(document.images)
					.filter((image) => !image.complete || image.naturalWidth === 0)
					.map(
						(image) => `${image.alt || "image"}: ${(image.currentSrc || image.src).slice(0, 160)}`,
					);
			});
			if (decodeFailures.length)
				assetFailures[sourceCase.id] = [
					...(assetFailures[sourceCase.id] ?? []),
					...decodeFailures.map((failure) => `decode failed: ${failure}`),
				];
			const targets: GeometryRow[] = [
				...(sourceCase.li || sourceCase.box
					? [
							{
								selector: sourceCase.kind === "message" ? "<li>" : ".modal",
								index: 0,
								expected: [0, 0, ...(sourceCase.li ?? sourceCase.box)!] as Rect,
								target: { root: sourceCase.kind } as GeometryTarget,
								mapping: `${sourceCase.kind} outer rectangle`,
							},
						]
					: []),
				...sourceCase.expect.map(([selector, index, expected]) => {
					const mapping = mapExpectation(sourceCase.kind, input, selector, index);
					return {
						selector,
						index,
						expected,
						...("excluded" in mapping
							? { excluded: mapping.excluded }
							: { target: mapping.target, mapping: mapping.note }),
					};
				}),
			];
			const baseSelector = sourceCase.kind === "message" ? "#root > div > div" : "[role=dialog]";
			const measured = await page.evaluate(
				({
					baseSelector: rootSelector,
					targets: rowsToMeasure,
				}: {
					baseSelector: string;
					targets: GeometryRow[];
				}) => {
					const candidates = Array.from(document.querySelectorAll(rootSelector));
					const base = candidates[candidates.length - 1];
					if (!base) return rowsToMeasure.map(() => null);
					const baseRect = base.getBoundingClientRect();
					return rowsToMeasure.map(({ target }) => {
						if (!target) return null;
						if (target.root) return [0, 0, baseRect.width, baseRect.height];
						const anchor = `[data-dp-path="${target.path}"]`;
						let elements = Array.from(
							base.querySelectorAll(`${anchor}${target.selector ? ` ${target.selector}` : ""}`),
						);
						if (target.text !== undefined) {
							elements = elements.filter(
								(element) => element.textContent?.replace(/\s+/g, " ").trim() === target.text,
							);
						}
						const index = target.index ?? 0;
						let element: Element | undefined =
							elements[index < 0 ? elements.length + index : index];
						for (let i = 0; element && i < (target.parent ?? 0); i++)
							element = element.parentElement ?? undefined;
						if (!element) return null;
						const bounds = element.getBoundingClientRect();
						return [bounds.x - baseRect.x, bounds.y - baseRect.y, bounds.width, bounds.height];
					});
				},
				{ baseSelector, targets },
			);
			const rows: GeometryRow[] = targets.map((row, i) => {
				const actual = measured[i] as Rect | null;
				if (!actual || row.excluded !== undefined) return row;
				const comparison = rectangleError(actual, row.expected);
				return { ...row, actual, ...comparison } as GeometryRow;
			});
			const result = summarizeFixture(sourceCase.id, sourceCase.kind, rows);
			results.push(result);
			await mkdir(join(outDir, "renders"), { recursive: true });
			await page
				.locator(baseSelector)
				.last()
				.screenshot({
					path: join(outDir, "renders", `${sourceCase.id}.previewcord.png`),
					type: "png",
				});
			console.log(
				`${sourceCase.id}: ${result.compared} compared, ${result.failed} failed, worst ${fmt(result.worst)} px, median ${fmt(result.median)} px`,
			);
		} finally {
			await page.close();
		}
	}
} finally {
	await closeBrowser();
}

const summary = geometrySummary(results);
await mkdir(outDir, { recursive: true });
await writeFile(
	join(outDir, "results.json"),
	`${JSON.stringify({ source: { repository: "jamie5w/discord-ui-mcp", commit }, conditions: { sourceTheme: "Ash", renderedTheme: "dark", width: MESSAGE_WIDTH, sourceLocale: "en-GB", renderedLocale: "en-US", timeZone: "UTC", fonts: "cached gg sans and gg mono", modalUploadHint: "10 MB (source: 20 MB)" }, summary, assetFailures, fixtures: results }, null, "\t")}\n`,
);
const report = reportMarkdown(results, summary);
const mappings = mappingsMarkdown(results);
await writeFile(join(outDir, "report.md"), report);
await writeFile(join(outDir, "mappings.md"), mappings);
if (args["write-docs"]) {
	await mkdir("docs/fidelity", { recursive: true });
	await writeFile("docs/fidelity/geometry.md", await oxfmt(report, "geometry.md"));
	await writeFile(
		"docs/fidelity/geometry-mappings.md",
		await oxfmt(mappings, "geometry-mappings.md"),
	);
}
console.log(
	`${summary.fixtures} cases; ${summary.compared} rectangles compared; ${summary.failed} failed; worst ${fmt(summary.worst)} px; median ${fmt(summary.median)} px`,
);
