/**
 * bun run coverage           # regenerate docs/coverage.md
 * bun run coverage --check   # exit 1 if fixtures are invalid, a required key is uncovered,
 *                            # or docs/coverage.md is stale
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { checkCoverage, type FidelityScores, renderCoverageMarkdown } from "./coverage.js";
import { loadFixtures, REPO_ROOT } from "./fixture.js";
import { oxfmt } from "./format.js";

const OUT = join(REPO_ROOT, "docs/coverage.md");
const SCORES = join(REPO_ROOT, "docs/fidelity/scores.json");

const check = process.argv.includes("--check");
const fixtures = await loadFixtures();
const report = checkCoverage(fixtures);
const scores = await readFile(SCORES, "utf8")
	.then((t) => JSON.parse(t) as FidelityScores)
	.catch(() => undefined);
const markdown = await oxfmt(renderCoverageMarkdown(fixtures, scores), "coverage.md");
const problems = [
	...report.missing.map((k) => `uncovered required key: ${k}`),
	...report.unknown.map((k) => `unknown coverage key (typo, or add it to CONTRACT): ${k}`),
];
const stale = (await readFile(OUT, "utf8").catch(() => "")) !== markdown;
if (check) {
	if (stale) problems.push("docs/coverage.md is stale: run `bun run coverage`");
} else if (stale) {
	await writeFile(OUT, markdown);
	process.stdout.write("wrote docs/coverage.md\n");
}
process.stdout.write(
	`${fixtures.length} fixtures, ${report.covered.size} keys covered, ${report.missing.length} missing\n`,
);
if (problems.length) {
	process.stderr.write(`${problems.join("\n")}\n`);
	process.exit(1);
}
