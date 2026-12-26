import { normalize, type Normalized } from "@previewcord/builders";
import {
	diffPngs,
	loadCachedFontCss,
	screenshotHtml,
	type PngDiff,
	type Rect,
} from "@previewcord/png";
import type { DiscordTheme } from "@previewcord/core";
import type { PayloadKind, ValidationResult } from "@previewcord/validate";
import type { AttachmentOptions } from "./attachments.js";
import {
	render,
	renderParts,
	type PreviewOptions,
	type PreviewPart,
	type RenderWarning,
} from "./index.js";

export type PartStatus = "added" | "removed" | "changed" | "unchanged";

export interface CompareOptions extends Omit<PreviewOptions, "format" | keyof AttachmentOptions> {
	/** "joined" (default): one before/after sheet. "isolated": one sheet per part. */
	layout?: "joined" | "isolated";
	/** Heading above the sheet; none by default. */
	title?: string;
	/** Names of the two sides (default ["Before", "After"]); false hides them. */
	labels?: readonly [before: string, after: string] | false;
	/** Outline what changed. Default: on for isolated, off for joined. */
	highlight?: boolean;
	/** Files for each side's attachment:// references. */
	beforeAttachments?: AttachmentOptions;
	afterAttachments?: AttachmentOptions;
}

export interface ComparedPart {
	/** JSONPath the two sides were matched by. */
	path: string;
	label: string;
	status: PartStatus;
	/** Share of the part's pixels that differ, 0 to 1. A changed custom_id alone gives 0. */
	changedPixels: number;
	/** The part's before/after sheet as PNG, in the isolated layout. */
	data?: Uint8Array;
	size?: { width: number; height: number };
}

export interface CompareResult {
	kind: PayloadKind;
	layout: "joined" | "isolated";
	/** The before/after sheet as PNG, in the joined layout. */
	data?: Uint8Array;
	size?: { width: number; height: number };
	parts: ComparedPart[];
	validation: { before: ValidationResult; after: ValidationResult };
	notes: string[];
	warnings: RenderWarning[];
}

export class KindMismatchError extends Error {
	readonly code = "KIND_MISMATCH";
}

type Shot = Pick<PreviewPart, "data" | "size">;

const escapeHtml = (text: string): string =>
	text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The JSON a part draws, so edits that leave no visible trace still count as changes. */
function jsonAt(normalized: Normalized, path: string): string {
	const { payload } = normalized;
	if (path === "$") return JSON.stringify(payload);
	if (path === "$.content") return JSON.stringify([payload.content, payload.username]);
	let node: unknown = payload;
	for (const [, key, index] of path.matchAll(/\.(\w+)|\[(\d+)\]/g))
		node = (node as Record<string, unknown> | undefined)?.[key ?? index!];
	return JSON.stringify(node) ?? "";
}

const PALETTE: Record<DiscordTheme, { page: string; text: string; muted: string; line: string }> = {
	dark: { page: "#1e1f22", text: "#f2f3f5", muted: "#b5bac1", line: "#4e5058" },
	light: { page: "#e3e5e8", text: "#060607", muted: "#4e5058", line: "#b5bac1" },
	ash: { page: "#2c2d32", text: "#f3f3f4", muted: "#c5c6ca", line: "#595a63" },
	onyx: { page: "#000000", text: "#d4d5d8", muted: "#96979e", line: "#383940" },
};
const PADDING = 24;
const GAP = 24;

interface SheetOptions {
	theme: DiscordTheme;
	title: string | undefined;
	labels: readonly [string, string] | false;
	scale: number;
	render: PreviewOptions;
}

