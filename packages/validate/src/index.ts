import { isObject } from "./context.js";
import { validateMessage, validateModal } from "./validate.js";
import type { PayloadKind, ValidateOptions, ValidationResult } from "./types.js";

export type {
	PayloadKind,
	RuleInfo,
	Severity,
	ValidationIssue,
	ValidateOptions,
	ValidationResult,
} from "./types.js";
export { RULES, DOCS_COMMIT } from "./rules.js";
export { validateMessage, validateModal } from "./validate.js";
export { formatIssues } from "./format.js";

/** A modal has a string title and custom_id plus components, and no content or embeds. */
export function detectKind(payload: unknown): PayloadKind {
	if (
		isObject(payload) &&
		typeof payload.title === "string" &&
		typeof payload.custom_id === "string" &&
		Array.isArray(payload.components) &&
		payload.content === undefined &&
		payload.embeds === undefined
	) {
		return "modal";
	}
	return "message";
}

export function validatePayload(
	payload: unknown,
	kind?: PayloadKind,
	options: ValidateOptions = {},
): ValidationResult {
	return (kind ?? detectKind(payload)) === "modal"
		? validateModal(payload)
		: validateMessage(payload, options);
}
