import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ModalProps, RenderMessage } from "@previewcord/core";
import { groupEmbeds, ROOT_PATH } from "@previewcord/core";
import { ButtonStyle, ComponentType, type APIReaction } from "discord-api-types/v10";
import { median } from "./diff.js";

export const GEOMETRY_TOLERANCE = 0.55;
export const GALLERY_FIXTURES_WITH_RENDERER_Y = new Set([
	"09-v2-gallery-1-5",
	"10-v2-gallery-6-10",
]);
export const MEASURED_AT = "2026-12-17T12:00:00Z";
export const SENT_AT = "2026-12-17T00:03:00Z";
export const MESSAGE_WIDTH = 1264;

export type Rect = [number, number, number, number];
export type SourceExpectation = [selector: string, index: number, rect: Rect];

export interface SourceCase {
	kind: "message" | "modal";
	id: string;
	fixture?: string;
	grouped?: boolean;
	expect: SourceExpectation[];
	li?: [number, number];
	box?: [number, number];
	modal?: ModalProps["modal"];
	options?: { errors?: Record<string, string> };
}

export interface GeometryTarget {
	path?: string;
	selector?: string;
	index?: number;
	text?: string;
	parent?: number;
	root?: "message" | "modal";
}

export type Mapping = { target: GeometryTarget; note: string } | { excluded: string };

export interface GeometryRow {
	selector: string;
	index: number;
	expected: Rect;
	actual?: Rect;
	error?: number;
	diffs?: Rect;
	pass?: boolean;
	target?: GeometryTarget;
	mapping?: string;
	excluded?: string;
}

export interface FixtureGeometryResult {
	id: string;
	kind: "message" | "modal";
	rows: GeometryRow[];
	compared: number;
	excluded: number;
	missing: number;
	failed: number;
	worst: number | null;
	median: number | null;
}

interface RawFixture {
	message?: Record<string, unknown>;
	edit?: Record<string, unknown>;
	files?: { name: string; path: string }[];
	reactions?: string[];
	mentioned?: boolean;
	interaction?: { name: string; user: { name: string; id?: string; color?: number } };
	modal?: ModalProps["modal"];
}

const IDS = { CHANNEL: "1", BOT: "2", USER: "3", ROLE: "4" } as const;
/** The names the rival's fixtures resolve those IDs to. */
const MENTIONS = {
	channels: { [IDS.CHANNEL]: "general" },
	users: { [IDS.BOT]: "Testing Application", [IDS.USER]: "elyxirbot" },
	roles: { [IDS.ROLE]: { name: "Test Role", color: 0xe91e63 } },
};
const SELECT_TYPES = new Set<number>([
	ComponentType.StringSelect,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
]);

function arrayLiteral(source: string): string {
	const start = source.indexOf("const CASES");
	if (start < 0) throw new Error("CASES was not found");
	const open = source.indexOf("[", source.indexOf("=", start));
	let depth = 0;
	let quote = "";
	let escaped = false;
	for (let i = open; i < source.length; i++) {
		const char = source[i]!;
		if (quote) {
			if (escaped) escaped = false;
			else if (char === "\\") escaped = true;
			else if (char === quote) quote = "";
			continue;
		}
		if (char === '"' || char === "'" || char === "`") {
			quote = char;
			continue;
		}
		if (char === "[") depth++;
		if (char === "]") {
			depth--;
			if (depth === 0) return source.slice(open, i + 1);
		}
	}
	throw new Error("CASES has no closing bracket");
}

export function parseGeometryCases(source: string, kind: SourceCase["kind"]): SourceCase[] {
	const lines = (n: number) => Array.from({ length: n }, (_, i) => `Line ${i + 1}`).join("\n");
	const paragraph = (value: string): ModalProps["modal"] => ({
		custom_id: "p",
		title: "Paragraph",
		components: [
			{
				type: ComponentType.Label,
				label: "Text",
				component: { type: ComponentType.TextInput, custom_id: "t", style: 2, value },
			},
		],
	});
	const evaluate = new Function("lines", "paragraph", `return (${arrayLiteral(source)})`) as (
		lines: (n: number) => string,
		paragraph: (value: string) => ModalProps["modal"],
	) => Array<Omit<SourceCase, "kind" | "id"> & { name?: string }>;
	return evaluate(lines, paragraph).map((c) => ({
		...c,
		kind,
		id: kind === "message" ? c.fixture! : c.name!,
	}));
}

export async function loadRivalCases(
	rivalDir: string,
): Promise<{ commit: string; cases: SourceCase[] }> {
	const [{ stdout }, messageSource, modalSource] = await Promise.all([
		promisify(execFile)("git", ["-C", rivalDir, "rev-parse", "HEAD"]),
		readFile(join(rivalDir, "test/geometry.test.ts"), "utf8"),
		readFile(join(rivalDir, "test/modal-geometry.test.ts"), "utf8"),
	]);
	const cases = [
		...parseGeometryCases(messageSource, "message"),
		...parseGeometryCases(modalSource, "modal"),
	].filter((c) => !GALLERY_FIXTURES_WITH_RENDERER_Y.has(c.fixture ?? ""));
	return { commit: stdout.trim(), cases };
}

async function readFixture(rivalDir: string, name: string, modal = false): Promise<RawFixture> {
	const file = join(rivalDir, "test/fixtures", ...(modal ? ["modals"] : []), `${name}.json`);
	const raw = await readFile(file, "utf8");
	return JSON.parse(
		raw.replace(/\{\{(CHANNEL|BOT|USER|ROLE)\}\}/g, (_, key: keyof typeof IDS) => IDS[key]),
	) as RawFixture;
}

