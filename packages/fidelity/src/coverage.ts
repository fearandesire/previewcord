import {
	ButtonStyle,
	ComponentType,
	EmbedType,
	MenuActionItemStyle,
	MessageFlags,
	SelectMenuDefaultValueType,
	SeparatorSpacingSize,
	TextInputStyle,
	ThumbnailSize,
} from "discord-api-types/v10";
import { AREAS, type LoadedFixture, templateVarsOf } from "./fixture.js";

/** Enum member names, first name per value (drops aliases such as ComponentType.SelectMenu). */
function enumNames(e: Record<string, string | number>): string[] {
	const seen = new Set<string | number>();
	const names: string[] = [];
	for (const [name, value] of Object.entries(e)) {
		if (!Number.isNaN(Number(name)) || seen.has(value)) continue;
		seen.add(value);
		names.push(name);
	}
	return names;
}

/**
 * Members a bot cannot produce in a message or modal, so no fixture can show them.
 * Each needs a reason; anything new in discord-api-types fails the check until it
 * gets a fixture or a reason here.
 */
export const EXEMPT: Record<string, string> = {
	"component:ContentInventoryEntry": "created by Discord's activity feed; bots cannot send it",
	"embed-type:auto_moderation_message": "AutoMod system messages only",
	"embed-type:components":
		"needs a website registered for Discord component link previews; bots cannot create it",
	"flag:None": "the absence of flags; every plain-message row covers it",
	"flag:Crossposted": "set by Discord on announcement crossposts",
	"flag:IsCrosspost": "set by Discord on announcement crossposts",
	"flag:SourceMessageDeleted": "set by Discord on crosspost sources",
	"flag:Urgent": "Trust & Safety system messages only",
	"flag:HasThread": "set by Discord when a thread is started; no visual in the message body",
	"flag:Loading": "deferred interaction placeholder; transient",
	"flag:FailedToMentionSomeRolesInThread": "set by Discord in threads",
	"flag:ShouldShowLinkNotDiscordWarning": "set by Discord",
	"flag:IsVoiceMessage": "voice messages need a user client upload",
	"flag:HasSnapshot": "forwarded messages are sent by users, not bots",
};

/** Visual features with no enum in discord-api-types; the contract is this list. */
export const CONTRACT: Record<string, string[]> = {
	chrome: [
		"avatar",
		"username",
		"app-tag",
		"timestamp",
		"wrapping",
		"line-breaks",
		"reply",
		"interaction-header",
		"ephemeral",
		"edited",
		"reactions",
		"poll",
	],
	"message-type": ["Reply", "ChatInputCommand", "PollResult"],
	markdown: [
		"paragraph",
		"bold",
		"italic",
		"underline",
		"strikethrough",
		"combined",
		"spoiler",
		"inline-code",
		"code-block",
		"code-block-highlighted",
		"code-block-ansi",
		"heading-1",
		"heading-2",
		"heading-3",
		"subtext",
		"list-bulleted",
		"list-numbered",
		"list-nested",
		"blockquote",
		"blockquote-multiline",
		"masked-link",
		"autolink",
		"suppressed-link",
		"mention-user",
		"mention-role",
		"mention-channel",
		"mention-everyone",
		"mention-command",
		"emoji-unicode",
		"emoji-custom",
		"emoji-animated",
		"emoji-jumbo",
		"escape",
		...[
			"short-time",
			"long-time",
			"short-date",
			"long-date",
			"short-datetime",
			"long-datetime",
			"relative",
		].map((s) => `timestamp-${s}`),
	],
	embed: [
		"title",
		"url",
		"description",
		"color",
		"no-color",
		"author",
		"author-icon",
		"author-url",
		"field",
		"field-inline",
		"field-mixed",
		"field-max",
		"thumbnail",
		"image",
		"video",
		"provider",
		"footer",
		"footer-icon",
		"timestamp",
		"timestamp-only",
		"full",
		"multiple",
		"multi-image",
		"limits",
		"with-content",
	],
	attachment: [
		"image",
		"image-portrait",
		"video",
		"file",
		"mosaic-2",
		"mosaic-3",
		"mosaic-4",
		"spoiler",
		"with-content",
	],
	state: [
		"button-disabled",
		"button-emoji",
		"button-emoji-only",
		"button-long-label",
		"action-row-full",
		"select-placeholder",
		"select-open",
		"select-open-scroll",
		"select-option-emoji",
		"select-option-description",
		"select-default",
		"select-min-max",
		"select-disabled",
		...["user", "role", "mentionable", "channel"].flatMap((t) => [
			`select-open-${t}`,
			`select-default-${t}`,
		]),
		"text-display-markdown",
		"collapsible-expanded",
		"collapsible-in-container",
		"collapsible-rich-children",
		"overflow-menu-accessory",
		"menu-item-disabled",
		"menu-item-description",
		"color-picker-default",
		"section-button-accessory",
		"thumbnail-description",
		"thumbnail-spoiler",
		...Array.from({ length: 10 }, (_, i) => `media-gallery-${i + 1}`),
		"media-gallery-spoiler",
		"file-spoiler",
		"separator-no-divider",
		"container-accent",
		"container-spoiler",
		"container-full",
		"v2-action-row",
		"modal-legacy-row",
		"text-input-label",
		"text-input-placeholder",
		"text-input-value",
		"text-input-optional",
		"text-input-min-max",
		"label-description",
		...["string", "user", "role", "mentionable", "channel"].map((t) => `modal-${t}-select`),
		"modal-text-display",
		"modal-full",
		"poll-emoji",
		"poll-multiselect",
	],
	limit: [
		"embed-title-256",
		"embed-description-4096",
		"embed-fields-25",
		"action-rows-5",
		"button-label-80",
		"poll-answers-10",
	],
};