async function sheet(
	before: Shot | undefined,
	after: Shot | undefined,
	diff: PngDiff | undefined,
	{ theme, title, labels, scale, render: options }: SheetOptions,
): Promise<Required<Shot> & { data: Uint8Array }> {
	const color = PALETTE[theme];
	const empty = (before ?? after)!.size!;
	const outline = ({ x, y, width, height }: Rect) =>
		`<i style="left:${x / scale - 3}px;top:${y / scale - 3}px;width:${width / scale + 6}px;height:${height / scale + 6}px"></i>`;
	const side = (shot: Shot | undefined, label: string | undefined, boxes: Rect[] = []) => {
		const { width, height } = shot?.size ?? empty;
		const box = `style="width:${width}px;height:${height}px"`;
		const picture = shot
			? `<div class="shot" ${box}><img ${box} src="data:image/png;base64,${Buffer.from(shot.data).toString("base64")}" />${boxes.map(outline).join("")}</div>`
			: `<div class="none" ${box}></div>`;
		return `<div>${label ? `<p>${escapeHtml(label)}</p>` : ""}${picture}</div>`;
	};
	const width = (before?.size ?? empty).width + (after?.size ?? empty).width + GAP + PADDING * 2;
	const fontCss = await loadCachedFontCss();
	const html = `<!DOCTYPE html><html><head><meta charset="utf-8" />${fontCss ? `<style>${fontCss.replace(/<\/style/gi, "<\\/style")}</style>` : ""}<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { display: inline-block; }
main { width: ${width}px; padding: ${PADDING}px; background: ${color.page}; color: ${color.text}; font-family: "gg sans", "Noto Sans", "Helvetica Neue", Helvetica, Arial, sans-serif; }
h1 { font-size: 20px; line-height: 24px; font-weight: 600; margin-bottom: 16px; overflow-wrap: anywhere; }
p { font-size: 14px; line-height: 18px; font-weight: 500; color: ${color.muted}; margin-bottom: 8px; }
section { display: flex; align-items: flex-start; gap: ${GAP}px; }
img { display: block; border-radius: 4px; }
.shot { position: relative; }
.shot i { position: absolute; border: 2px solid #f0b232; border-radius: 4px; }
.none { border: 1px dashed ${color.line}; border-radius: 4px; }
</style></head><body><div id="root"><main>${title ? `<h1>${escapeHtml(title)}</h1>` : ""}<section>${side(before, labels ? labels[0] : undefined, diff?.before)}${side(after, labels ? labels[1] : undefined, diff?.after)}</section></main></div></body></html>`;
	const png = await screenshotHtml(html, {
		deviceScaleFactor: scale,
		viewportWidth: Math.ceil(width),
		...(options.installBrowser !== undefined && { installBrowser: options.installBrowser }),
	});
	return {
		data: new Uint8Array(png),
		size: {
			width: Math.round(png.readUInt32BE(16) / scale),
			height: Math.round(png.readUInt32BE(20) / scale),
		},
	};
}

/**
 * Show what a change did to a message or modal. Parts (content, attachments, each embed, each
 * top-level component, the modal) are matched by JSONPath and compared by JSON and by pixels.
 */
export async function compare(
	before: unknown,
	after: unknown,
	options: CompareOptions = {},
): Promise<CompareResult> {
	const {
		layout = "joined",
		title,
		labels = ["Before", "After"],
		highlight = layout === "isolated",
		beforeAttachments,
		afterAttachments,
		...shared
	} = options;
	const beforeInput = normalize(before);
	const afterInput = normalize(after);
	if (beforeInput.kind !== afterInput.kind)
		throw new KindMismatchError(
			`Cannot compare a ${beforeInput.kind} with a ${afterInput.kind}; both sides must be the same kind.`,
		);

	const beforeOptions = { ...shared, ...beforeAttachments };
	const afterOptions = { ...shared, ...afterAttachments };
	const old = await renderParts(before, beforeOptions);
	const now = await renderParts(after, afterOptions);
	const own = afterInput.kind === "message" ? afterInput.message : afterInput.display;
	const sheetOptions: SheetOptions = {
		theme: options.theme ?? own.theme ?? "dark",
		title,
		labels,
		scale: options.scale ?? 2,
		render: shared,
	};

	// The same path can hold two parts: a select's menu is keyed by the select it belongs to.
	const keyOf = (part: PreviewPart) => `${part.path} ${part.label === "open select"}`;
	const oldParts = new Map(old.parts.map((part) => [keyOf(part), part]));
	const newParts = new Map(now.parts.map((part) => [keyOf(part), part]));
	const parts: ComparedPart[] = [];
	for (const key of new Set([...newParts.keys(), ...oldParts.keys()])) {
		const a = oldParts.get(key);
		const b = newParts.get(key);
		const { path, label } = (b ?? a)!;
		const diff =
			a && b ? await diffPngs(a.data as Uint8Array, b.data as Uint8Array, shared) : undefined;
		const status: PartStatus = !a
			? "added"
			: !b
				? "removed"
				: diff!.changed > 0 || jsonAt(beforeInput, path) !== jsonAt(afterInput, path)
					? "changed"
					: "unchanged";
		parts.push({
			path,
			label,
			status,
			changedPixels: diff?.changed ?? 1,
			...(layout === "isolated" && (await sheet(a, b, highlight ? diff : undefined, sheetOptions))),
		});
	}

	const notes = [
		...old.notes.map((note) => `before: ${note}`),
		...now.notes.map((note) => `after: ${note}`),
	];
	if (!parts.some((part) => part.path === "$.content")) {
		const authorOf = (input: Normalized) =>
			input.kind === "message" ? JSON.stringify(input.message.author) : undefined;
		if (authorOf(beforeInput) !== authorOf(afterInput))
			notes.push("The author's name or avatar changed; no part shows it without content.");
	}
	const base = {
		kind: afterInput.kind,
		layout,
		parts,
		validation: { before: old.validation, after: now.validation },
		notes,
		warnings: [...old.warnings, ...now.warnings],
	};
	if (layout === "isolated") return base;

	const a = await render(before, beforeOptions);
	const b = await render(after, afterOptions);
	const diff = highlight
		? await diffPngs(a.data as Uint8Array, b.data as Uint8Array, shared)
		: undefined;
	return { ...base, ...(await sheet(a, b, diff, sheetOptions)) };
}