function mime(name: string): string {
	if (name.endsWith(".png")) return "image/png";
	if (name.endsWith(".txt")) return "text/plain";
	return "application/octet-stream";
}

function reaction(name: string): APIReaction {
	return {
		emoji: { name, id: null, animated: false },
		count: 1,
		count_details: { burst: 0, normal: 1 },
		me: false,
		me_burst: false,
		burst_colors: [],
	};
}

export async function rivalMessage(
	rivalDir: string,
	sourceCase: SourceCase,
): Promise<{ data: RenderMessage; grouped: boolean }> {
	const fixture = await readFixture(rivalDir, sourceCase.fixture!);
	const message = { ...fixture.message, ...fixture.edit } as Record<string, unknown>;
	delete message.allowed_mentions;
	const files: { name: string; url: string }[] = [];
	const sizes = new Map<string, number>();
	for (const file of fixture.files ?? []) {
		const bytes = await readFile(join(rivalDir, "test/fixtures", file.path));
		files.push({
			name: file.name,
			url: `data:${mime(file.name)};base64,${bytes.toString("base64")}`,
		});
		sizes.set(file.name, bytes.byteLength);
	}
	const attachments = (
		message.attachments as { id: string | number; filename: string; size?: number }[] | undefined
	)?.map((a) => ({
		...a,
		id: String(a.id),
		...(sizes.has(a.filename) ? { size: sizes.get(a.filename) } : {}),
	}));
	const grouped = sourceCase.grouped ?? false;
	const data: RenderMessage = {
		...message,
		attachments,
		files,
		author: { name: "Testing Application", bot: true },
		timestamp: SENT_AT,
		now: MEASURED_AT,
		timeZone: "UTC",
		locale: "en-GB",
		theme: "ash",
		width: MESSAGE_WIDTH,
		...(fixture.edit ? { edited_timestamp: SENT_AT } : {}),
		...(fixture.reactions ? { reactions: fixture.reactions.map(reaction) } : {}),
		...(fixture.interaction
			? {
					interaction: {
						name: fixture.interaction.name,
						user: {
							name: fixture.interaction.user.name,
							bot: false,
							color: fixture.interaction.user.color,
						},
					},
				}
			: {}),
		mentions: MENTIONS,
	} as RenderMessage;
	return { data, grouped };
}

export async function rivalModal(rivalDir: string, sourceCase: SourceCase): Promise<ModalProps> {
	const fixture = sourceCase.fixture
		? await readFixture(rivalDir, sourceCase.fixture, true)
		: undefined;
	const modal = sourceCase.modal ?? fixture?.modal;
	if (!modal) throw new Error(`${sourceCase.id}: no modal payload`);
	const errors = Object.fromEntries(
		Object.entries(sourceCase.options?.errors ?? {}).map(([key, value]) => [
			key,
			value || "This field is required.",
		]),
	);
	return {
		modal,
		theme: "ash",
		application: { name: "Testing Application" },
		mentions: MENTIONS,
		...(Object.keys(errors).length ? { state: { errors } } : {}),
	};
}

interface ComponentOption {
	label?: string | undefined;
	default?: boolean;
	description?: string | null | undefined;
	emoji?: unknown;
}

interface ComponentShape {
	type?: number;
	components?: ComponentShape[];
	accessory?: ComponentShape;
	component?: ComponentShape;
	items?: ComponentShape[];
	groups?: { components?: ComponentShape[] }[];
	options?: ComponentOption[];
	default_values?: { id: string; type: string }[];
	emoji?: unknown;
	style?: number;
	label?: string | undefined;
	description?: string | null | undefined;
	spoiler?: boolean;
	expanded?: boolean;
	placeholder?: string;
	max_values?: number;
	required?: boolean;
	default?: boolean | number;
}

interface ComponentEntry {
	component: ComponentShape;
	path: string;
}

function walkComponents(
	components: ComponentShape[] | undefined,
	base: string,
	out: ComponentEntry[] = [],
): ComponentEntry[] {
	for (const [i, component] of (components ?? []).entries()) {
		if (!component || typeof component.type !== "number") continue;
		const path = `${base}.components[${i}]`;
		out.push({ component, path });
		if (Array.isArray(component.components)) walkComponents(component.components, path, out);
		if (component.type === ComponentType.MediaGallery) {
			for (const [j, item] of (component.items ?? []).entries()) {
				out.push({ component: item, path: `${path}.items[${j}]` });
			}
		}
		if (component.accessory) {
			const accessoryPath = `${path}.accessory`;
			out.push({ component: component.accessory, path: accessoryPath });
			if (Array.isArray(component.accessory.components))
				walkComponents(component.accessory.components, accessoryPath, out);
		}
		if (component.type === ComponentType.Collapsible) {
			for (const [j, item] of (component.items ?? []).entries()) {
				if (Array.isArray(item?.components))
					walkComponents(item.components, `${path}.items[${j}]`, out);
			}
		}
		for (const [j, group] of (component.groups ?? []).entries()) {
			if (Array.isArray(group?.components))
				walkComponents(group.components, `${path}.groups[${j}]`, out);
		}
	}
	return out;
}

function entries(data: RenderMessage): ComponentEntry[] {
	return walkComponents(data.components as unknown as ComponentShape[], ROOT_PATH);
}

