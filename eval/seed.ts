/** Create one empty work directory per task (plus seed files) for an eval run: bun eval/seed.ts <runDir> */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ALL_TASKS } from "./briefs.ts";

const runDir = resolve(process.argv[2] ?? "eval-run");
for (const task of ALL_TASKS) {
	const directory = join(runDir, task.id);
	mkdirSync(directory, { recursive: true });
	for (const [name, content] of Object.entries(task.seed ?? {}))
		writeFileSync(join(directory, name), content);
	for (const [name, source] of Object.entries(task.copy ?? {})) {
		mkdirSync(dirname(join(directory, name)), { recursive: true });
		copyFileSync(join(import.meta.dir, "..", source), join(directory, name));
	}
	writeFileSync(
		join(directory, "TASK.md"),
		`${task.brief}\n\nDeliverable: ${task.file} in this directory, plus a PNG preview of it.\n`,
	);
}