/** Every coverage key the matrix must hold: discord-api-types v10 enums plus the contract. */
export function requiredKeys(): string[] {
	const fromEnum = (prefix: string, e: Record<string, string | number>, values = false) =>
		enumNames(e).map((n) => `${prefix}:${values ? String(e[n]) : n}`);
	const keys = [
		...fromEnum("component", ComponentType),
		...fromEnum("button-style", ButtonStyle),
		...fromEnum("menu-action-item-style", MenuActionItemStyle),
		...fromEnum("thumbnail-size", ThumbnailSize),
		...fromEnum("text-input-style", TextInputStyle),
		...fromEnum("separator-spacing", SeparatorSpacingSize),
		...fromEnum("select-default-type", SelectMenuDefaultValueType, true),
		...fromEnum("embed-type", EmbedType, true),
		...fromEnum("flag", MessageFlags),
		...Object.entries(CONTRACT).flatMap(([prefix, names]) => names.map((n) => `${prefix}:${n}`)),
	];
	return [...new Set(keys)].filter((k) => !(k in EXEMPT));
}

export interface CoverageReport {
	missing: string[];
	/** Keys fixtures claim that the contract does not know (typos or a contract gap). */
	unknown: string[];
	covered: Map<string, string[]>;
}

export function checkCoverage(fixtures: LoadedFixture[]): CoverageReport {
	const required = requiredKeys();
	const covered = new Map<string, string[]>();
	for (const f of fixtures)
		for (const key of f.covers) covered.set(key, [...(covered.get(key) ?? []), f.id]);
	return {
		missing: required.filter((k) => !covered.has(k)),
		unknown: [...covered.keys()].filter((k) => !required.includes(k)).sort(),
		covered,
	};
}

const AREA_TITLES: Record<(typeof AREAS)[number], string> = {
	"message-chrome": "Message chrome",
	markdown: "Markdown",
	embeds: "Embeds",
	attachments: "Attachments",
	polls: "Polls",
	"components-v1": "Components v1 (action rows, buttons, selects)",
	"components-v2": "Components V2",
	modals: "Modals",
};

/** One fidelity number per fixture and theme, as written by `bun run fidelity`. */
export type FidelityScores = Record<string, Partial<Record<"dark" | "light", number | null>>>;

const pct = (v: number | null | undefined) =>
	v === undefined ? "–" : v === null ? "no ref" : `${(v * 100).toFixed(2)}%`;

export function renderCoverageMarkdown(fixtures: LoadedFixture[], scores?: FidelityScores): string {
	const report = checkCoverage(fixtures);
	const required = requiredKeys();
	const lines: string[] = [
		"<!-- Generated by `bun run coverage`. Do not edit by hand. -->",
		"",
		"# Coverage matrix",
		"",
		"Every component type, style and state, embed field and variant, message-chrome feature and",
		"markdown construct a bot can make Discord show, with one fixture per row. Enum-backed keys",
		"(`component:`, `button-style:`, `text-input-style:`, `separator-spacing:`,",
		"`select-default-type:`, `embed-type:`, `flag:`, `menu-action-item-style:`, `thumbnail-size:`) are read from discord-api-types v10, so a new",
		"member fails `bun run coverage --check` until a fixture covers it or it is exempted with a",
		"reason. The other keys are the contract in `packages/fidelity/src/coverage.ts`.",
		"",
		`**${fixtures.length} fixtures** cover **${required.length - report.missing.length}/${required.length} required keys**` +
			(report.missing.length ? ` (missing: ${report.missing.join(", ")})` : "") +
			". Fixture format, deliveries and template variables: [docs/fidelity.md](fidelity.md).",
		"",
		"Mismatch is the share of pixels that differ from the real Discord client capture",
		"(`bun run fidelity`); `–` means not yet measured.",
		"",
	];
	for (const area of AREAS) {
		const rows = fixtures.filter((f) => f.area === area);
		if (!rows.length) continue;
		lines.push(`## ${AREA_TITLES[area]}`, "");
		lines.push("| Fixture | Row | Covers | Delivery | Needs | Dark | Light |");
		lines.push("| --- | --- | --- | --- | --- | --- | --- |");
		for (const f of rows) {
			const needs = [
				...templateVarsOf(f).map((v) => `\`${v}\``),
				...(f.client ? [`client: ${f.client.action}`] : []),
				...(f.setup ? Object.keys(f.setup).map((k) => `setup: ${k}`) : []),
				...(f.capture?.waitForEmbeds ? ["unfurl"] : []),
			];
			const s = scores?.[f.id];
			lines.push(
				`| [${f.id}](../${f.path}) | ${f.title.replace(/\|/g, "\\|")} | ${f.covers
					.map((c) => `\`${c}\``)
					.join(
						" ",
					)} | ${f.delivery} | ${needs.join(", ") || "–"} | ${pct(s?.dark)} | ${pct(s?.light)} |`,
			);
		}
		lines.push("");
	}
	lines.push("## Exempt", "", "| Key | Why no fixture |", "| --- | --- |");
	for (const [key, why] of Object.entries(EXEMPT)) lines.push(`| \`${key}\` | ${why} |`);
	lines.push("");
	return lines.join("\n");
}
