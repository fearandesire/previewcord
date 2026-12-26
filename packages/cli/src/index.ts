import { normalize, type ModalDisplay, type Normalized } from "@previewcord/builders";
import type { DiscordTheme, RenderAttachment, RenderMessage } from "@previewcord/core";
export { discordThemes } from "@previewcord/core";
import {
	closeBrowser,
	renderMessageToHtml,
	renderModalToHtml,
	screenshotHtml,
	screenshotHtmlParts,
	type RenderOptions,
	type RenderWarning,
} from "@previewcord/png";
import {
	RULES,
	validatePayload,
	type PayloadKind,
	type ValidateOptions,
	type ValidationIssue,
	type ValidationResult,
} from "@previewcord/validate";
import type { APIEmbed } from "discord-api-types/v10";

import { resolveAttachments, type AttachmentOptions, type UploadedFile } from "./attachments.js";

export {
	AttachmentReadError,
	resolveAttachments,
	type AttachmentInput,
	type AttachmentOptions,
	type AttachmentReader,
	type ResolvedAttachments,
	type UploadedFile,
} from "./attachments.js";
export { InputError, loadPayload, type LoadedPayload } from "./input.js";
export {
	KindMismatchError,
	compare,
	type CompareOptions,
	type CompareResult,
	type ComparedPart,
	type PartStatus,
} from "./compare.js";
export type { Normalized, PayloadKind, ValidationIssue, ValidationResult };
export {
	BrowserDepsMissingError,
	BrowserNotFoundError,
	discoverFontFaces,
	downloadFonts,
	extractFontFaces,
	FONT_DIR_ENV,
	FONT_FAMILIES,
	FONT_ORIGIN,
	FONT_ORIGIN_ENV,
	FontDownloadError,
	findSystemBrowser,
	fontCacheDir,
	fontRemoveHint,
	installBrowser,
	loadCachedFontCss,
	stylesheetUrls,
} from "@previewcord/png";
export type { RenderWarning };
export type {
	CachedFontFace,
	DownloadFontsOptions,
	DownloadFontsResult,
	FontCachePathOptions,
	FontErrorCode,
	FontFace,
	FontFamily,
	FontManifest,
} from "@previewcord/png";
export { formatIssues } from "@previewcord/validate";
export { normalize, PayloadShapeError } from "@previewcord/builders";
export { closeBrowser, RULES };

export type OutputFormat = "png" | "html" | "json";

export interface PreviewOptions extends AttachmentOptions {
	/** Output format (default "png"). "json" returns the Discord API body after builders and wrappers are resolved. */
	format?: OutputFormat;
	theme?: DiscordTheme;
	/** "refresh" draws the 2026 rounded Discord controls; default "legacy". */
	appearance?: "legacy" | "refresh";
	/** Message width in CSS pixels. */
	width?: number;
	/** Capture at a 390px phone viewport. */
	mobile?: boolean;
	/** Device scale factor for PNG (default 2). */
	scale?: number;
	/** custom_id of a select menu to draw open. */
	open?: string;
	/** Let Chromium fetch images from any host (true) or from these hosts, besides Discord's CDN. */
	allowRemote?: boolean | string[];
	/** Download a headless Chromium when none is installed (default false; the CLI turns it on). */
	installBrowser?: boolean;
	onInstall?: (message: string) => void;
	/** Draw the mention highlight (background and left bar) on the message. */
	mentioned?: boolean;
	/** How long to wait for fonts and images before capturing (default 5000). */
	assetTimeoutMs?: number;
}

export interface PreviewResult {
	kind: PayloadKind;
	format: OutputFormat;
	/** PNG bytes, or HTML / JSON text. */
	data: Uint8Array | string;
	/** PNG size in CSS pixels (pixels divided by scale). */
	size?: { width: number; height: number };
	validation: ValidationResult;
	/** How the input was interpreted (unwrapped interaction response, builder, etc). */
	notes: string[];
	/** Named problems with a screenshot that still succeeded, such as images that timed out. */
	warnings: RenderWarning[];
}

export const MOBILE_WIDTH = 390;
const OPEN_LIST_HTML = 'role="listbox"';

/**
 * Validate anything `normalize` accepts: raw API JSON, an interaction response, or discord.js
 * builders. `attachments` names the files the bot uploads, for `attachment://` references.
 */
export function validate(
	input: unknown,
	kind?: PayloadKind,
	options: ValidateOptions = {},
): ValidationResult {
	const normalized = normalize(input);
	return validatePayload(normalized.payload, kind ?? normalized.kind, options);
}

