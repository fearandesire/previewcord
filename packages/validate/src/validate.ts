import { T, V2_FLAG_LINE, findV2Component, validateComponentList } from "./components.js";
import {
	type Ctx,
	type Json,
	checkCount,
	checkLength,
	checkMax,
	checkText,
	field,
	idx,
	isObject,
	key,
	newCtx,
	report,
} from "./context.js";
import { I, M, P, R } from "./rules.js";
import { isWebUrl } from "./url.js";
import type { ValidateOptions, ValidationResult } from "./types.js";

const SUPPRESS_EMBEDS = 1 << 2;
const EPHEMERAL = 1 << 6;
const SUPPRESS_NOTIFICATIONS = 1 << 12;
const IS_VOICE_MESSAGE = 1 << 13;
export const IS_COMPONENTS_V2 = 1 << 15;
// Create Message allows the first four (message.mdx L1130); interaction responses add EPHEMERAL
// (receiving-and-responding.mdx L300).
const SETTABLE_FLAGS =
	SUPPRESS_EMBEDS | EPHEMERAL | SUPPRESS_NOTIFICATIONS | IS_VOICE_MESSAGE | IS_COMPONENTS_V2;

const present = (v: unknown): boolean =>
	v !== undefined &&
	v !== null &&
	!(typeof v === "string" && v.length === 0) &&
	!(Array.isArray(v) && v.length === 0);

export function finish(ctx: Ctx): ValidationResult {
	return {
		ok: !ctx.issues.some((i) => i.severity === "error"),
		kind: ctx.kind,
		issues: ctx.issues,
	};
}

