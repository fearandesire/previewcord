/**
 * Held-out benchmark harness: two arms on the same briefs and model.
 *   bun --conditions=@previewcord/source eval/benchmark.ts seed <runDir> --arm no-tool|previewcord [--briefs a,b]
 *   bun --conditions=@previewcord/source eval/benchmark.ts score <runDir> [--json]
 *   bun --conditions=@previewcord/source eval/benchmark.ts table <resultsDir>
 *
 * `seed` prepares one isolated work directory per held-out brief, with a TASK.md for the arm.
 * Any coding agent (a fresh subagent, opencode, etc.) runs in each directory it is given.
 * `score` judges each delivered payload with the local previewcord validator (the same 141
 * rules as `previewcord validate`) plus the brief's checks; payloads are never posted to Discord.
 * `table` reads run.json files with a `benchmark` block and prints the comparison as Markdown.
 */
/* eslint-disable no-console -- prints the seed, score and table output */
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { HELDOUT_TASKS } from "./briefs.ts";
import { scoreTask } from "./score.ts";

const root = resolve(import.meta.dir, "..");
const skillPath = join(root, "skills", "previewcord", "SKILL.md");

const flag = (args: string[], name: string): string | undefined => {
	const index = args.indexOf(name);
	return index === -1 ? undefined : args[index + 1];
};

const selected = (args: string[]) => {
	const ids = flag(args, "--briefs")?.split(",").filter(Boolean);
	return ids ? HELDOUT_TASKS.filter((task) => ids.includes(task.id)) : HELDOUT_TASKS;
};

function seed(runDir: string, args: string[]) {
	const arm = flag(args, "--arm");
	if (arm !== "no-tool" && arm !== "previewcord") {
		throw new Error("seed needs --arm no-tool or --arm previewcord");
	}
	const tasks = selected(args);
	mkdirSync(runDir, { recursive: true });
	if (arm === "previewcord") copyFileSync(skillPath, join(runDir, "SKILL.md"));
	for (const task of tasks) {
		const directory = join(runDir, task.id);
		mkdirSync(directory, { recursive: true });
		for (const [name, content] of Object.entries(task.seed ?? {}))
			writeFileSync(join(directory, name), content);
		for (const [name, source] of Object.entries(task.copy ?? {})) {
			mkdirSync(dirname(join(directory, name)), { recursive: true });
			copyFileSync(join(root, source), join(directory, name));
		}
		const armNote =
			arm === "previewcord"
				? "Use the previewcord CLI (`previewcord` on PATH) and its skill at ../SKILL.md to validate and preview your payload. Work only in this directory, and do not read the previewcord repository or its eval folder."
				: "Do not use previewcord (CLI, skill, library or docs) and do not read the previewcord repository or its eval folder; write the payload from your own knowledge of the Discord API. Work only in this directory.";
		writeFileSync(
			join(directory, "TASK.md"),
			`${task.brief}\n\nDeliverable: ${task.file} in this directory.\n\n${armNote}\n`,
		);
	}
	console.log(`${arm}: ${tasks.length} briefs seeded in ${runDir}`);
}

async function score(runDir: string, args: string[]) {
	const tasks = HELDOUT_TASKS.filter((task) => existsSync(join(runDir, task.id)));
	const rows = [];
	for (const task of tasks) {
		const result = await scoreTask(task.id, join(runDir, task.id), false);
		rows.push({
			id: task.id,
			validatorOk: result.valid,
			checksOk: result.success && result.valid,
			passed: result.success,
			rendered: result.png,
			issues: result.issues ?? [],
			unmet: result.unmet,
			error: result.error,
		});
	}
	const summary = {
		briefs: rows.length,
		validatorClean: rows.filter((r) => r.validatorOk).length,
		checksMet: rows.filter((r) => r.unmet.length === 0 && r.error === undefined).length,
		passed: rows.filter((r) => r.passed).length,
		rendered: rows.filter((r) => r.rendered).length,
	};
	if (args.includes("--json")) {
		console.log(JSON.stringify({ summary, tasks: rows }, null, 2));
		return;
	}
	for (const row of rows) {
		const detail = row.error ?? [...row.issues, ...row.unmet.map((u) => `unmet: ${u}`)].join("; ");
		const mark = row.passed ? "PASS" : row.validatorOk ? "CHECKS" : "INVALID";
		console.log(`${mark.padEnd(7)} ${row.id.padEnd(22)} ${row.rendered ? "png" : "   "} ${detail}`);
	}
	console.log(
		`${summary.passed}/${summary.briefs} passed (validator clean ${summary.validatorClean}/${summary.briefs}, brief checks ${summary.checksMet}/${summary.briefs}, png ${summary.rendered}/${summary.briefs})`,
	);
}

interface BenchmarkRun {
	model: string;
	arm: string;
	checksMet: string;
	validatorClean: string;
	firstTrySuccess: string;
	pngRendered?: string;
	cost?: string;
	benchmark?: boolean;
}

function table(resultsDir: string) {
	const runs: Array<BenchmarkRun & { folder: string }> = [];
	for (const name of readdirSync(resultsDir).sort()) {
		const path = join(resultsDir, name, "run.json");
		if (!existsSync(path)) continue;
		const run = JSON.parse(readFileSync(path, "utf8")) as BenchmarkRun;
		if (run.benchmark) runs.push({ folder: name, ...run });
	}
	const arms = ["no-tool", "previewcord"];
	const models = [...new Set(runs.map((run) => run.model))];
	console.log(
		"| Model | Arm | Brief checks met | Validator clean | Passed | PNG rendered | Cost |",
	);
	console.log("| --- | --- | --- | --- | --- | --- | --- |");
	for (const model of models) {
		for (const arm of arms) {
			const run = runs.find((r) => r.model === model && r.arm === arm);
			if (!run) continue;
			console.log(
				`| ${model} | ${arm} | ${run.checksMet} | ${run.validatorClean} | ${run.firstTrySuccess} | ${run.pngRendered ?? "—"} | ${run.cost ?? "—"} |`,
			);
		}
	}
}

const [command, directory, ...args] = process.argv.slice(2);
if (command === "seed") seed(resolve(directory ?? ""), args);
else if (command === "score") await score(resolve(directory ?? ""), args);
else if (command === "table") table(resolve(directory ?? ""));
else {
	console.error(
		"Usage: benchmark.ts seed <runDir> --arm no-tool|previewcord | score <runDir> | table <resultsDir>",
	);
	process.exitCode = 2;
}