/** A copy of the components with each file card's size, which Discord fills in after the upload. */
function withFileSizes(node: unknown, files: UploadedFile[]): unknown {
	if (Array.isArray(node)) return node.map((child) => withFileSizes(child, files));
	if (!node || typeof node !== "object") return node;
	const component = node as Record<string, unknown>;
	const url = component.type === 13 && (component.file as { url?: unknown } | undefined)?.url;
	const size = files.find(({ name }) => url === `attachment://${name}`)?.size;
	return {
		...(size !== undefined && { size }),
		...component,
		...(component.components !== undefined && {
			components: withFileSizes(component.components, files),
		}),
		...(component.items !== undefined && { items: withFileSizes(component.items, files) }),
	};
}

/** The message's attachment list: what the payload declares, then every other uploaded file. */
function attachmentList(declared: RenderAttachment[], files: UploadedFile[]): RenderAttachment[] {
	const sized = (filename: string) => {
		const size = files.find(({ name }) => name === filename)?.size;
		return { ...(size !== undefined && { size }) };
	};
	const names = new Set(declared.map(({ filename }) => filename));
	return [
		...declared.map((entry) => ({ ...sized(entry.filename), ...entry })),
		...files
			.filter(({ name }) => !names.has(name))
			.map(({ name }) => ({ filename: name, ...sized(name) })),
	];
}

/** Normalize, attach files and validate: what every renderer below starts from. */
async function prepare(input: unknown, options: AttachmentOptions & { mentioned?: boolean }) {
	const normalized = normalize(input);
	const attached = await resolveAttachments(normalized, options);
	if (normalized.kind === "message") {
		const { message } = normalized;
		normalized.message = {
			...message,
			...(options.mentioned !== undefined && { mentioned: options.mentioned }),
			files: attached.files,
			attachments: attachmentList(message.attachments ?? [], attached.files),
			...(message.components && {
				components: withFileSizes(message.components, attached.files) as NonNullable<
					RenderMessage["components"]
				>,
			}),
		};
	}
	return {
		normalized,
		validation: validatePayload(normalized.payload, normalized.kind, {
			attachments: attached.names,
		}),
		notes: [...normalized.notes, ...attached.notes],
	};
}

function display(normalized: Normalized, options: PreviewOptions) {
	const own: ModalDisplay =
		normalized.kind === "message" ? (normalized.message as ModalDisplay) : normalized.display;
	const theme = options.theme ?? own.theme;
	const appearance = options.appearance ?? own.appearance;
	const shared = { ...(theme && { theme }), ...(appearance && { appearance }) };
	const { open } = options;
	if (normalized.kind === "message") {
		const preview = {
			...normalized.message.preview,
			...(open !== undefined && { openSelect: open }),
		};
		return { ...shared, preview };
	}
	const state = { ...normalized.display.state, ...(open !== undefined && { open }) };
	return { ...shared, state };
}

/** custom_id of the select to draw open, from the option or the payload's display keys. */
function openSelect(normalized: Normalized, options: PreviewOptions): string | undefined {
	if (options.open !== undefined) return options.open;
	return normalized.kind === "message"
		? normalized.message.preview?.openSelect
		: normalized.display.state?.open;
}

function renderOptions(
	options: PreviewOptions,
	width: number | undefined,
	onWarning?: (warning: RenderWarning) => void,
): RenderOptions {
	return {
		deviceScaleFactor: options.scale ?? 2,
		viewportWidth: options.mobile ? MOBILE_WIDTH : Math.max(1280, (width ?? 0) + 64),
		allowAllRemote: options.allowRemote === true,
		allowRemoteHosts: Array.isArray(options.allowRemote) ? options.allowRemote : [],
		...(options.installBrowser !== undefined && { installBrowser: options.installBrowser }),
		...(options.onInstall && { onInstall: options.onInstall }),
		...(options.assetTimeoutMs !== undefined && { assetTimeoutMs: options.assetTimeoutMs }),
		...(onWarning && { onWarning }),
	};
}

function sizeOf(png: Buffer, scale: number) {
	return {
		width: Math.round(png.readUInt32BE(16) / scale),
		height: Math.round(png.readUInt32BE(20) / scale),
	};
}

function messageHtml(
	normalized: Normalized & { kind: "message" },
	options: PreviewOptions,
	message = normalized.message,
) {
	const width = options.width ?? (options.mobile ? MOBILE_WIDTH : undefined);
	return renderMessageToHtml({
		...message,
		...display(normalized, options),
		...(width !== undefined && { width }),
	});
}

