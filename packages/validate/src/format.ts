import type { ValidationResult } from "./types.js";

/** One line per issue: "error  $.embeds[0].title  EMBED_TITLE_TOO_LONG  <message> Fix: <hint>". */
export function formatIssues(result: ValidationResult): string {
	if (result.issues.length === 0) return `ok  ${result.kind} payload has no issues`;
	return result.issues
		.map((i) => `${i.severity}  ${i.path}  ${i.code}  ${i.message} Fix: ${i.hint}`)
		.join("\n");
}
