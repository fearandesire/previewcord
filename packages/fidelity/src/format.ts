import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { REPO_ROOT } from "./fixture.js";

/** Formats generated text with the repo's oxfmt config so committed output is byte-stable. */
export async function oxfmt(content: string, fileName: string): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "previewcord-fmt-"));
	try {
		const path = join(dir, fileName);
		await writeFile(path, content);
		const result = Bun.spawnSync(["bunx", "oxfmt", path], { cwd: REPO_ROOT });
		if (result.exitCode !== 0) throw new Error(`oxfmt failed: ${result.stderr.toString()}`);
		return await readFile(path, "utf8");
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}