/** Part of a message: same theme and width, but no select drawn open. */
function partHtml(
	normalized: Normalized & { kind: "message" },
	options: PreviewOptions,
	message: RenderMessage,
) {
	const { open: _open, ...closed } = options;
	return messageHtml({ ...normalized, message }, closed);
}

function modalHtml(
	normalized: Normalized & { kind: "modal" },
	options: PreviewOptions,
	withState = true,
) {
	const { state, ...rest } = { state: undefined, ...display(normalized, options) };
	return renderModalToHtml({
		modal: normalized.modal,
		...(normalized.display.application && { application: normalized.display.application }),
		...(normalized.display.mentions && { mentions: normalized.display.mentions }),
		...rest,
		...(withState && state && { state }),
	});
}

/** Where the select asked to be open is, or why nothing was drawn open. */
function findOpen(normalized: Normalized, options: PreviewOptions, html: string) {
	const open = openSelect(normalized, options);
	if (open === undefined) return {};
	const path = findCustomId(normalized.payload, open);
	if (!path) return { note: `--open ${open}: no component has that custom_id.` };
	if (!html.includes(OPEN_LIST_HTML))
		return { note: `${path} is not drawn open: only an enabled select menu has an option list.` };
	return { path };
}

function normalizedHtml(normalized: Normalized, options: PreviewOptions): Promise<string> {
	return normalized.kind === "message"
		? messageHtml(normalized, options)
		: modalHtml(normalized, options);
}

/** Render a preview. The CLI is a thin wrapper over this function. */
export async function render(input: unknown, options: PreviewOptions = {}): Promise<PreviewResult> {
	const { normalized, validation, notes } = await prepare(input, options);
	const format = options.format ?? "png";
	const warnings: RenderWarning[] = [];
	const base = { kind: normalized.kind, format, validation, notes, warnings };

	if (format === "json")
		return { ...base, data: `${JSON.stringify(normalized.payload, null, 2)}\n` };

	const html = await normalizedHtml(normalized, options);
	const { note } = findOpen(normalized, options, html);
	if (note) base.notes.push(note);
	if (format === "html") return { ...base, data: html };

	const png = await screenshotHtml(
		html,
		renderOptions(options, options.width, (warning) => warnings.push(warning)),
	);
	return { ...base, data: new Uint8Array(png), size: sizeOf(png, options.scale ?? 2) };
}

export interface PreviewPart {
	/** JSONPath of the part in the Discord API payload ("$" for a whole modal). */
	path: string;
	/** What the part is, e.g. "embed", "action row", "container", "modal", "open select". */
	label: string;
	data: Uint8Array | string;
	size?: { width: number; height: number };
}

export interface PartsResult {
	kind: PayloadKind;
	format: "png" | "html";
	parts: PreviewPart[];
	validation: ValidationResult;
	notes: string[];
	warnings: RenderWarning[];
}

/** Discord's widest container. */
const SEPARATOR_WIDTH = 600;
const STRETCH_COLUMN = "<style>#root > div > div > div > div { width: 100% !important; }</style>";
const EPHEMERAL = 1 << 6;
const IS_COMPONENTS_V2 = 1 << 15;

const COMPONENT_LABELS: Record<number, string> = {
	1: "action row",
	9: "section",
	10: "text display",
	12: "media gallery",
	13: "file",
	14: "separator",
	17: "container",
};

/** Find the JSONPath of the component whose custom_id is `customId`. */
export function findCustomId(node: unknown, customId: string, path = "$"): string | undefined {
	if (Array.isArray(node)) {
		for (const [index, child] of node.entries()) {
			const found = findCustomId(child, customId, `${path}[${index}]`);
			if (found) return found;
		}
	} else if (node && typeof node === "object") {
		const object = node as Record<string, unknown>;
		if (object.custom_id === customId && typeof object.type === "number") return path;
		for (const [key, child] of Object.entries(object)) {
			const found = findCustomId(child, customId, `${path}.${key}`);
			if (found) return found;
		}
	}
	return undefined;
}

/**
 * The isolated layout: one tightly cropped preview per part, each keyed by its JSONPath.
 * Messages split into the content (with the author header), each embed and each top-level
 * component; modals into the modal itself and, with `open`, the open select's option list.
 */