export function validateMessage(payload: unknown, options: ValidateOptions = {}): ValidationResult {
	const ctx = newCtx("message");
	if (!isObject(payload)) {
		report(
			ctx,
			"PAYLOAD_NOT_OBJECT",
			"$",
			`The message payload must be a JSON object, got ${Array.isArray(payload) ? "an array" : payload === null ? "null" : typeof payload}.`,
			'Send an object such as { "content": "Hello" }.',
		);
		return finish(ctx);
	}
	const p = payload;
	const $ = "$";

	const content = field(ctx, p, "content", $, "string", M(1119));
	checkText(ctx, content, "$.content", "CONTENT_TOO_LONG", "content", 2000);

	if (typeof p.nonce === "string") {
		checkLength(ctx, p.nonce, "$.nonce", "NONCE_TOO_LONG", "nonce", 25);
	} else if (p.nonce !== undefined && p.nonce !== null) {
		field(ctx, p, "nonce", $, "integer", M(1120));
	}
	field(ctx, p, "tts", $, "boolean", M(1121));

	const flags = field(ctx, p, "flags", $, "integer", M(1130)) ?? 0;
	const extra = flags & ~SETTABLE_FLAGS;
	if (extra !== 0) {
		report(
			ctx,
			"FLAG_NOT_ALLOWED",
			"$.flags",
			`flags sets bits ${extra} that cannot be set when sending a message.`,
			`Remove those bits: use flags ${flags & SETTABLE_FLAGS}.`,
			{ actual: flags },
		);
	}
	const v2Flag = (flags & IS_COMPONENTS_V2) !== 0;
	const v2Use = findV2Component(p.components, "$.components");
	ctx.v2 = v2Flag || v2Use !== undefined;

	if (v2Flag) {
		const forbidden: Array<[string, string]> = [
			["content", "Move the text into a Text Display (type 10) component and remove content."],
			[
				"embeds",
				"Rebuild each embed as a Container (type 17) with Text Display children and remove embeds.",
			],
			["sticker_ids", "Remove sticker_ids; stickers cannot be sent with IS_COMPONENTS_V2."],
			["poll", "Remove poll, or send it in a separate message without IS_COMPONENTS_V2."],
			["shared_client_theme", "Remove shared_client_theme, or send it without IS_COMPONENTS_V2."],
		];
		for (const [k, hint] of forbidden) {
			if (present(p[k])) {
				report(
					ctx,
					"COMPONENTS_V2_FORBIDDEN_FIELD",
					key($, k),
					`${k} cannot be sent when flags includes IS_COMPONENTS_V2 (32768).`,
					hint,
				);
			}
		}
	} else if (v2Use) {
		report(
			ctx,
			"COMPONENTS_V2_FLAG_REQUIRED",
			v2Use.path,
			`Component type ${v2Use.type} requires the IS_COMPONENTS_V2 message flag, but flags does not include 32768.`,
			`Set flags to ${flags | IS_COMPONENTS_V2} (adds IS_COMPONENTS_V2) and move any content/embeds into components.`,
			{ docs: R(V2_FLAG_LINE[v2Use.type] ?? 13) },
		);
	}

	const embeds = field(ctx, p, "embeds", $, "array", M(1122));
	if (embeds) {
		checkCount(ctx, embeds, "$.embeds", "TOO_MANY_EMBEDS", "embeds", 0, 10);
		let total = 0;
		embeds.forEach((e, i) => {
			total += validateEmbed(ctx, e, idx("$.embeds", i));
		});
		if (total > 6000) {
			report(
				ctx,
				"EMBED_TOTAL_TOO_LONG",
				"$.embeds",
				`Embeds total ${total} characters across title, description, field names/values, footer text and author names; the limit is 6000.`,
				`Cut ${total - 6000} characters from the embeds or split them across multiple messages.`,
				{ limit: 6000, actual: total },
			);
		}
	}

	const stickers = field(ctx, p, "sticker_ids", $, "array", M(1126));
	checkCount(ctx, stickers, "$.sticker_ids", "TOO_MANY_STICKERS", "sticker_ids", 0, 3);

	const attachments = field(ctx, p, "attachments", $, "array", M(1129));
	attachments?.forEach((a, i) => {
		const ap = idx("$.attachments", i);
		if (!isObject(a)) {
			report(
				ctx,
				"INVALID_TYPE",
				ap,
				"Attachment must be an object.",
				'Use { "id": 0, "filename": "file.png" }.',
				{ docs: M(705) },
			);
			return;
		}
		const d = field(ctx, a, "description", ap, "string", M(710));
		checkLength(
			ctx,
			d,
			key(ap, "description"),
			"ATTACHMENT_DESCRIPTION_TOO_LONG",
			"Attachment description",
			1024,
		);
	});

	const mentions = field(ctx, p, "allowed_mentions", $, "object", M(1123));
	if (mentions) allowedMentions(ctx, mentions);

	const poll = field(ctx, p, "poll", $, "object", M(1132));
	if (poll) validatePoll(ctx, poll);

	field(ctx, p, "message_reference", $, "object", M(1124));
	field(ctx, p, "shared_client_theme", $, "object", M(1133));

	const components = field(ctx, p, "components", $, "array", M(1125));
	if (components) {
		validateComponentList(ctx, components, "$.components", "messageTop");
		if (!ctx.v2) {
			const rows = components.filter((c) => isObject(c) && c.type === T.ACTION_ROW).length;
			if (rows > 5) {
				report(
					ctx,
					"TOO_MANY_ACTION_ROWS",
					"$.components",
					`Message has ${rows} action rows; the limit is 5.`,
					"Merge buttons into fewer rows, or set flags to include 32768 (IS_COMPONENTS_V2) to raise the limit to 40 total components.",
					{ limit: 5, actual: rows },
				);
			}
		} else {
			if (ctx.componentCount > 40) {
				report(
					ctx,
					"TOO_MANY_COMPONENTS",
					"$.components",
					`Message has ${ctx.componentCount} components including nested ones; the limit is 40.`,
					`Remove ${ctx.componentCount - 40} component(s), e.g. merge Text Displays or drop Separators.`,
					{ limit: 40, actual: ctx.componentCount },
				);
			}
			if (ctx.textDisplayChars > 4000) {
				report(
					ctx,
					"TEXT_DISPLAY_TOTAL_TOO_LONG",
					"$.components",
					`Text Display content totals ${ctx.textDisplayChars} characters; the limit is 4000.`,
					`Cut ${ctx.textDisplayChars - 4000} characters of Text Display content or split the message.`,
					{ limit: 4000, actual: ctx.textDisplayChars },
				);
			}
		}
	}

	const uploaded = new Set(options.attachments);
	for (const a of attachments ?? [])
		if (isObject(a) && typeof a.filename === "string") uploaded.add(a.filename);
	// Without a file list there is nothing to match against, so stay silent.
	if (options.attachments || uploaded.size > 0) {
		attachmentReferences(ctx, p.embeds, "$.embeds", uploaded);
		attachmentReferences(ctx, p.components, "$.components", uploaded);
	}

	const sendable =
		uploaded.size > 0 ||
		[
			"content",
			"embeds",
			"sticker_ids",
			"components",
			"files",
			"attachments",
			"poll",
			"shared_client_theme",
			"message_reference",
		].some((k) => present(k === "content" && typeof p[k] === "string" ? p[k].trim() : p[k]));
	if (!sendable) {
		report(
			ctx,
			"MESSAGE_EMPTY",
			"$",
			"Message has none of content, embeds, sticker_ids, components, files, attachments, poll or shared_client_theme.",
			"Add non-empty content, or at least one embed or component.",
		);
	}
	return finish(ctx);
}

