import { readFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import type { Normalized } from "@previewcord/builders";
import { isTextFile, type DraftFile } from "@previewcord/core";

/** A file the bot uploads with the message: a local path, bytes, or an already hosted URL. */
export type AttachmentInput =
	| string
	| { name: string; data: Uint8Array }
	| { name: string; url: string };

/** Reads an `attachment://` name that no explicit file supplies; undefined when it does not exist. */
export type AttachmentReader = (name: string) => Promise<Uint8Array | undefined>;

/** A file for the renderer, with its size in bytes when the bytes are known. */
export interface UploadedFile extends DraftFile {
	size?: number;
}

export interface AttachmentOptions {
	/** Files uploaded with the message. A path is read from disk and named by its basename. */
	files?: AttachmentInput[];
	/** Where to look for referenced files that `files` does not supply: a directory, or a reader. */
	attachmentsFrom?: string | AttachmentReader;
	/**
	 * Read local paths named inside the payload's own `files` (discord.js reply options), from disk
	 * or with a reader. Off by default, because a payload may be untrusted.
	 */
	allowPayloadPaths?: boolean | AttachmentReader;
}

export class AttachmentReadError extends Error {
	readonly code = "ATTACHMENT_NOT_FOUND";
}

const PREFIX = "attachment://";
// The formats the docs allow for uploaded images (reference.mdx L522).
const IMAGE_TYPES: Record<string, string> = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
};

/** The client previews the start of a text file; the rest of a large one stays out of the HTML. */
const TEXT_PREVIEW_BYTES = 64 * 1024;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
	value !== null && typeof value === "object" && !Array.isArray(value);

/** Every `attachment://` name in the payload, plus the filenames its `attachments` declares. */
function wantedNames(payload: Json): Set<string> {
	const names = new Set<string>();
	const walk = (value: unknown): void => {
		if (typeof value === "string") {
			if (value.startsWith(PREFIX)) names.add(value.slice(PREFIX.length));
		} else if (Array.isArray(value)) value.forEach(walk);
		else if (isObject(value)) Object.values(value).forEach(walk);
	};
	walk(payload.embeds);
	walk(payload.components);
	if (Array.isArray(payload.attachments))
		for (const entry of payload.attachments)
			if (isObject(entry) && typeof entry.filename === "string") names.add(entry.filename);
	return names;
}

/** Only a plain filename may be looked up, so a payload cannot reach outside the directory. */
const isPlainName = (name: string): boolean =>
	name !== "" && name !== "." && name !== ".." && !name.includes("/") && !name.includes("\\");

function draft(name: string, data: Uint8Array): UploadedFile {
	const type = IMAGE_TYPES[extname(name).toLowerCase()] ?? (isTextFile(name) && "text/plain");
	const shown = type === "text/plain" ? data.subarray(0, TEXT_PREVIEW_BYTES) : data;
	return {
		name,
		// Only images and text are drawn; other files show as a name and size, so their bytes stay out.
		url: type ? `data:${type};base64,${Buffer.from(shown).toString("base64")}` : `${PREFIX}${name}`,
		size: data.byteLength,
	};
}

async function readPath(path: string, name = basename(path)): Promise<UploadedFile> {
	try {
		return draft(name, await readFile(path));
	} catch {
		throw new AttachmentReadError(`Attachment file not found: ${resolve(path)}`);
	}
}

/** One entry of the payload's own `files`: `{ name, url }` or a discord.js file, already as JSON. */
async function payloadFile(
	entry: unknown,
	paths: AttachmentOptions["allowPayloadPaths"],
	notes: string[],
): Promise<UploadedFile | undefined> {
	if (isObject(entry) && typeof entry.name === "string" && typeof entry.url === "string")
		return entry as unknown as UploadedFile;
	const source = isObject(entry) ? entry.attachment : entry;
	const given = isObject(entry) && typeof entry.name === "string" ? entry.name : undefined;
	if (isObject(source) && source.type === "Buffer" && Array.isArray(source.data))
		return draft(given ?? "file.jpg", Uint8Array.from(source.data as number[]));
	if (typeof source !== "string") {
		notes.push("Ignored an entry in files that is not a path, URL, Buffer or AttachmentBuilder.");
		return undefined;
	}
	const name = given ?? basename(source.split(/[?#]/)[0]!);
	if (/^(https?|data):/i.test(source)) return { name, url: source };
	if (!paths) {
		notes.push(`Did not read ${source}, a local path inside the payload; pass it as a file.`);
		return undefined;
	}
	if (paths === true) return readPath(source, name);
	const data = await paths(source);
	if (data) return draft(name, data);
	notes.push(`No file for ${source}, named in the payload's files.`);
	return undefined;
}

export interface ResolvedAttachments {
	/** Names Discord would receive as uploads. */
	names: string[];
	/** Referenced or declared names with no file. */
	missing: string[];
	files: UploadedFile[];
	notes: string[];
}

/** Match a payload's `attachment://` references to files; the renderer draws a placeholder for the missing ones. */
export async function resolveAttachments(
	normalized: Normalized,
	options: AttachmentOptions = {},
): Promise<ResolvedAttachments> {
	const notes: string[] = [];
	const files = new Map<string, UploadedFile>();
	if (normalized.kind === "modal") return { names: [], missing: [], files: [], notes };

	for (const entry of (normalized.message.files ?? []) as unknown[]) {
		const file = await payloadFile(entry, options.allowPayloadPaths, notes);
		if (file) files.set(file.name, file);
	}
	for (const entry of options.files ?? []) {
		const file =
			typeof entry === "string"
				? await readPath(entry)
				: "data" in entry
					? draft(entry.name, entry.data)
					: entry;
		files.set(file.name, file);
	}

	const from = options.attachmentsFrom;
	const read: AttachmentReader | undefined =
		typeof from === "string"
			? (name) => readFile(resolve(from, name)).catch(() => undefined)
			: from;
	const missing: string[] = [];
	for (const name of wantedNames(normalized.payload)) {
		if (files.has(name)) continue;
		const data = isPlainName(name) ? await read?.(name) : undefined;
		if (data) {
			files.set(name, draft(name, data));
			continue;
		}
		missing.push(name);
		notes.push(
			`No file for ${PREFIX}${name}: pass it with files (--file) or put it beside the payload.`,
		);
	}
	const isV2 = ((normalized.message.flags ?? 0) & (1 << 15)) !== 0;
	if (isV2) {
		const wanted = wantedNames(normalized.payload);
		for (const name of files.keys())
			if (!wanted.has(name))
				notes.push(`${name} is uploaded but not shown: Components V2 shows only referenced files.`);
	}
	return {
		names: [...files.keys()],
		missing,
		files: [...files.values()],
		notes,
	};
}
