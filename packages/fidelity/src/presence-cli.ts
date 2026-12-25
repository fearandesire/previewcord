/**
 * bun run presence [options]
 *
 * Renders every coverage row and corpus UI and checks that each payload node has a visible element
 * with its `data-dp-path`, text, media and emoji (docs/dp-path.md). Known gaps are recorded
 * in packages/fidelity/presence-gaps.json; a new gap fails, and so does a recorded gap that is fixed.
 *
 *   --update          rewrite presence-gaps.json from this run
 *   --filter <text>   only fixtures whose id contains <text>
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { loadAll, REPO_ROOT } from "./fixture.js";
import { oxfmt } from "./format.js";
import { checkPresence, compareGaps, expectedNodes, type Gaps, preparePage } from "./presence.js";
import { renderInputToHtml } from "./render.js";
import { fixtureToRenderInput } from "./toRender.js";

const GAPS_FILE = join(REPO_ROOT, "packages/fidelity/presence-gaps.json");
const SHOWN = 40;

const { values: args } = parseArgs({
	options: { update: { type: "boolean", default: false }, filter: { type: "string" } },
});
if (args.update && args.filter) throw new Error("--update rewrites every row, so drop --filter");

const fixtures = (await loadAll()).filter((f) => !args.filter || f.id.includes(args.filter));
if (fixtures.length === 0) throw new Error("no fixtures matched");
const recorded = await readFile(GAPS_FILE, "utf8")
	.then((text) => JSON.parse(text) as Gaps)
	.catch((err: NodeJS.ErrnoException) => {
		if (err.code === "ENOENT") return {};
		throw err;
	});
const ids = new Set(fixtures.map((f) => f.id));
const known = args.filter
	? Object.fromEntries(Object.entries(recorded).filter(([id]) => ids.has(id)))
	: recorded;

const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const found: Gaps = {};
let nodeCount = 0;
let clean = 0;
try {
	const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
	await preparePage(page);
	for (const fixture of fixtures) {
		const nodes = expectedNodes(fixture);
		nodeCount += nodes.length;
		const input = await fixtureToRenderInput(fixture, { theme: "dark", width: 800 });
		const problems = await checkPresence(page, renderInputToHtml(input), nodes);
		if (problems.length) found[fixture.id] = problems;
		else clean++;
	}
} finally {
	await browser.close();
}

const gapNodes = Object.values(found).reduce(
	(sum, problems) => sum + new Set(problems.map((p) => p.slice(0, p.lastIndexOf(": ")))).size,
	0,
);
const { added, fixed } = compareGaps(found, known);
process.stdout.write(
	`${fixtures.length} fixtures, ${nodeCount} nodes: ${nodeCount - gapNodes} drawn, ${gapNodes} with gaps; ${clean} fixtures complete\n`,
);
if (args.update) {
	const json = JSON.stringify(found);
	await writeFile(GAPS_FILE, await oxfmt(json, "presence-gaps.json"));
	process.stdout.write(`recorded ${added.length} new and dropped ${fixed.length} fixed gaps\n`);
} else if (added.length || fixed.length) {
	const list = (title: string, lines: string[]) =>
		lines.length
			? `${title}\n${lines
					.slice(0, SHOWN)
					.map((l) => `  ${l}`)
					.join("\n")}${lines.length > SHOWN ? `\n  and ${lines.length - SHOWN} more` : ""}\n`
			: "";
	process.stderr.write(
		list(`${added.length} new gaps: the preview dropped these nodes`, added) +
			list(
				`${fixed.length} recorded gaps are fixed: run \`bun run presence --update\` and commit the file`,
				fixed,
			),
	);
	process.exit(1);
}