/** Warns about each attachment:// URL whose file is neither supplied nor declared in attachments. */
function attachmentReferences(
	ctx: Ctx,
	node: unknown,
	path: string,
	uploaded: ReadonlySet<string>,
): void {
	if (Array.isArray(node)) {
		node.forEach((child, i) => attachmentReferences(ctx, child, idx(path, i), uploaded));
	} else if (isObject(node)) {
		for (const [k, child] of Object.entries(node))
			attachmentReferences(ctx, child, key(path, k), uploaded);
	} else if (
		typeof node === "string" &&
		/\.(url|icon_url)$/.test(path) &&
		isAttachment(node) &&
		!uploaded.has(node.slice("attachment://".length))
	) {
		const name = node.slice("attachment://".length);
		report(
			ctx,
			"ATTACHMENT_NOT_PROVIDED",
			path,
			`No uploaded file is named "${name.slice(0, 80)}".`,
			"Upload the file with the message under exactly this name, or fix the reference.",
		);
	}
}

const ISO8601 = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?)?$/;
const isAttachment = (s: string): boolean => s.startsWith("attachment://");

/** Validates one embed and returns its trimmed character count toward the 6000 total. */
function validateEmbed(ctx: Ctx, e: unknown, path: string): number {
	if (!isObject(e)) {
		report(
			ctx,
			"INVALID_TYPE",
			path,
			"Embed must be an object.",
			'Use an embed object such as { "title": "..." }.',
			{ docs: M(495) },
		);
		return 0;
	}
	let total = 0;
	// Limits are measured after trimming leading/trailing whitespace (message.mdx L633).
	const text = (
		obj: Json,
		k: string,
		base: string,
		docs: string,
		code: Parameters<typeof checkLength>[3],
		what: string,
		max: number,
		required = false,
	): string | undefined => {
		const v = field(ctx, obj, k, base, "string", docs, required);
		if (v === undefined) return undefined;
		const n = v.trim().length;
		total += n;
		checkLength(ctx, v, key(base, k), code, what, max, 0, n);
		return v;
	};
	text(e, "title", path, M(497), "EMBED_TITLE_TOO_LONG", "Embed title", 256);
	text(e, "description", path, M(499), "EMBED_DESCRIPTION_TOO_LONG", "Embed description", 4096);

	const ts = field(ctx, e, "timestamp", path, "string", M(501));
	if (ts !== undefined && (!ISO8601.test(ts) || Number.isNaN(Date.parse(ts)))) {
		report(
			ctx,
			"EMBED_TIMESTAMP_INVALID",
			key(path, "timestamp"),
			`Embed timestamp "${ts.slice(0, 40)}" is not an ISO8601 timestamp.`,
			'Use an ISO8601 string such as "2026-01-31T12:00:00.000Z" (new Date().toISOString()).',
		);
	}

	const color = field(ctx, e, "color", path, "integer", M(502));
	if (color !== undefined && (color < 0 || color > 0xffffff)) {
		report(
			ctx,
			"EMBED_COLOR_OUT_OF_RANGE",
			key(path, "color"),
			`Embed color ${color} is outside the RGB range 0-16777215.`,
			"Use an RGB integer such as 0x5865f2 (5793266).",
			{ limit: color < 0 ? 0 : 0xffffff, actual: color },
		);
	}

	const scheme = (
		obj: Json,
		base: string,
		k: string,
		docs: string,
		code:
			| "EMBED_URL_SCHEME"
			| "EMBED_IMAGE_URL_SCHEME"
			| "EMBED_AUTHOR_URL_SCHEME"
			| "EMBED_AUTHOR_ICON_URL_SCHEME"
			| "EMBED_FOOTER_ICON_URL_SCHEME",
		allowAttachment: boolean,
		required = false,
	): void => {
		const v = field(ctx, obj, k, base, "string", docs, required);
		// Discord treats an empty optional url as absent.
		if (v === undefined || (v === "" && !required)) return;
		checkLength(ctx, v, key(base, k), "URL_TOO_LONG", k, 2048, 0, v.trim().length);
		if (isWebUrl(v.trim()) || (allowAttachment && isAttachment(v))) return;
		report(
			ctx,
			code,
			key(base, k),
			`${k} "${v.slice(0, 80)}" is not a valid http(s)${allowAttachment ? " or attachment://" : ""} URL.`,
			allowAttachment
				? "Use an https:// URL or attachment://<filename> for an uploaded file."
				: "Use an https:// URL.",
		);
	};

	scheme(e, path, "url", M(500), "EMBED_URL_SCHEME", false);
	const footer = field(ctx, e, "footer", path, "object", M(503));
	if (footer) {
		const fp = key(path, "footer");
		text(footer, "text", fp, M(615), "EMBED_FOOTER_TEXT_TOO_LONG", "Embed footer text", 2048, true);
		scheme(footer, fp, "icon_url", M(616), "EMBED_FOOTER_ICON_URL_SCHEME", true);
	}
	const author = field(ctx, e, "author", path, "object", M(509));
	if (author) {
		const ap = key(path, "author");
		text(author, "name", ap, M(605), "EMBED_AUTHOR_NAME_TOO_LONG", "Embed author name", 256, true);
		scheme(author, ap, "url", M(606), "EMBED_AUTHOR_URL_SCHEME", false);
		scheme(author, ap, "icon_url", M(607), "EMBED_AUTHOR_ICON_URL_SCHEME", true);
	}
	for (const k of ["image", "thumbnail"]) {
		const img = field(ctx, e, k, path, "object", M(k === "image" ? 504 : 505));
		if (img) scheme(img, key(path, k), "url", M(575), "EMBED_IMAGE_URL_SCHEME", true, true);
	}

	const fields = field(ctx, e, "fields", path, "array", M(510));
	if (fields) {
		const fp = key(path, "fields");
		checkCount(ctx, fields, fp, "EMBED_TOO_MANY_FIELDS", "Embed fields", 0, 25);
		fields.forEach((f, i) => {
			const p = idx(fp, i);
			if (!isObject(f)) {
				report(
					ctx,
					"INVALID_TYPE",
					p,
					"Embed field must be an object.",
					'Use { "name": "...", "value": "..." }.',
					{ docs: M(622) },
				);
				return;
			}
			const name = text(
				f,
				"name",
				p,
				M(624),
				"EMBED_FIELD_NAME_TOO_LONG",
				"Embed field name",
				256,
				true,
			);
			if (name !== undefined && name.trim().length === 0) {
				report(
					ctx,
					"EMBED_FIELD_NAME_EMPTY",
					key(p, "name"),
					"Embed field name is empty or whitespace.",
					'Give the field a visible name, or use "\\u200b" for a blank-looking name.',
				);
			}
			const value = text(
				f,
				"value",
				p,
				M(625),
				"EMBED_FIELD_VALUE_TOO_LONG",
				"Embed field value",
				1024,
				true,
			);
			if (value !== undefined && value.trim().length === 0) {
				report(
					ctx,
					"EMBED_FIELD_VALUE_EMPTY",
					key(p, "value"),
					"Embed field value is empty or whitespace.",
					'Give the field a visible value, or use "\\u200b" for a blank-looking value.',
				);
			}
			field(ctx, f, "inline", p, "boolean", M(626));
		});
	}
	return total;
}

