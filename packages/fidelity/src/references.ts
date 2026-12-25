import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { FIXTURE_DIR } from "./fixture.js";

export const DEFAULT_REFS_DIR = join(FIXTURE_DIR, "references");
export type Theme = "dark" | "light";

/** Sidecar written next to every reference capture (`<refs>/<theme>/<id>.json`). */
export interface ReferenceMeta {
	id: string;
	theme: Theme;
	/** CSS width of the captured element; the render uses the same message width. */
	width: number;
	deviceScaleFactor: number;
	/** `discord-web` for real client captures; `stub` for pipeline tests. */
	source: "discord-web" | "stub";
	capturedAt: string;
	/** Discord web build the capture came from, when known. */
	clientBuild?: string;
	/** The message object Discord returned (unfurled embeds, attachments), for message rows. */
	message?: { embeds?: unknown[] } & Record<string, unknown>;
}

export interface Reference {
	png: Buffer;
	meta: ReferenceMeta;
}

export function referencePaths(refsDir: string, theme: Theme, id: string) {
	return {
		png: join(refsDir, theme, `${id}.png`),
		meta: join(refsDir, theme, `${id}.json`),
	};
}

export async function readReference(
	refsDir: string,
	theme: Theme,
	id: string,
): Promise<Reference | undefined> {
	const paths = referencePaths(refsDir, theme, id);
	let png: Buffer;
	let meta: string;
	try {
		[png, meta] = await Promise.all([readFile(paths.png), readFile(paths.meta, "utf8")]);
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
		throw err;
	}
	const parsed = JSON.parse(meta) as Partial<ReferenceMeta>;
	if (typeof parsed.width !== "number" || parsed.theme !== theme || parsed.id !== id)
		throw new Error(
			`${paths.meta}: sidecar must have id "${id}", theme "${theme}" and a numeric width`,
		);
	return { png, meta: parsed as ReferenceMeta };
}
