/**
 * Score eval deliverables.
 *   bun --conditions=@previewcord/source eval/score.ts <runDir>     # runDir/<task-id>/ per task
 * A task succeeds when its deliverable loads, the local previewcord validator reports no errors,
 * the brief's checks pass, and the agent rendered a PNG preview in the same directory.
 */
/* eslint-disable no-console -- prints the score table */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { normalize, validate } from "previewcord";
import { ALL_TASKS } from "./briefs.ts";

export interface Score {
	task: string;
	success: boolean;
	valid: boolean;
	unmet: string[];
	png: boolean;
	error?: string;
	issues?: string[];
}

export async function scoreTask(
	taskId: string,
	directory: string,
	requirePng = true,
): Promise<Score> {
	const task = ALL_TASKS.find((t) => t.id === taskId);
	if (!task) throw new Error(`Unknown task ${taskId}`);
	const path = join(directory, task.file);
	const png = readdirSync(directory).some((name) => name.endsWith(".png"));
	try {
		if (!existsSync(path)) throw new Error(`missing ${task.file}`);
		const input = task.file.endsWith(".json")
			? JSON.parse(readFileSync(path, "utf8"))
			: (await import(pathToFileURL(resolve(path)).href)).default;
		const value = typeof input === "function" ? await input() : input;
		const normalized = normalize(value);
		const validation = validate(value);
		const unmet = [
			...task.check(normalized.payload, normalized.kind),
			...(requirePng ? (task.checkDir?.(directory) ?? []) : []),
		];
		return {
			task: taskId,
			valid: validation.ok,
			unmet,
			png,
			success: validation.ok && unmet.length === 0 && (png || !requirePng),
			issues: validation.issues
				.filter((i) => i.severity === "error")
				.map((i) => `${i.path} ${i.code}`),
		};
	} catch (error) {
		return {
			task: taskId,
			success: false,
			valid: false,
			unmet: [],
			png,
			error: (error as Error).message,
		};
	}
}

if (import.meta.main) {
	const runDir = resolve(process.argv[2] ?? "");
	const requirePng = !process.argv.includes("--no-png");
	const scores: Score[] = [];
	for (const task of ALL_TASKS) {
		const directory = join(runDir, task.id);
		if (!existsSync(directory)) continue;
		scores.push(await scoreTask(task.id, directory, requirePng));
	}
	for (const s of scores)
		console.log(
			`${s.success ? "PASS" : "FAIL"}  ${s.task.padEnd(26)} ${s.error ?? [...(s.issues ?? []), ...s.unmet].join("; ")}`,
		);
	const passed = scores.filter((s) => s.success).length;
	console.log(`${passed}/${scores.length} tasks succeeded`);
	if (process.argv.includes("--all")) {
		// A recorded run lists the tasks it failed, so its score stays on record without failing CI.
		const run = join(runDir, "run.json");
		const known: string[] = existsSync(run)
			? (JSON.parse(readFileSync(run, "utf8")).failed ?? [])
			: [];
		const failed = scores.filter((s) => !s.success).map((s) => s.task);
		if (scores.length === 0 || failed.sort().join() !== known.sort().join()) process.exitCode = 1;
	}
}