function allowedMentions(ctx: Ctx, m: Json): void {
	const base = "$.allowed_mentions";
	const parse = field(ctx, m, "parse", base, "array", M(791));
	parse?.forEach((t, i) => {
		if (t !== "users" && t !== "roles" && t !== "everyone") {
			report(
				ctx,
				"ALLOWED_MENTIONS_PARSE_INVALID",
				idx(key(base, "parse"), i),
				`allowed_mentions.parse entry ${JSON.stringify(t)} is not a mention type.`,
				'Use only "users", "roles" or "everyone".',
			);
		}
	});
	const roles = field(ctx, m, "roles", base, "array", M(792));
	checkCount(
		ctx,
		roles,
		key(base, "roles"),
		"ALLOWED_MENTIONS_TOO_MANY_ROLES",
		"allowed_mentions.roles",
		0,
		100,
	);
	const users = field(ctx, m, "users", base, "array", M(793));
	checkCount(
		ctx,
		users,
		key(base, "users"),
		"ALLOWED_MENTIONS_TOO_MANY_USERS",
		"allowed_mentions.users",
		0,
		100,
	);
	field(ctx, m, "replied_user", base, "boolean", M(794));
	for (const [k, list] of [
		["users", users],
		["roles", roles],
	] as const) {
		if (parse?.includes(k) && list && list.length > 0) {
			report(
				ctx,
				"ALLOWED_MENTIONS_PARSE_CONFLICT",
				key(base, k),
				`allowed_mentions.parse includes "${k}" and allowed_mentions.${k} also lists ids.`,
				`Remove "${k}" from parse to mention only the listed ids, or drop allowed_mentions.${k}.`,
			);
		}
	}
}