export async function renderParts(
	input: unknown,
	options: Omit<PreviewOptions, "format"> & { format?: "png" | "html" } = {},
): Promise<PartsResult> {
	const { normalized, validation, notes } = await prepare(input, options);
	const format = options.format ?? "png";
	const scale = options.scale ?? 2;
	const warnings: RenderWarning[] = [];
	// Each part renders alone, as index 0 of its list. The crop is its data-dp-path element
	// (core's part-boundary contract, docs/dp-path.md); the markup selectors, then #root, serve parts without one.
	const BLOCK = "#root > div > div > div > :first-child";
	const ROW = `${BLOCK} > :first-child`;
	const pieces: Array<{ path: string; label: string; html: string; selectors: string[] }> = [];

	if (normalized.kind === "message") {
		const { attachments, embeds, poll, components, reactions, preview, ...rest } =
			normalized.message;
		const text = { ...rest, ...(preview?.skus && { preview: { skus: preview.skus } }) };
		const {
			author: _author,
			content,
			edited_timestamp: _edited,
			referenced_message: _reply,
			interaction: _interaction,
			...shell
		} = text;
		if (shell.flags !== undefined) shell.flags &= ~EPHEMERAL;
		const add = async (path: string, label: string, part: Partial<RenderMessage>, markup: string) =>
			pieces.push({
				path,
				label,
				html: await partHtml(normalized, options, { ...shell, ...part }),
				selectors: [`[data-dp-path="${path.replace(/\d+\]$/, "0]")}"]`, markup, "#root"],
			});

		if (content !== undefined)
			pieces.push({
				path: "$.content",
				label: "content",
				html: await partHtml(normalized, options, text),
				selectors: ["#root"],
			});
		const shown = JSON.stringify([embeds, components]);
		// A Components V2 message shows only the files its components reference.
		const isV2 = ((normalized.message.flags ?? 0) & IS_COMPONENTS_V2) !== 0;
		const listed = (isV2 ? [] : (attachments ?? [])).filter(
			({ filename }) => !shown.includes(JSON.stringify(`attachment://${filename}`)),
		);
		if (listed.length > 0)
			await add("$.attachments", "attachments", { attachments: listed }, BLOCK);
		for (const [index, embed] of (embeds ?? []).entries()) {
			// Embeds that share a url draw as one, led by the first.
			const sameUrl = (other: APIEmbed) => Boolean(embed.url) && other.url === embed.url;
			if (embeds!.slice(0, index).some(sameUrl)) continue;
			const merged = embeds!.slice(index + 1).filter((other) => other.image && sameUrl(other));
			const group = [embed, ...merged];
			await add(`$.embeds[${index}]`, "embed", { embeds: group }, BLOCK);
		}
		if (poll) await add("$.poll", "poll", { poll }, BLOCK);
		for (const [index, component] of (components ?? []).entries()) {
			const path = `$.components[${index}]`;
			const label = COMPONENT_LABELS[component.type] ?? `component type ${component.type}`;
			const part = { components: [component] } as Partial<RenderMessage>;
			if (component.type !== 14) {
				await add(path, label, part, ROW);
				continue;
			}
			// The column hugs its content, and a lone separator has none: stretch it to the message.
			const html = await partHtml(normalized, options, {
				...shell,
				...part,
				width: shell.width ?? SEPARATOR_WIDTH,
			});
			pieces.push({
				path,
				label,
				html: html.replace("</head>", `${STRETCH_COLUMN}</head>`),
				selectors: ["#root"],
			});
		}
		if (reactions?.length) await add("$.reactions", "reactions", { reactions }, BLOCK);
	} else {
		pieces.push({
			path: "$",
			label: "modal",
			html: await modalHtml(normalized, options, false),
			selectors: ["#root"],
		});
	}

	const whole = await normalizedHtml(normalized, options);
	const { path: openPath, note } = findOpen(normalized, options, whole);
	if (note) notes.push(note);

	if (format === "html")
		return {
			kind: normalized.kind,
			format,
			validation,
			notes,
			warnings,
			parts: pieces.map(({ path, label, html }) => ({ path, label, data: html })),
		};

	if (openPath)
		pieces.push({
			path: openPath,
			label: "open select",
			html: whole,
			selectors: ["[role=listbox]"],
		});
	const parts: PreviewPart[] = [];
	const width = options.width;
	for (const piece of pieces) {
		const shots = await screenshotHtmlParts(
			piece.html,
			piece.selectors,
			renderOptions(options, width, (warning) => warnings.push(warning)),
		);
		const png = shots.find((shot) => shot !== undefined);
		if (!png) {
			notes.push(`${piece.path}: nothing to draw for this ${piece.label}.`);
			continue;
		}
		parts.push({
			path: piece.path,
			label: piece.label,
			data: new Uint8Array(png),
			size: sizeOf(png, scale),
		});
	}
	return { kind: normalized.kind, format, validation, notes, warnings, parts };
}