function ofType(data: RenderMessage, type: number): ComponentEntry[] {
	return entries(data).filter((entry) => entry.component.type === type);
}

function selects(data: RenderMessage): ComponentEntry[] {
	return entries(data).filter((entry) => SELECT_TYPES.has(entry.component.type ?? -1));
}

function at(
	path: string,
	selector?: string,
	index?: number,
	text?: string,
	parent?: number,
): GeometryTarget {
	return {
		path,
		...(selector ? { selector } : {}),
		...(index === undefined ? {} : { index }),
		...(text === undefined ? {} : { text }),
		...(parent === undefined ? {} : { parent }),
	};
}

function mapped(target: GeometryTarget, note = "payload node"): Mapping {
	return { target, note };
}

function excluded(reason: string): Mapping {
	return { excluded: reason };
}

function galleryItems(data: RenderMessage): GeometryTarget[] {
	return ofType(data, ComponentType.MediaGallery).flatMap(({ component, path }) =>
		(component.items ?? []).map((_: unknown, i: number) => at(`${path}.items[${i}]`)),
	);
}

function collapsibleItems(data: RenderMessage): ComponentEntry[] {
	return ofType(data, ComponentType.Collapsible).flatMap(({ component, path }) =>
		(component.items ?? []).map((item, i) => ({
			component: item,
			path: `${path}.items[${i}]`,
		})),
	);
}

