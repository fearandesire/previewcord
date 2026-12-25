import type { DraftFile } from "../types.js";

const ATTACHMENT_PREFIX = "attachment://";

/** Resolves an `attachment://filename` URI to its backing DraftFile url. Returns the original string if not an attachment URI. Returns undefined if the file is not found. */
export function resolveAttachmentUri(uri: string, files: DraftFile[]): string | undefined {
	if (!uri.startsWith(ATTACHMENT_PREFIX)) return uri;
	const name = uri.slice(ATTACHMENT_PREFIX.length);
	return files.find((f) => f.name === name)?.url;
}
