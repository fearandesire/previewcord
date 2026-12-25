import { RULE_DEFS, type RuleCode } from "./rules.js";
import type { PayloadKind, ValidationIssue } from "./types.js";

export type Json = Record<string, unknown>;

export interface Ctx {
	kind: PayloadKind;
	issues: ValidationIssue[];
	customIds: Map<string, string>;
	componentIds: Map<number, string>;
	textDisplayChars: number;
	componentCount: number;
	v2: boolean;
}

export const newCtx = (kind: PayloadKind): Ctx => ({
	kind,
	issues: [],
	customIds: new Map(),
	componentIds: new Map(),
	textDisplayChars: 0,
	componentCount: 0,
	v2: false,
});

export interface IssueExtra {
	limit?: number;
	actual?: number;
	docs?: string;
}

export function report(
	ctx: Ctx,
	code: RuleCode,
	path: string,
	message: string,
	hint: string,
	extra: IssueExtra = {},
): void {
	const def = RULE_DEFS[code];
	const issue: ValidationIssue = {
		severity: def.severity,
		code,
		path,
		message,
		hint,
		docs: extra.docs ?? def.docs,
	};
	if (extra.limit !== undefined) issue.limit = extra.limit;
	if (extra.actual !== undefined) issue.actual = extra.actual;
	ctx.issues.push(issue);
}

export const isObject = (v: unknown): v is Json =>
	typeof v === "object" && v !== null && !Array.isArray(v);

export const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

const IDENT = /^[A-Za-z_$][\w$]*$/;
export const key = (path: string, k: string): string =>
	IDENT.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;
export const idx = (path: string, i: number): string => `${path}[${i}]`;

// Discord's docs say "characters" without naming a unit; we count UTF-16 code units
// (String.prototype.length), which is never lower than the code point count.
export const len = (s: string): number => s.length;

type Expected = "string" | "integer" | "number" | "boolean" | "array" | "object";

const matches = (v: unknown, t: Expected): boolean => {
	switch (t) {
		case "string":
			return typeof v === "string";
		case "integer":
			return isInt(v);
		case "number":
			return typeof v === "number" && Number.isFinite(v);
		case "boolean":
			return typeof v === "boolean";
		case "array":
			return Array.isArray(v);
		case "object":
			return isObject(v);
	}
};

const describe = (v: unknown): string => {
	if (v === null) return "null";
	if (Array.isArray(v)) return "an array";
	if (typeof v === "number" && !Number.isInteger(v)) return "a non-integer number";
	return typeof v === "object" ? "an object" : `a ${typeof v}`;
};

const article = (t: Expected): string =>
	t === "integer" || t === "array" || t === "object" ? "an" : "a";

/**
 * Reads a field and checks its JSON type. Returns the value when present with the right type,
 * undefined otherwise (after reporting). null counts as absent for optional fields.
 */
export function field<T extends Expected>(
	ctx: Ctx,
	obj: Json,
	k: string,
	path: string,
	type: T,
	docs: string,
	required = false,
): FieldValue<T> | undefined {
	const p = key(path, k);
	const v = obj[k];
	if (v === undefined || v === null) {
		if (required) {
			report(
				ctx,
				"MISSING_REQUIRED_FIELD",
				p,
				`${k} is required but missing.`,
				`Add ${k} (${article(type)} ${type}).`,
				{ docs },
			);
		}
		return undefined;
	}
	if (!matches(v, type)) {
		report(
			ctx,
			"INVALID_TYPE",
			p,
			`${k} must be ${article(type)} ${type}, got ${describe(v)}.`,
			`Change ${k} to ${article(type)} ${type}.`,
			{ docs },
		);
		return undefined;
	}
	return v as FieldValue<T>;
}

type FieldValue<T extends Expected> = T extends "string"
	? string
	: T extends "integer" | "number"
		? number
		: T extends "boolean"
			? boolean
			: T extends "array"
				? unknown[]
				: Json;

/** Reports when a string is longer than max (or shorter than min). */
export function checkLength(
	ctx: Ctx,
	value: string | undefined,
	path: string,
	code: RuleCode,
	what: string,
	max: number,
	min = 0,
	length: number | undefined = value === undefined ? undefined : len(value),
): void {
	if (value === undefined || length === undefined) return;
	const noun = what.charAt(0).toLowerCase() + what.slice(1);
	if (length > max) {
		report(
			ctx,
			code,
			path,
			`${what} is ${length} characters; the limit is ${max}.`,
			`Shorten the ${noun} to at most ${max} characters.`,
			{ limit: max, actual: length },
		);
	} else if (length < min) {
		report(
			ctx,
			code,
			path,
			`${what} is ${length} characters; it must be at least ${min}.`,
			`Make the ${noun} at least ${min} character${min === 1 ? "" : "s"} long.`,
			{ limit: min, actual: length },
		);
	}
}

/** checkLength for text Discord trims before it counts the characters. */
export function checkText(
	ctx: Ctx,
	value: string | undefined,
	path: string,
	code: RuleCode,
	what: string,
	max: number,
	min = 0,
): void {
	checkLength(ctx, value, path, code, what, max, min, value?.trim().length);
}

/** Reports when an integer is outside [min, max]. */
export function checkRange(
	ctx: Ctx,
	value: number | undefined,
	path: string,
	code: RuleCode,
	what: string,
	min: number,
	max: number,
): void {
	if (value === undefined) return;
	if (value < min || value > max) {
		report(
			ctx,
			code,
			path,
			`${what} is ${value}; it must be between ${min} and ${max}.`,
			`Set ${what} to a value from ${min} to ${max}.`,
			{ limit: value > max ? max : min, actual: value },
		);
	}
}

/** Reports when an array has fewer than min or more than max entries. */
export function checkCount(
	ctx: Ctx,
	arr: unknown[] | undefined,
	path: string,
	code: RuleCode,
	what: string,
	min: number,
	max: number,
): void {
	if (arr === undefined) return;
	const n = arr.length;
	if (n > max) {
		report(
			ctx,
			code,
			path,
			`${what} has ${n} entries; the limit is ${max}.`,
			`Remove ${n - max} entr${n - max === 1 ? "y" : "ies"} so ${what} has at most ${max}.`,
			{ limit: max, actual: n },
		);
	} else if (n < min) {
		report(
			ctx,
			code,
			path,
			`${what} has ${n} entries; it needs at least ${min}.`,
			`Add entries so ${what} has at least ${min}.`,
			{ limit: min, actual: n },
		);
	}
}

/** Reports when a number exceeds max; used where the docs state only an upper bound. */
export function checkMax(
	ctx: Ctx,
	value: number | undefined,
	path: string,
	code: RuleCode,
	what: string,
	max: number,
): void {
	if (value === undefined || value <= max) return;
	report(
		ctx,
		code,
		path,
		`${what} is ${value}; the maximum is ${max}.`,
		`Set ${what} to ${max} or less.`,
		{ limit: max, actual: value },
	);
}
