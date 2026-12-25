import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { AttachmentOptions } from "./attachments.js";

export class InputError extends Error {
	constructor(
		readonly code: string,
		message: string,
	) {
		super(message);
		this.name = "InputError";
	}
}

export interface LoadedPayload {
	payload: unknown;
	/** Pass to render, renderParts or compare so `attachment://` finds files beside the payload. */
	attachments: AttachmentOptions;
}

const MODULE_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx"]);
const GIT_PREFIX = "git:";

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

async function readStdin(): Promise<string> {
	if (process.stdin.isTTY)
		throw new InputError(
			"NO_INPUT",
			"No input file given and stdin is a terminal. Pass a file or pipe JSON.",
		);
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
	return Buffer.concat(chunks).toString("utf8");
}

export function parseJson(text: string, source: string): unknown {
	try {
		return JSON.parse(text.replace(/^\uFEFF/, ""));
	} catch (error) {
		throw new InputError("INVALID_JSON", `${source} is not valid JSON: ${messageOf(error)}`);
	}
}

/** Runs the module at `path` and returns the payload it exports. `label` names it in errors. */
export type ModuleImporter = (path: string, label: string, exportName?: string) => Promise<unknown>;

export const importPayload: ModuleImporter = async (path, label, exportName = "default") => {
	let mod: Record<string, unknown>;
	try {
		mod = (await import(pathToFileURL(path).href)) as Record<string, unknown>;
	} catch (error) {
		const message = messageOf(error);
		const missing = /Cannot find module|ENOENT/.test(message) && !message.includes("imported from");
		throw new InputError(
			missing ? "INPUT_NOT_FOUND" : "MODULE_FAILED",
			`Could not import ${label}: ${message}`,
		);
	}
	if (!(exportName in mod))
		throw new InputError(
			"MISSING_EXPORT",
			`${label} has no export "${exportName}". Exports: ${Object.keys(mod).join(", ") || "none"}.`,
		);
	const value = mod[exportName];
	return typeof value === "function" ? await (value as () => unknown)() : value;
};

async function git(args: string[], env: Record<string, string> = {}): Promise<Buffer> {
	const { stdout } = await promisify(execFile)("git", args, {
		encoding: "buffer",
		maxBuffer: 256 * 1024 * 1024,
		env: { ...process.env, ...env },
	});
	return stdout;
}

/** `git:<rev>:<path>`; the first colon outside braces ends the rev, so `HEAD@{10:00}` works. */
const GIT_SPEC = /^((?:[^:{]|\{[^}]*\})+):(.+)$/s;

/** Whether a normalized repository path stays inside the repository. */
const isInside = (path: string): boolean => path !== ".." && !path.startsWith("../");

/** A payload at a commit, with the path from the repository root or from the working directory. */
async function loadFromGit(
	source: string,
	exportName: string | undefined,
	importModule: ModuleImporter,
): Promise<LoadedPayload> {
	const [, rev, written] = GIT_SPEC.exec(source.slice(GIT_PREFIX.length)) ?? [];
	if (!rev || !written)
		throw new InputError(
			"BAD_GIT_INPUT",
			`${source} is not git:<rev>:<path>, for example git:HEAD~1:panels/ticket.json.`,
		);
	const parse = (...args: string[]) =>
		git(["rev-parse", ...args]).then((out) => out.toString().trim());
	const root = await parse("--show-toplevel").catch(() => {
		throw new InputError("INPUT_NOT_FOUND", `${source}: not inside a git repository.`);
	});
	const prefix = await parse("--show-prefix");
	const commit = await parse("--verify", "--quiet", "--end-of-options", `${rev}^{commit}`).catch(
		() => {
			throw new InputError(
				"INPUT_NOT_FOUND",
				`${source}: no commit "${rev}" in this git repository.`,
			);
		},
	);
	const show = (path: string) =>
		isInside(path)
			? git(["cat-file", "blob", `${commit}:${path}`]).catch(() => undefined)
			: Promise.resolve(undefined);
	const fromHere = posix.join(prefix, written);
	const candidates = /^\.\.?\//.test(written) ? [fromHere] : [posix.normalize(written), fromHere];
	let path = "";
	let bytes: Buffer | undefined;
	for (const candidate of candidates) {
		path = candidate;
		bytes = await show(path);
		if (bytes) break;
	}
	if (!bytes) throw new InputError("INPUT_NOT_FOUND", `${written} is not a file at ${rev}.`);

	const attachmentsFrom = (name: string) => show(posix.join(posix.dirname(path), name));
	if (!MODULE_EXTENSIONS.has(extname(path)))
		return { payload: parseJson(bytes.toString("utf8"), source), attachments: { attachmentsFrom } };

	// A module imports its neighbours, so check out the whole commit, with today's node_modules.
	const checkout = await realpath(await mkdtemp(join(tmpdir(), "previewcord-")));
	try {
		const env = { GIT_INDEX_FILE: join(checkout, ".git-index") };
		await git(["-C", root, "read-tree", commit], env);
		await git(["-C", root, "checkout-index", "--all", `--prefix=${checkout}/`], env);
		for (let at = posix.dirname(path); ; at = posix.dirname(at)) {
			const modules = join(root, at, "node_modules");
			if (await readdir(modules).catch(() => undefined))
				await symlink(modules, join(checkout, at, "node_modules"), "junction").catch(
					() => undefined,
				);
			if (at === ".") break;
		}
		const payload = await importModule(join(checkout, path), source, exportName);
		// Paths in the module's `files` point into the checkout or the repository: both mean the commit.
		const allowPayloadPaths = async (name: string) => {
			const absolute = resolve(name);
			for (const base of [checkout, root]) {
				const inRepository = relative(base, absolute).split(sep).join("/");
				if (isInside(inRepository) && !isAbsolute(inRepository)) return show(inRepository);
			}
			return readFile(absolute).catch(() => undefined);
		};
		return { payload, attachments: { attachmentsFrom, allowPayloadPaths } };
	} finally {
		await rm(checkout, { recursive: true, force: true });
	}
}

/**
 * Load a payload from a `.json` file, a module (default export, or `exportName`; functions are
 * called), `git:<rev>:<path>` for either at a commit, or stdin ("-" or undefined).
 */
export async function loadPayload(
	source: string | undefined,
	exportName?: string,
	importModule: ModuleImporter = importPayload,
): Promise<LoadedPayload> {
	if (source === undefined || source === "-")
		return { payload: parseJson(await readStdin(), "stdin"), attachments: {} };
	if (source.startsWith(GIT_PREFIX)) return loadFromGit(source, exportName, importModule);
	const path = resolve(source);
	const attachmentsFrom = dirname(path);
	if (MODULE_EXTENSIONS.has(extname(path)))
		return {
			payload: await importModule(path, source, exportName),
			// A module already runs code, so the paths it names are as trusted as it is.
			attachments: { attachmentsFrom, allowPayloadPaths: true },
		};
	let text: string;
	try {
		text = await readFile(path, "utf8");
	} catch {
		throw new InputError("INPUT_NOT_FOUND", `Input file not found: ${path}`);
	}
	return { payload: parseJson(text, source), attachments: { attachmentsFrom } };
}