function validatePoll(ctx: Ctx, poll: Json): void {
	const base = "$.poll";
	const q = field(ctx, poll, "question", base, "object", P(45), true);
	if (q) {
		const t = field(ctx, q, "text", key(base, "question"), "string", P(71));
		checkLength(
			ctx,
			t,
			"$.poll.question.text",
			"POLL_QUESTION_TOO_LONG",
			"Poll question text",
			300,
		);
	}
	const answers = field(ctx, poll, "answers", base, "array", P(46), true);
	if (answers) {
		checkCount(ctx, answers, "$.poll.answers", "POLL_TOO_MANY_ANSWERS", "Poll answers", 0, 10);
		answers.forEach((a, i) => {
			const ap = idx("$.poll.answers", i);
			if (!isObject(a)) {
				report(
					ctx,
					"INVALID_TYPE",
					ap,
					"Poll answer must be an object.",
					'Use { "poll_media": { "text": "..." } }.',
					{ docs: P(46) },
				);
				return;
			}
			const media = field(ctx, a, "poll_media", ap, "object", P(46), true);
			if (!media) return;
			const t = field(ctx, media, "text", key(ap, "poll_media"), "string", P(71));
			checkLength(
				ctx,
				t,
				key(key(ap, "poll_media"), "text"),
				"POLL_ANSWER_TOO_LONG",
				"Poll answer text",
				55,
			);
		});
	}
	const duration = field(ctx, poll, "duration", base, "integer", P(47));
	checkMax(
		ctx,
		duration,
		"$.poll.duration",
		"POLL_DURATION_OUT_OF_RANGE",
		"Poll duration (hours)",
		768,
	);
	field(ctx, poll, "allow_multiselect", base, "boolean", P(48));
}

export function validateModal(payload: unknown): ValidationResult {
	const ctx = newCtx("modal");
	if (!isObject(payload)) {
		report(
			ctx,
			"PAYLOAD_NOT_OBJECT",
			"$",
			`The modal payload must be a JSON object, got ${Array.isArray(payload) ? "an array" : payload === null ? "null" : typeof payload}.`,
			'Send an object such as { "custom_id": "form", "title": "Form", "components": [...] }.',
			{ docs: I(319) },
		);
		return finish(ctx);
	}
	const p = payload;
	const id = field(ctx, p, "custom_id", "$", "string", I(321), true);
	checkLength(ctx, id, "$.custom_id", "CUSTOM_ID_LENGTH", "Modal custom_id", 100, 1);
	const title = field(ctx, p, "title", "$", "string", I(322), true);
	if (title !== undefined) {
		checkLength(ctx, title, "$.title", "MODAL_TITLE_TOO_LONG", "Modal title", 45);
		if (title.trim().length === 0) {
			report(
				ctx,
				"MODAL_TITLE_EMPTY",
				"$.title",
				"Modal title is empty.",
				"Give the modal a short title (1-45 characters).",
			);
		}
	}
	const components = field(ctx, p, "components", "$", "array", I(323), true);
	if (components) {
		checkCount(ctx, components, "$.components", "MODAL_COMPONENTS_COUNT", "Modal components", 1, 5);
		validateComponentList(ctx, components, "$.components", "modalTop");
		if (ctx.textDisplayChars > 4000) {
			report(
				ctx,
				"TEXT_DISPLAY_TOTAL_TOO_LONG",
				"$.components",
				`Text Display content totals ${ctx.textDisplayChars} characters; the limit is 4000.`,
				`Cut ${ctx.textDisplayChars - 4000} characters of Text Display content.`,
				{ limit: 4000, actual: ctx.textDisplayChars },
			);
		}
	}
	return finish(ctx);
}
