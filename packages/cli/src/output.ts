import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { formatIssues, type ValidationResult } from "@previewcord/validate";
import type { ComparedPart, PartStatus } from "./compare.js";
import type { PreviewPart } from "./index.js";

export class OutputError extends Error {
	readonly code = "OUTPUT_FAILED";
}

export async function write(path: string, data: Uint8Array | string): Promise<void> {
	try {
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, data);
	} catch (error) {
		throw new OutputError(`Could not write ${path}: ${(error as Error).message}`);
	}
}

/** Write one numbered file per part plus manifest.json; returns the manifest's part entries. */
export async function writeParts<T extends PreviewPart & { suffix?: string }>(
	dir: string,
	parts: T[],
	format: string,
	manifest: Record<string, unknown>,
) {
	const files = [];
	for (const [index, { data, size, suffix, ...part }] of parts.entries()) {
		const slug =
			part.path
				.replace(/^\$\.?/, "")
				.replace(/[^a-z0-9]+/gi, "-")
				.replace(/^-|-$/g, "") || "modal";
		const name = [
			String(index + 1).padStart(2, "0"),
			slug,
			...(part.label === "open select" ? ["open"] : []),
			...(suffix ? [suffix] : []),
		].join("-");
		const file = `${name}.${format}`;
		await write(resolve(dir, file), data);
		files.push({ file, ...part, ...size });
	}
	await write(
		resolve(dir, "manifest.json"),
		`${JSON.stringify({ ...manifest, parts: files }, null, 2)}\n`,
	);
	return files;
}

export function summarize(validation: ValidationResult): string {
	const errors = validation.issues.filter((issue) => issue.severity === "error").length;
	const warnings = validation.issues.length - errors;
	if (validation.issues.length === 0) return `Valid ${validation.kind}: no issues.`;
	return `${errors} error(s), ${warnings} warning(s):\n${formatIssues(validation)}`;
}

export function countStatuses(parts: ComparedPart[]): Record<PartStatus, number> {
	const summary = { added: 0, removed: 0, changed: 0, unchanged: 0 };
	for (const part of parts) summary[part.status]++;
	return summary;
}
