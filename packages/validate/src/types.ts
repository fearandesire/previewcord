export type PayloadKind = "message" | "modal";

export type Severity = "error" | "warning";

export interface ValidationIssue {
	severity: Severity;
	code: string;
	path: string;
	message: string;
	hint: string;
	docs: string;
	limit?: number;
	actual?: number;
}

export interface ValidationResult {
	ok: boolean;
	kind: PayloadKind;
	issues: ValidationIssue[];
}

export interface RuleInfo {
	code: string;
	severity: Severity;
	docs: string;
	summary: string;
}

export interface ValidateOptions {
	/** Filenames uploaded with the message, for checking attachment:// references. */
	attachments?: readonly string[];
}