function mentionLabels(data: RenderMessage): string[] {
	const content = data.content ?? "";
	return [...content.matchAll(/<(?:@&?|#)([1-4])>/g)].map((match) => {
		if (match[0].startsWith("<#")) return "general";
		return (
			{ "2": "@Testing Application", "3": "@elyxirbot", "4": "@Test Role" }[match[1]!] ?? "unknown"
		);
	});
}

function resolvedEntity(value: { id: string; type: string }): string {
	if (value.type === "channel") return "general";
	if (value.type === "role") return "Test Role";
	return value.id === IDS.BOT ? "Testing Application" : "elyxirbot";
}

function stringDefaults(entry: ComponentEntry): ComponentOption[] {
	return (entry.component.options ?? []).filter((option) => option.default);
}

function mapMessage(data: RenderMessage, selector: string, index: number): Mapping {
	const v2 = ((data.flags ?? 0) & (1 << 15)) !== 0;
	if (selector === ".message-content")
		return excluded(
			"the rival's full-row message-content rectangle has no equivalent single previewcord node",
		);
	if (
		selector.startsWith(".message-content ") ||
		[
			"a.anchor",
			".mention",
			".md-timestamp",
			".emoji-container",
			".emoji-container.jumbo",
			"pre",
			".spoiler",
			".blockquote-container",
		].includes(selector)
	) {
		const base = "$.content";
		if (selector === ".blockquote-container")
			return mapped(at(base, "blockquote", 0, undefined, 1), "content node, blockquote container");
		if (selector === ".spoiler")
			return mapped(at(base, 'span[aria-label="Spoiler"]', index), "content node, inline spoiler");
		if (selector === "pre") return mapped(at(base, "pre", index), "content node, code block");
		if (selector === "a.anchor") return mapped(at(base, "a", index), "content node, links");
		if (selector === ".mention") {
			const label = mentionLabels(data)[index];
			return label
				? mapped(at(base, "span", 0, label), "content node, resolved mention")
				: excluded("mention label could not be resolved");
		}
		if (selector === ".md-timestamp")
			return mapped(at(base, "span[title]", index), "content node, markdown timestamp");
		if (selector === ".emoji-container" || selector === ".emoji-container.jumbo")
			return mapped(at(base, 'img[data-type="emoji"]', index), "content node, emoji image");
		const descendant = selector.replace(".message-content ", "").replace("code.inline", "code");
		return mapped(at(base, descendant, index), "content node, markdown descendant");
	}
	if (selector === ".edited-ts")
		return mapped(at("$.content", "span[title]", 0, "(edited)"), "content node, edited marker");
	if (selector === "article") {
		const groups = groupEmbeds(data.embeds ?? []);
		const group = groups[index];
		return group
			? mapped(at(`$.embeds[${group.index}]`), "embed payload node")
			: excluded("embed group does not exist");
	}
	if (selector === ".embed-author") return mapped(at("$.embeds[0].author"));
	if (selector === ".embed-title") return mapped(at("$.embeds[0].title"));
	if (selector === ".embed-description") return mapped(at("$.embeds[0].description"));
	if (selector === ".embed-fields")
		return mapped(
			at("$.embeds[0].fields[0]", undefined, undefined, undefined, 1),
			"parent of the first embed field",
		);
	if (selector === ".embed-field") return mapped(at(`$.embeds[0].fields[${index}]`));
	if (selector === ".embed-image img") return mapped(at("$.embeds[0].image"));
	if (selector === ".embed-thumbnail img") return mapped(at("$.embeds[0].thumbnail"));
	if (selector === ".embed-footer") return mapped(at("$.embeds[0].footer"));
	if (selector === ".embed-footer-separator")
		return mapped(at("$.embeds[0].footer", "> span > span", 0), "footer node, timestamp separator");
	if (selector === ".gallery" && data.embeds?.length)
		return mapped(
			at("$.embeds[0].image", undefined, undefined, undefined, 1),
			"parent of the first merged embed image",
		);
	if ((selector === ".gallery .tile" || selector === ".tile") && data.embeds?.length) {
		const images = groupEmbeds(data.embeds).flatMap((group) =>
			group.images.map((image) => image.index),
		);
		return images[index] === undefined
			? excluded("merged image does not exist")
			: mapped(at(`$.embeds[${images[index]}].image`), "merged embed image payload node");
	}
	if (selector === ".button" || selector === ".action-row .button") {
		const buttons =
			selector === ".action-row .button"
				? ofType(data, ComponentType.ActionRow).flatMap((row) =>
						(row.component.components ?? [])
							.map((component: ComponentShape, i: number) => ({
								component,
								path: `${row.path}.components[${i}]`,
							}))
							.filter((entry: ComponentEntry) => entry.component.type === ComponentType.Button),
					)
				: ofType(data, ComponentType.Button);
		return buttons[index]
			? mapped(at(buttons[index].path), "button payload node")
			: excluded("button does not exist");
	}
	if (selector === ".button img") {
		const buttons = ofType(data, ComponentType.Button).filter((entry) => entry.component.emoji);
		return buttons[index]
			? mapped(at(buttons[index].path, 'img[data-type="emoji"]'), "button node, emoji")
			: excluded("button emoji does not exist");
	}
	if (selector === ".launch-icon") {
		const links = ofType(data, ComponentType.Button).filter(
			(entry) => entry.component.style === ButtonStyle.Link,
		);
		return links[index]
			? mapped(at(links[index].path, "svg", -1), "link-button node, launch icon")
			: excluded("link button does not exist");
	}
	if (selector === ".button.overflow" || selector === ".button.overflow .overflow-icon") {
		const menus = ofType(data, ComponentType.OverflowMenu);
		return menus[index]
			? mapped(
					at(menus[index].path, selector.includes("overflow-icon") ? "svg" : undefined),
					"overflow-menu node or its icon",
				)
			: excluded("overflow menu does not exist");
	}
	if (selector === ".select") {
		const rows = selects(data);
		return rows[index]
			? mapped(at(rows[index].path), "select payload node")
			: excluded("select does not exist");
	}
	if (selector === ".select .placeholder" || selector === ".search-placeholder") {
		const rows = selects(data).filter(
			(entry) =>
				!stringDefaults(entry).length &&
				!entry.component.default_values?.length &&
				(selector !== ".search-placeholder" || entry.component.type !== ComponentType.StringSelect),
		);
		const row = rows[selector === ".search-placeholder" ? 0 : index];
		return row
			? mapped(at(row.path, "> div > span:first-child"), "select node, placeholder")
			: excluded("placeholder does not exist");
	}
	if (selector === ".select .option img") {
		const rows = selects(data).filter((entry) =>
			stringDefaults(entry).some((option) => option.emoji),
		);
		return rows[index]
			? mapped(at(rows[index].path, 'img[data-type="emoji"]'), "selected option emoji")
			: excluded("selected option emoji does not exist");
	}
	if (selector === ".option-label" || selector === ".select .option-label") {
		const defaults = selects(data).flatMap((entry) =>
			stringDefaults(entry).map((option) => ({ entry, option })),
		);
		const row = defaults[index];
		return row
			? mapped(
					at(row.entry.path, "> div > span:first-child > span", 0, row.option.label),
					"selected option label",
				)
			: excluded("selected option label does not exist");
	}
	if (selector === ".select svg") {
		const targets = selects(data).flatMap((entry) => {
			const chosen = stringDefaults(entry).length > 0;
			const count =
				chosen &&
				entry.component.type !== ComponentType.StringSelect &&
				(entry.component.max_values ?? 1) === 1
					? 2
					: 1;
			return Array.from({ length: count }, (_, i) => at(entry.path, "svg", i));
		});
		return targets[index]
			? mapped(targets[index], "select node, SVG icons in document order")
			: excluded("select SVG does not exist");
	}
	if (selector === ".select .tag") {
		const tags = selects(data).flatMap((entry) =>
			(entry.component.max_values ?? 1) > 1
				? stringDefaults(entry).map((option) => ({ entry, option }))
				: [],
		);
		const tag = tags[index];
		return tag
			? mapped(
					at(tag.entry.path, "> div > span:first-child > span", 0, tag.option.label),
					"selected string-option tag",
				)
			: excluded("selected tag does not exist");
	}
	if (selector === ".pill-item") {
		const pills = selects(data).flatMap((entry) =>
			(entry.component.max_values ?? 1) > 1
				? (entry.component.default_values ?? []).map((value: { id: string; type: string }) => ({
						entry,
						value,
					}))
				: [],
		);
		const pill = pills[index];
		return pill
			? mapped(
					at(pill.entry.path, "> div > span:first-child > span", 0, resolvedEntity(pill.value)),
					"selected entity pill",
				)
			: excluded("entity pill does not exist");
	}
	if (selector === ".pills-input") {
		const rows = selects(data).filter(
			(entry) => (entry.component.max_values ?? 1) > 1 && entry.component.default_values?.length,
		);
		return rows[index]
			? mapped(at(rows[index].path, "input"), "multi-select, the input after the pills")
			: excluded("pills input does not exist");
	}
	if (selector === ".value-icon") {
		const rows = selects(data).filter(
			(entry) =>
				(entry.component.max_values ?? 1) === 1 &&
				(stringDefaults(entry).length || entry.component.default_values?.length),
		);
		return rows[index]
			? mapped(
					at(rows[index].path, "> div > span:first-child > *:first-child"),
					"selected value icon",
				)
			: excluded("selected value icon does not exist");
	}
	if (selector === ".select .clear") {
		const rows = selects(data).filter(
			(entry) =>
				(entry.component.max_values ?? 1) === 1 &&
				(entry.component.default_values?.length || stringDefaults(entry).length),
		);
		return rows[index]
			? mapped(at(rows[index].path, "> div > span:last-child svg", 0), "single-value clear icon")
			: excluded("clear icon does not exist");
	}
	if (selector === ".v2") {
		const first = entries(data)[0];
		return first
			? mapped(
					at(first.path, undefined, undefined, undefined, 1),
					"parent of the first top-level V2 component",
				)
			: excluded("V2 root does not exist");
	}
	if (selector === ".v2-container") {
		const rows = ofType(data, ComponentType.Container);
		return rows[index] ? mapped(at(rows[index].path)) : excluded("container does not exist");
	}
	if (selector === ".v2 h1")
		return mapped(
			at(ofType(data, ComponentType.TextDisplay)[0]?.path ?? "", "h1", index),
			"V2 text node, heading",
		);
	if (selector === ".v2 > .v2-text") {
		const rows = ((data.components as unknown as ComponentShape[] | undefined) ?? [])
			.map((component, i) => ({ component, path: `$.components[${i}]` }))
			.filter((entry) => entry.component.type === ComponentType.TextDisplay);
		return rows[index]
			? mapped(at(rows[index].path))
			: excluded("top-level text display does not exist");
	}
	if (selector === ".v2-section") {
		const rows = ofType(data, ComponentType.Section);
		return rows[index] ? mapped(at(rows[index].path)) : excluded("section does not exist");
	}
	if (selector === ".v2-accessory") {
		const rows = ofType(data, ComponentType.Section).filter((entry) => entry.component.accessory);
		return rows[index]
			? mapped(at(`${rows[index].path}.accessory`), "section accessory payload node")
			: excluded("section accessory does not exist");
	}
	if (selector === ".v2-text-children > *") {
		const section = ofType(data, ComponentType.Section)[0];
		return section?.component.components?.[index]
			? mapped(at(`${section.path}.components[${index}]`), "text display within the first section")
			: excluded("section text display does not exist");
	}
	if (selector === ".v2-separator") {
		const rows = ofType(data, ComponentType.Separator);
		return rows[index]
			? mapped(at(rows[index].path, "> div", 0), "the line inside the separator payload node")
			: excluded("separator does not exist");
	}
	if (selector === ".v2-thumbnail") {
		const rows = ofType(data, ComponentType.Thumbnail);
		return rows[index] ? mapped(at(rows[index].path)) : excluded("thumbnail does not exist");
	}
	if (selector === ".gallery") {
		const rows = ofType(data, ComponentType.MediaGallery);
		return rows[index]
			? mapped(at(rows[index].path), "media-gallery payload node")
			: excluded("media gallery does not exist");
	}
	if (
		[
			".tile",
			".row3 .tile",
			".grid2 .tile",
			".grid3 .tile",
			".gallery .tile",
			".gallery .single img",
		].includes(selector)
	) {
		if (!v2) return excluded("gallery is not a Components V2 gallery");
		const tiles = galleryItems(data);
		return tiles[index]
			? mapped(tiles[index], "media-gallery item payload node")
			: excluded("gallery item does not exist");
	}
	if (selector === ".gallery img") {
		if (v2) {
			const tiles = galleryItems(data);
			return tiles[index]
				? mapped(tiles[index], "media-gallery item payload node")
				: excluded("gallery item does not exist");
		}
		return mapped(at(`$.attachments[${index}]`), "image attachment payload node");
	}
	if (selector === ".file-card") {
		if (v2) {
			const rows = ofType(data, ComponentType.File);
			return rows[index] ? mapped(at(rows[index].path)) : excluded("V2 file does not exist");
		}
		return mapped(at(`$.attachments[${index}]`), "file attachment payload node");
	}
	if (selector === ".file-icon") {
		const path = v2 ? ofType(data, ComponentType.File)[index]?.path : `$.attachments[${index}]`;
		return path
			? mapped(at(path, ":is(img,svg)", 0), "file node, file-type icon")
			: excluded("file icon does not exist");
	}
	if (selector === ".file-name") {
		const path = v2 ? ofType(data, ComponentType.File)[index]?.path : `$.attachments[${index}]`;
		return path
			? mapped(at(path, "a", 0, undefined, 1), "file node, filename row")
			: excluded("filename does not exist");
	}
	if (selector === ".file-size") {
		const path = v2 ? ofType(data, ComponentType.File)[index]?.path : `$.attachments[${index}]`;
		return path
			? mapped(at(path, "> div > div > div", 1), "file node, formatted size")
			: excluded("file size does not exist");
	}
	if (selector === ".text-preview")
		return mapped(
			at("$.attachments[1]"),
			"text attachment node; previewcord draws a file card instead of a text preview",
		);
	if (selector.startsWith(".text-preview "))
		return excluded("the text preview's inner parts have no data-dp-path target");
	if ([".reaction", ".reaction-count", ".add-reaction"].includes(selector))
		return excluded("reaction elements have no data-dp-path in previewcord");
	if (selector === ".spoiler-box" || selector === ".spoiler-warning") {
		if (v2) {
			const spoilers = entries(data).filter((entry) => entry.component.spoiler);
			const spoiler = spoilers[index];
			return spoiler
				? mapped(
						at(
							spoiler.path,
							selector === ".spoiler-warning" ? "span" : undefined,
							0,
							selector === ".spoiler-warning" ? "Spoiler" : undefined,
						),
						"spoilered payload node or its warning pill",
					)
				: excluded("V2 spoiler does not exist");
		}
		const spoilers = (data.attachments ?? []).flatMap((attachment, i) =>
			attachment.filename?.startsWith("SPOILER_") ||
			(attachment as unknown as { is_spoiler?: boolean }).is_spoiler ||
			((attachment as unknown as { flags?: number }).flags ?? 0) & (1 << 3)
				? [i]
				: [],
		);
		const attachment = spoilers[index];
		return attachment === undefined
			? excluded("spoilered attachment does not exist")
			: mapped(
					at(
						`$.attachments[${attachment}]`,
						selector === ".spoiler-warning" ? "span" : undefined,
						0,
						selector === ".spoiler-warning" ? "Spoiler" : undefined,
					),
					"spoilered attachment or its warning pill",
				);
	}
	if (selector === ".v2-collapsible") {
		const rows = ofType(data, ComponentType.Collapsible);
		return rows[index] ? mapped(at(rows[index].path)) : excluded("collapsible does not exist");
	}
	if (selector === ".collapsible-item") {
		const rows = collapsibleItems(data);
		return rows[index]
			? mapped(at(rows[index].path), "collapsible item payload node")
			: excluded("collapsible item does not exist");
	}
	if (selector === ".collapsible-label" || selector === ".collapsible-desc") {
		const rows = collapsibleItems(data).filter(
			(entry) => selector === ".collapsible-label" || entry.component.description,
		);
		const row = rows[index];
		return row
			? mapped(
					at(
						row.path,
						'[role="button"] > div > div',
						selector === ".collapsible-label" ? 0 : 1,
						undefined,
						selector === ".collapsible-label" ? 1 : undefined,
					),
					"collapsible item label or description container",
				)
			: excluded("collapsible label or description does not exist");
	}
	if (selector === ".collapsible-chevron svg") {
		const rows = collapsibleItems(data);
		return rows[index]
			? mapped(at(rows[index].path, '[role="button"] svg', 0), "collapsible item chevron")
			: excluded("collapsible chevron does not exist");
	}
	if (selector === ".collapsible-body") {
		const rows = collapsibleItems(data).filter((entry) => entry.component.expanded);
		return rows[index]
			? mapped(at(rows[index].path, '[role="group"]', 0), "expanded collapsible body")
			: excluded("collapsible body does not exist");
	}
	return excluded("preview-only message chrome has no data-dp-path target");
}

function modalRows(modal: ModalProps["modal"]): ComponentEntry[] {
	return ((modal.components as unknown as ComponentShape[] | undefined) ?? []).map(
		(component, i) => ({
			component,
			path: `$.components[${i}]`,
		}),
	);
}

function modalControls(modal: ModalProps["modal"], types: Set<number>): ComponentEntry[] {
	return modalRows(modal).flatMap((row) => {
		if (
			row.component.type === ComponentType.Label &&
			types.has(row.component.component?.type ?? -1)
		) {
			return [{ component: row.component.component!, path: `${row.path}.component` }];
		}
		if (row.component.type === ComponentType.ActionRow) {
			return (row.component.components ?? [])
				.map((child, i) => ({
					component: child,
					path: `${row.path}.components[${i}]`,
				}))
				.filter((entry) => types.has(entry.component.type ?? -1));
		}
		return [];
	});
}

function modalLabels(modal: ModalProps["modal"]): ComponentEntry[] {
	return modalRows(modal).filter(
		(row) =>
			(row.component.type === ComponentType.Label &&
				row.component.component?.type !== ComponentType.Checkbox) ||
			(row.component.type === ComponentType.ActionRow &&
				row.component.components?.[0]?.type === ComponentType.TextInput),
	);
}

function modalOptions(modal: ModalProps["modal"]): ComponentEntry[] {
	return modalRows(modal).flatMap((row): ComponentEntry[] => {
		if (row.component.type !== ComponentType.Label) return [];
		const child = row.component.component;
		if (child?.type === ComponentType.RadioGroup || child?.type === ComponentType.CheckboxGroup) {
			return (child.options ?? []).map((option, i) => ({
				component: option,
				path: `${row.path}.component.options[${i}]`,
			}));
		}
		if (child?.type === ComponentType.Checkbox)
			return [
				{
					component: {
						...child,
						label: row.component.label,
						description: row.component.description,
					},
					path: row.path,
				},
			];
		return [];
	});
}

function modalOptionType(modal: ModalProps["modal"], path: string): number | undefined {
	const top = Number(/^\$\.components\[(\d+)\]/.exec(path)?.[1]);
	return (modal.components[top] as unknown as ComponentShape)?.component?.type;
}

function mapModal(modal: ModalProps["modal"], selector: string, index: number): Mapping {
	if (selector === ".m-title") return mapped(at("$.title"), "modal title payload node");
	if (selector === ".m-components > *") {
		const rows = modalRows(modal);
		return rows[index]
			? mapped(at(rows[index].path), "top-level modal component")
			: excluded("modal component does not exist");
	}
	if (selector === ".m-components")
		return mapped(
			at("$.components[0]", undefined, undefined, undefined, 1),
			"parent of the first modal component",
		);
	if (selector === ".m-label") {
		const rows = modalLabels(modal);
		const row = rows[index];
		return row
			? mapped(
					at(
						row.path,
						row.component.type === ComponentType.ActionRow
							? "> div > div:first-child"
							: "> div:first-child",
					),
					"label within the modal component",
				)
			: excluded("modal label does not exist");
	}
	if (selector === ".m-description") {
		const rows = modalLabels(modal).filter((row) => row.component.description);
		return rows[index]
			? mapped(at(rows[index].path, "> div", 1), "description within the modal component")
			: excluded("modal description does not exist");
	}
	if (selector === ".m-error") {
		const rows = modalLabels(modal).filter(
			(row) => row.component.label === "Summary" || row.component.label === "Steps to reproduce",
		);
		return rows[index]
			? mapped(
					at(rows[index].path, "> div:first-child > span", 0),
					"validation message within the label",
				)
			: excluded("modal error does not exist");
	}
	if (selector === ".m-input-wrap") {
		const rows = modalControls(modal, new Set([ComponentType.TextInput]));
		return rows[index]
			? mapped(
					at(rows[index].path, "> div:last-child"),
					"text-input control within its payload node",
				)
			: excluded("text input does not exist");
	}
	if (selector === ".m-text") {
		const rows = modalRows(modal).filter((row) => row.component.type === ComponentType.TextDisplay);
		return rows[index]
			? mapped(at(rows[index].path), "modal text-display payload node")
			: excluded("modal text display does not exist");
	}
	if (selector === ".m-text h1" || selector === ".m-text h2") {
		const rows = modalRows(modal).filter((row) => row.component.type === ComponentType.TextDisplay);
		return rows[0]
			? mapped(
					at(rows[0].path, selector.endsWith("h1") ? "h1" : "h2", index),
					"modal text node, heading",
				)
			: excluded("modal text heading does not exist");
	}
	if (selector === ".select") {
		const rows = modalControls(modal, SELECT_TYPES);
		return rows[index]
			? mapped(at(rows[index].path), "modal select payload node")
			: excluded("modal select does not exist");
	}
	if (selector === ".select .placeholder") {
		const rows = modalControls(modal, SELECT_TYPES).filter(
			(row) => !stringDefaults(row).length && !row.component.default_values?.length,
		);
		return rows[index]
			? mapped(
					at(rows[index].path, "span", 0, rows[index].component.placeholder ?? "Make a selection"),
					"modal select placeholder",
				)
			: excluded("modal placeholder does not exist");
	}
	if (selector === ".select .tag") {
		const tags = modalControls(modal, SELECT_TYPES).flatMap((entry) =>
			(entry.component.max_values ?? 1) > 1
				? stringDefaults(entry).map((option) => ({ entry, option }))
				: [],
		);
		const tag = tags[index];
		return tag
			? mapped(
					at(tag.entry.path, "> div > span:first-child > span", 0, tag.option.label),
					"modal selected string-option tag",
				)
			: excluded("modal selected tag does not exist");
	}
	if (selector === ".select .option img") {
		const rows = modalControls(modal, SELECT_TYPES).filter((entry) =>
			stringDefaults(entry).some((option) => option.emoji),
		);
		return rows[index]
			? mapped(at(rows[index].path, 'img[data-type="emoji"]'), "modal selected option emoji")
			: excluded("modal selected emoji does not exist");
	}
	if (selector === ".option-label") {
		const defaults = modalControls(modal, SELECT_TYPES).flatMap((entry) =>
			stringDefaults(entry).map((option) => ({ entry, option })),
		);
		const row = defaults[index];
		return row
			? mapped(
					at(row.entry.path, "> div > span:first-child > span", 0, row.option.label),
					"modal selected option label",
				)
			: excluded("modal selected option label does not exist");
	}
	if (selector === ".value-icon" || selector === ".select .clear") {
		const rows = modalControls(modal, SELECT_TYPES).filter(
			(row) => (row.component.max_values ?? 1) === 1 && row.component.default_values?.length,
		);
		const clear = selector === ".select .clear";
		return rows[index]
			? mapped(
					at(
						rows[index].path,
						clear ? "> div > span:last-child svg" : "> div > span:first-child > *:first-child",
						clear ? 0 : undefined,
					),
					clear ? "modal single-value clear icon" : "modal selected value icon",
				)
			: excluded("modal selected value does not exist");
	}
	if (selector === ".pill-item") {
		const pills = modalControls(modal, SELECT_TYPES).flatMap((entry) =>
			(entry.component.max_values ?? 1) > 1
				? (entry.component.default_values ?? []).map((value: { id: string; type: string }) => ({
						entry,
						value,
					}))
				: [],
		);
		const pill = pills[index];
		return pill
			? mapped(
					at(pill.entry.path, "> div > span:first-child > span", 0, resolvedEntity(pill.value)),
					"modal selected entity pill",
				)
			: excluded("modal entity pill does not exist");
	}
	if (selector === ".pills-input") {
		const rows = modalControls(modal, SELECT_TYPES).filter(
			(row) => (row.component.max_values ?? 1) > 1 && row.component.default_values?.length,
		);
		return rows[index]
			? mapped(at(rows[index].path, "input"), "modal multi-select, the input after the pills")
			: excluded("modal pills input does not exist");
	}
	if (selector === ".m-option") {
		const rows = modalOptions(modal);
		return rows[index]
			? mapped(at(rows[index].path), "radio/checkbox option payload node")
			: excluded("modal option does not exist");
	}
	if (selector === ".m-radio" || selector === ".m-check") {
		const wanted = selector === ".m-radio" ? ComponentType.RadioGroup : undefined;
		const rows = modalOptions(modal).filter((row) => {
			const type = modalOptionType(modal, row.path);
			return wanted
				? type === wanted
				: type === ComponentType.CheckboxGroup || type === ComponentType.Checkbox;
		});
		const row = rows[index];
		return row
			? mapped(
					at(row.path, wanted ? "svg" : "span[aria-hidden]", 0),
					wanted ? "radio option indicator" : "checkbox option indicator",
				)
			: excluded("choice indicator does not exist");
	}
	if (selector === ".m-option-label") {
		const rows = modalOptions(modal);
		const row = rows[index];
		return row
			? mapped(at(row.path, "span", 0, row.component.label), "option label")
			: excluded("option label does not exist");
	}
	if (selector === ".m-option-desc") {
		const rows = modalOptions(modal).filter((row) => row.component.description);
		const row = rows[index];
		return row
			? mapped(at(row.path, "div", 0, row.component.description ?? undefined), "option description")
			: excluded("option description does not exist");
	}
	if (selector === ".m-upload") {
		const rows = modalControls(modal, new Set([ComponentType.FileUpload]));
		return rows[index]
			? mapped(at(rows[index].path), "file-upload payload node")
			: excluded("file upload does not exist");
	}
	if (selector === ".m-upload-text" || selector === ".m-upload-hint") {
		const rows = modalControls(modal, new Set([ComponentType.FileUpload]));
		const row = rows[index];
		if (!row) return excluded("file-upload text does not exist");
		const max = row.component.max_values ?? 1;
		const text =
			selector === ".m-upload-text"
				? `Drop ${max === 1 ? "file" : "files"} here or browse`
				: max === 1
					? "Upload a file under 10 MB."
					: `Upload up to ${max} files under 10 MB.`;
		return mapped(
			at(row.path, "div", 0, text),
			"file-upload text; previewcord's hint is fixed at 10 MB",
		);
	}
	if (
		[
			".m-color",
			".m-swatch",
			".m-color-value",
			".m-color-clear svg",
			".m-color-chevron svg",
		].includes(selector)
	) {
		const all = modalControls(modal, new Set([ComponentType.ColorPicker]));
		if (selector === ".m-color") {
			const row = all[index];
			return row
				? mapped(at(row.path), "color-picker payload node")
				: excluded("color picker does not exist");
		}
		if (selector === ".m-color-clear svg") {
			const rows = all.filter(
				(row) => row.component.required === false && row.component.default !== undefined,
			);
			return rows[index]
				? mapped(
						at(rows[index].path, 'span[aria-label="Clear selection"] svg', 0),
						"optional color-picker clear icon",
					)
				: excluded("color clear icon does not exist");
		}
		const row = all[index];
		if (!row) return excluded("color-picker descendant does not exist");
		if (selector === ".m-swatch")
			return mapped(at(row.path, "span[aria-hidden]", 0), "color-picker swatch");
		if (selector === ".m-color-chevron svg")
			return mapped(at(row.path, "svg", -1), "color-picker chevron");
		const value =
			row.component.default === undefined
				? "Choose a color"
				: `#${Number(row.component.default).toString(16).padStart(6, "0").toUpperCase()}`;
		return mapped(at(row.path, "span", 0, value), "color-picker hex value");
	}
	return excluded("preview-only modal chrome has no data-dp-path target");
}

export function mapExpectation(
	kind: SourceCase["kind"],
	data: RenderMessage | ModalProps["modal"],
	selector: string,
	index: number,
): Mapping {
	return kind === "message"
		? mapMessage(data as RenderMessage, selector, index)
		: mapModal(data as ModalProps["modal"], selector, index);
}

export function rectangleError(
	actual: Rect,
	expected: Rect,
): { error: number; diffs: Rect; pass: boolean } {
	const diffs = actual.map((value, i) => Math.abs(value - expected[i]!)) as Rect;
	const error = Math.max(...diffs);
	return { error, diffs, pass: error <= GEOMETRY_TOLERANCE };
}

export function summarizeFixture(
	id: string,
	kind: SourceCase["kind"],
	rows: GeometryRow[],
): FixtureGeometryResult {
	const errors = rows.flatMap((row) => (row.error === undefined ? [] : [row.error]));
	return {
		id,
		kind,
		rows,
		compared: errors.length,
		excluded: rows.filter((row) => row.excluded).length,
		missing: rows.filter((row) => !row.excluded && row.error === undefined).length,
		failed: rows.filter((row) => row.pass === false).length,
		worst: errors.length ? Math.max(...errors) : null,
		median: median(errors),
	};
}

export function geometrySummary(fixtures: FixtureGeometryResult[]) {
	const rows = fixtures.flatMap((fixture) => fixture.rows);
	const errors = rows.flatMap((row) => (row.error === undefined ? [] : [row.error]));
	return {
		fixtures: fixtures.length,
		compared: errors.length,
		excluded: rows.filter((row) => row.excluded).length,
		missing: rows.filter((row) => !row.excluded && row.error === undefined).length,
		failed: rows.filter((row) => row.pass === false).length,
		passed: rows.filter((row) => row.pass === true).length,
		worst: errors.length ? Math.max(...errors) : null,
		median: median(errors),
	};
}
