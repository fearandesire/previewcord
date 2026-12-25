import { describe, expect, test } from "bun:test";
import { RULES, validatePayload, type PayloadKind } from "../src/index.js";

const s = (n: number, ch = "a"): string => ch.repeat(n);
const times = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

let seq = 0;
const cid = (): string => "id_" + seq++;
const btn = (extra: Record<string, unknown> = {}) => ({
	type: 2,
	style: 1,
	label: "Go",
	custom_id: cid(),
	...extra,
});
const row = (...components: unknown[]) => ({ type: 1, components });
const msg = (extra: Record<string, unknown>) => ({ content: "x", ...extra });
const td = (content = "hi") => ({ type: 10, content });
const v2 = (...components: unknown[]) => ({ flags: 32768, components });
const thumb = (extra: Record<string, unknown> = {}) => ({
	type: 11,
	media: { url: "https://x.test/a.png" },
	...extra,
});
const section = (extra: Record<string, unknown> = {}) => ({
	type: 9,
	components: [td()],
	accessory: thumb(),
	...extra,
});
const userSelect = (extra: Record<string, unknown> = {}) => ({
	type: 5,
	custom_id: cid(),
	...extra,
});
const opt = (i: number, extra: Record<string, unknown> = {}) => ({
	label: "L" + i,
	value: "v" + i,
	...extra,
});
const stringSelect = (extra: Record<string, unknown> = {}) => ({
	type: 3,
	custom_id: cid(),
	options: [opt(0)],
	...extra,
});
const webUrl = (n: number): string => "https://example.com/".padEnd(n, "a");
const menuLink = (url: unknown) => menuItem({ style: 3, custom_id: undefined, url });
const menu = (...items: unknown[]) => v2(row({ type: 25, groups: [{ components: items }] }));
const oneItem = (extra: Record<string, unknown> = {}) =>
	v2({ type: 24, items: [{ label: "Item", components: [td()], ...extra }] });
const gallery = (url: string) => v2({ type: 12, items: [{ media: { url } }] });
const embed = (extra: Record<string, unknown>) => ({ embeds: [{ title: "t", ...extra }] });
const modal = (...components: unknown[]) => ({ custom_id: "form", title: "Form", components });
const label = (component: unknown, extra: Record<string, unknown> = {}) => ({
	type: 18,
	label: "Label",
	component,
	...extra,
});
const ti = (extra: Record<string, unknown> = {}) => ({
	type: 4,
	custom_id: cid(),
	style: 1,
	...extra,
});
const menuItem = (extra: Record<string, unknown> = {}) => ({
	type: 26,
	label: "Item",
	custom_id: cid(),
	...extra,
});
const overflow = (...groups: unknown[][]) => ({
	type: 25,
	groups: groups.map((components) => ({ components })),
});
const overflowMsg = (o: unknown) => v2(row(o));
const collapsible = (items: unknown[]) => ({ type: 24, items });
const citem = (extra: Record<string, unknown> = {}) => ({
	label: "Item",
	components: [td()],
	...extra,
});
const radio = (options: unknown[], extra: Record<string, unknown> = {}) => ({
	type: 21,
	custom_id: cid(),
	options,
	...extra,
});
const cbg = (options: unknown[], extra: Record<string, unknown> = {}) => ({
	type: 22,
	custom_id: cid(),
	options,
	...extra,
});
const upload = (extra: Record<string, unknown> = {}) => ({ type: 19, custom_id: cid(), ...extra });
const poll = (extra: Record<string, unknown> = {}) => ({
	poll: { question: { text: "Q" }, answers: [{ poll_media: { text: "A" } }], ...extra },
});

interface Case {
	code: string;
	pass: () => unknown;
	fail: () => unknown;
	path: string;
	kind?: PayloadKind;
}

const C0 = "$.components[0]";
const R0 = "$.components[0].components[0]";
const L0 = "$.components[0].component";
const G0 = "$.components[0].components[0].groups[0]";
const M0 = G0 + ".components[0]";

const cases: Case[] = [
	// Message body
	{ code: "PAYLOAD_NOT_OBJECT", pass: () => msg({}), fail: () => "hello", path: "$" },
	{ code: "INVALID_TYPE", pass: () => msg({}), fail: () => ({ content: 5 }), path: "$.content" },
	{
		code: "MISSING_REQUIRED_FIELD",
		pass: () => embed({ fields: [{ name: "a", value: "b" }] }),
		fail: () => embed({ fields: [{ name: "a" }] }),
		path: "$.embeds[0].fields[0].value",
	},
	{ code: "MESSAGE_EMPTY", pass: () => msg({}), fail: () => ({ content: "" }), path: "$" },
	{
		code: "CONTENT_TOO_LONG",
		pass: () => ({ content: s(2000) }),
		fail: () => ({ content: s(2001) }),
		path: "$.content",
	},
	{
		code: "NONCE_TOO_LONG",
		pass: () => msg({ nonce: s(25) }),
		fail: () => msg({ nonce: s(26) }),
		path: "$.nonce",
	},
	{
		code: "TOO_MANY_EMBEDS",
		pass: () => ({ embeds: times(10, () => ({ title: "t" })) }),
		fail: () => ({ embeds: times(11, () => ({ title: "t" })) }),
		path: "$.embeds",
	},
	{
		code: "TOO_MANY_STICKERS",
		pass: () => ({ sticker_ids: ["1", "2", "3"] }),
		fail: () => ({ sticker_ids: ["1", "2", "3", "4"] }),
		path: "$.sticker_ids",
	},
	{
		code: "FLAG_NOT_ALLOWED",
		pass: () => msg({ flags: 4 | 64 | 4096 }),
		fail: () => msg({ flags: 2 }),
		path: "$.flags",
	},
	{
		code: "COMPONENTS_V2_FORBIDDEN_FIELD",
		pass: () => v2(td()),
		fail: () => ({ ...v2(td()), content: "x" }),
		path: "$.content",
	},
	{
		code: "COMPONENTS_V2_FLAG_REQUIRED",
		pass: () => v2(td()),
		fail: () => ({ components: [td()] }),
		path: C0,
	},
	{
		code: "TOO_MANY_COMPONENTS",
		pass: () => v2(...times(40, () => td("a"))),
		fail: () => v2(...times(41, () => td("a"))),
		path: "$.components",
	},
	{
		code: "TOO_MANY_ACTION_ROWS",
		pass: () => ({ components: times(5, () => row(btn())) }),
		fail: () => ({ components: times(6, () => row(btn())) }),
		path: "$.components",
	},
	{
		code: "TEXT_DISPLAY_TOTAL_TOO_LONG",
		pass: () => v2(td(s(2000)), td(s(2000))),
		fail: () => v2(td(s(2000)), td(s(2001))),
		path: "$.components",
	},
	{
		code: "ATTACHMENT_DESCRIPTION_TOO_LONG",
		pass: () => ({ attachments: [{ id: 0, description: s(1024) }] }),
		fail: () => ({ attachments: [{ id: 0, description: s(1025) }] }),
		path: "$.attachments[0].description",
	},

	{
		code: "ATTACHMENT_NOT_PROVIDED",
		pass: () => ({
			attachments: [{ id: 0, filename: "a.png" }],
			embeds: [{ image: { url: "attachment://a.png" } }],
		}),
		fail: () => ({
			attachments: [{ id: 0, filename: "b.png" }],
			embeds: [{ image: { url: "attachment://a.png" } }],
		}),
		path: "$.embeds[0].image.url",
	},

	// Allowed mentions
	{
		code: "ALLOWED_MENTIONS_PARSE_INVALID",
		pass: () => msg({ allowed_mentions: { parse: ["users"] } }),
		fail: () => msg({ allowed_mentions: { parse: ["user"] } }),
		path: "$.allowed_mentions.parse[0]",
	},
	{
		code: "ALLOWED_MENTIONS_PARSE_CONFLICT",
		pass: () => msg({ allowed_mentions: { parse: ["users"], users: [] } }),
		fail: () => msg({ allowed_mentions: { parse: ["users"], users: ["1"] } }),
		path: "$.allowed_mentions.users",
	},
	{
		code: "ALLOWED_MENTIONS_TOO_MANY_ROLES",
		pass: () => msg({ allowed_mentions: { roles: times(100, String) } }),
		fail: () => msg({ allowed_mentions: { roles: times(101, String) } }),
		path: "$.allowed_mentions.roles",
	},
	{
		code: "ALLOWED_MENTIONS_TOO_MANY_USERS",
		pass: () => msg({ allowed_mentions: { users: times(100, String) } }),
		fail: () => msg({ allowed_mentions: { users: times(101, String) } }),
		path: "$.allowed_mentions.users",
	},

	// Poll
	{
		code: "POLL_QUESTION_TOO_LONG",
		pass: () => poll({ question: { text: s(300) } }),
		fail: () => poll({ question: { text: s(301) } }),
		path: "$.poll.question.text",
	},
	{
		code: "POLL_TOO_MANY_ANSWERS",
		pass: () => poll({ answers: times(10, () => ({ poll_media: { text: "A" } })) }),
		fail: () => poll({ answers: times(11, () => ({ poll_media: { text: "A" } })) }),
		path: "$.poll.answers",
	},
	{
		code: "POLL_ANSWER_TOO_LONG",
		pass: () => poll({ answers: [{ poll_media: { text: s(55) } }] }),
		fail: () => poll({ answers: [{ poll_media: { text: s(56) } }] }),
		path: "$.poll.answers[0].poll_media.text",
	},
	{
		code: "POLL_DURATION_OUT_OF_RANGE",
		pass: () => poll({ duration: 768 }),
		fail: () => poll({ duration: 769 }),
		path: "$.poll.duration",
	},

	// Embeds
	{
		code: "EMBED_TITLE_TOO_LONG",
		pass: () => embed({ title: "  " + s(256) + "\n" }),
		fail: () => embed({ title: s(257) }),
		path: "$.embeds[0].title",
	},
	{
		code: "EMBED_DESCRIPTION_TOO_LONG",
		pass: () => embed({ description: s(4096) }),
		fail: () => embed({ description: s(4097) }),
		path: "$.embeds[0].description",
	},
	{
		code: "EMBED_TOO_MANY_FIELDS",
		pass: () => embed({ fields: times(25, () => ({ name: "n", value: "v" })) }),
		fail: () => embed({ fields: times(26, () => ({ name: "n", value: "v" })) }),
		path: "$.embeds[0].fields",
	},
	{
		code: "EMBED_FIELD_NAME_TOO_LONG",
		pass: () => embed({ fields: [{ name: s(256), value: "v" }] }),
		fail: () => embed({ fields: [{ name: s(257), value: "v" }] }),
		path: "$.embeds[0].fields[0].name",
	},
	{
		code: "EMBED_FIELD_VALUE_TOO_LONG",
		pass: () => embed({ fields: [{ name: "n", value: s(1024) }] }),
		fail: () => embed({ fields: [{ name: "n", value: s(1025) }] }),
		path: "$.embeds[0].fields[0].value",
	},
	{
		code: "EMBED_FOOTER_TEXT_TOO_LONG",
		pass: () => embed({ footer: { text: s(2048) } }),
		fail: () => embed({ footer: { text: s(2049) } }),
		path: "$.embeds[0].footer.text",
	},
	{
		code: "EMBED_AUTHOR_NAME_TOO_LONG",
		pass: () => embed({ author: { name: s(256) } }),
		fail: () => embed({ author: { name: s(257) } }),
		path: "$.embeds[0].author.name",
	},
	{
		code: "EMBED_TOTAL_TOO_LONG",
		pass: () => ({ embeds: [{ description: s(3000) }, { description: s(3000) }] }),
		fail: () => ({ embeds: [{ description: s(3000) }, { description: s(3001) }] }),
		path: "$.embeds",
	},
	{
		code: "EMBED_FIELD_NAME_EMPTY",
		pass: () => embed({ fields: [{ name: "n", value: "v" }] }),
		fail: () => embed({ fields: [{ name: " ", value: "v" }] }),
		path: "$.embeds[0].fields[0].name",
	},
	{
		code: "EMBED_FIELD_VALUE_EMPTY",
		pass: () => embed({ fields: [{ name: "n", value: "v" }] }),
		fail: () => embed({ fields: [{ name: "n", value: "" }] }),
		path: "$.embeds[0].fields[0].value",
	},
	{
		code: "EMBED_TIMESTAMP_INVALID",
		pass: () => embed({ timestamp: "2026-01-31T12:00:00.000Z" }),
		fail: () => embed({ timestamp: "yesterday" }),
		path: "$.embeds[0].timestamp",
	},
	{
		code: "EMBED_COLOR_OUT_OF_RANGE",
		pass: () => embed({ color: 0xffffff }),
		fail: () => embed({ color: 0x1000000 }),
		path: "$.embeds[0].color",
	},
	{
		code: "EMBED_URL_SCHEME",
		pass: () => embed({ url: "https://x.test" }),
		fail: () => embed({ url: "not a url" }),
		path: "$.embeds[0].url",
	},
	{
		code: "URL_TOO_LONG",
		pass: () => embed({ url: webUrl(2048) }),
		fail: () => embed({ url: webUrl(2049) }),
		path: "$.embeds[0].url",
	},
	{
		code: "EMBED_IMAGE_URL_SCHEME",
		pass: () => embed({ image: { url: "attachment://a.png" } }),
		fail: () => embed({ image: { url: "ftp://x.test/a.png" } }),
		path: "$.embeds[0].image.url",
	},
	{
		code: "EMBED_AUTHOR_URL_SCHEME",
		pass: () => embed({ author: { name: "a", url: "https://x.test" } }),
		fail: () => embed({ author: { name: "a", url: "attachment://a.png" } }),
		path: "$.embeds[0].author.url",
	},
	{
		code: "EMBED_AUTHOR_ICON_URL_SCHEME",
		pass: () => embed({ author: { name: "a", icon_url: "attachment://a.png" } }),
		fail: () => embed({ author: { name: "a", icon_url: "data:image/png;base64,AA" } }),
		path: "$.embeds[0].author.icon_url",
	},
	{
		code: "EMBED_FOOTER_ICON_URL_SCHEME",
		pass: () => embed({ footer: { text: "f", icon_url: "https://x.test/i.png" } }),
		fail: () => embed({ footer: { text: "f", icon_url: "x.test/i.png" } }),
		path: "$.embeds[0].footer.icon_url",
	},

	// Components: shared
	{
		code: "UNKNOWN_COMPONENT_TYPE",
		pass: () => v2(td()),
		fail: () => v2({ type: 15 }),
		path: C0 + ".type",
	},
	{
		code: "COMPONENT_NOT_ALLOWED_HERE",
		pass: () => ({ components: [row(btn())] }),
		fail: () => ({ components: [btn()] }),
		path: C0,
	},
	{
		code: "COMPONENT_ID_INVALID",
		pass: () => v2({ ...td(), id: 2147483647 }),
		fail: () => v2({ ...td(), id: 2147483648 }),
		path: C0 + ".id",
	},
	{
		code: "DUPLICATE_COMPONENT_ID",
		pass: () => v2({ ...td(), id: 1 }, { ...td(), id: 2 }),
		fail: () => v2({ ...td(), id: 1 }, { ...td(), id: 1 }),
		path: "$.components[1].id",
	},
	{
		code: "CUSTOM_ID_LENGTH",
		pass: () => ({ components: [row(btn({ custom_id: s(100) }))] }),
		fail: () => ({ components: [row(btn({ custom_id: s(101) }))] }),
		path: R0 + ".custom_id",
	},
	{
		code: "DUPLICATE_CUSTOM_ID",
		pass: () => ({ components: [row(btn({ custom_id: "a" }), btn({ custom_id: "b" }))] }),
		fail: () => ({ components: [row(btn({ custom_id: "a" }), btn({ custom_id: "a" }))] }),
		path: "$.components[0].components[1].custom_id",
	},
	{
		code: "DISABLED_IN_MODAL",
		kind: "modal",
		pass: () => modal(label(stringSelect({ disabled: false }))),
		fail: () => modal(label(stringSelect({ disabled: true }))),
		path: L0 + ".disabled",
	},

	// Action row
	{
		code: "ACTION_ROW_EMPTY",
		pass: () => ({ components: [row(btn())] }),
		fail: () => msg({ components: [row()] }),
		path: C0 + ".components",
	},
	{
		code: "ACTION_ROW_TOO_MANY_BUTTONS",
		pass: () => ({ components: [row(...times(5, () => btn()))] }),
		fail: () => ({ components: [row(...times(6, () => btn()))] }),
		path: C0 + ".components",
	},
	{
		code: "ACTION_ROW_SELECT_NOT_ALONE",
		pass: () => ({ components: [row(userSelect())] }),
		fail: () => ({ components: [row(userSelect(), btn())] }),
		path: C0 + ".components",
	},
	{
		code: "ACTION_ROW_IN_MODAL_DEPRECATED",
		kind: "modal",
		pass: () => modal(label(ti())),
		fail: () => modal(row(ti({ label: "Old" }))),
		path: C0,
	},

	// Button
	{
		code: "BUTTON_STYLE_INVALID",
		pass: () => ({ components: [row(btn({ style: 4 }))] }),
		fail: () => ({ components: [row(btn({ style: 7 }))] }),
		path: R0 + ".style",
	},
	{
		code: "BUTTON_LABEL_TOO_LONG",
		pass: () => ({ components: [row(btn({ label: s(80) }))] }),
		fail: () => ({ components: [row(btn({ label: s(81) }))] }),
		path: R0 + ".label",
	},
	{
		code: "BUTTON_URL_TOO_LONG",
		pass: () => ({
			components: [row({ type: 2, style: 5, label: "x", url: "https://x.test/" + s(497) })],
		}),
		fail: () => ({
			components: [row({ type: 2, style: 5, label: "x", url: "https://x.test/" + s(498) })],
		}),
		path: R0 + ".url",
	},
	{
		code: "BUTTON_REQUIRES_CUSTOM_ID",
		pass: () => ({ components: [row(btn())] }),
		fail: () => ({ components: [row({ type: 2, style: 1, label: "x" })] }),
		path: R0 + ".custom_id",
	},
	{
		code: "BUTTON_FORBIDS_URL_OR_SKU",
		pass: () => ({ components: [row(btn())] }),
		fail: () => ({ components: [row(btn({ url: "https://x.test" }))] }),
		path: R0 + ".url",
	},
	{
		code: "BUTTON_LINK_REQUIRES_URL",
		pass: () => ({ components: [row({ type: 2, style: 5, label: "x", url: "https://x.test" })] }),
		fail: () => ({ components: [row({ type: 2, style: 5, label: "x" })] }),
		path: R0 + ".url",
	},
	{
		code: "BUTTON_LINK_FORBIDS_CUSTOM_ID",
		pass: () => ({ components: [row({ type: 2, style: 5, label: "x", url: "https://x.test" })] }),
		fail: () => ({
			components: [row({ type: 2, style: 5, label: "x", url: "https://x.test", custom_id: "c" })],
		}),
		path: R0 + ".custom_id",
	},
	{
		code: "BUTTON_SKU_ONLY_PREMIUM",
		pass: () => ({ components: [row({ type: 2, style: 5, label: "x", url: "https://x.test" })] }),
		fail: () => ({
			components: [row({ type: 2, style: 5, label: "x", url: "https://x.test", sku_id: "1" })],
		}),
		path: R0 + ".sku_id",
	},
	{
		code: "BUTTON_PREMIUM_REQUIRES_SKU",
		pass: () => ({ components: [row({ type: 2, style: 6, sku_id: "1" })] }),
		fail: () => ({ components: [row({ type: 2, style: 6 })] }),
		path: R0 + ".sku_id",
	},
	{
		code: "BUTTON_PREMIUM_FORBIDDEN_FIELD",
		pass: () => ({ components: [row({ type: 2, style: 6, sku_id: "1" })] }),
		fail: () => ({ components: [row({ type: 2, style: 6, sku_id: "1", label: "Buy" })] }),
		path: R0 + ".label",
	},

	// Selects
	{
		code: "SELECT_PLACEHOLDER_TOO_LONG",
		pass: () => ({ components: [row(userSelect({ placeholder: s(150) }))] }),
		fail: () => ({ components: [row(userSelect({ placeholder: s(151) }))] }),
		path: R0 + ".placeholder",
	},
	{
		code: "SELECT_MIN_VALUES_OUT_OF_RANGE",
		pass: () => ({ components: [row(userSelect({ min_values: 25, max_values: 25 }))] }),
		fail: () => ({ components: [row(userSelect({ min_values: 26, max_values: 25 }))] }),
		path: R0 + ".min_values",
	},
	{
		code: "SELECT_MAX_VALUES_OUT_OF_RANGE",
		pass: () => ({ components: [row(userSelect({ max_values: 25 }))] }),
		fail: () => ({ components: [row(userSelect({ max_values: 26 }))] }),
		path: R0 + ".max_values",
	},
	{
		code: "MIN_VALUES_GREATER_THAN_MAX",
		pass: () => ({ components: [row(userSelect({ min_values: 2, max_values: 2 }))] }),
		fail: () => ({ components: [row(userSelect({ min_values: 3, max_values: 2 }))] }),
		path: R0 + ".min_values",
	},
	{
		code: "REQUIRED_MIN_VALUES_ZERO",
		kind: "modal",
		pass: () => modal(label(userSelect({ min_values: 0, required: false }))),
		fail: () => modal(label(userSelect({ min_values: 0 }))),
		path: L0 + ".min_values",
	},
	{
		code: "STRING_SELECT_TOO_MANY_OPTIONS",
		pass: () => ({ components: [row(stringSelect({ options: times(25, (i) => opt(i)) }))] }),
		fail: () => ({ components: [row(stringSelect({ options: times(26, (i) => opt(i)) }))] }),
		path: R0 + ".options",
	},
	{
		code: "STRING_SELECT_NO_OPTIONS",
		pass: () => ({ components: [row(stringSelect())] }),
		fail: () => ({ components: [row(stringSelect({ options: [] }))] }),
		path: R0 + ".options",
	},
	{
		code: "STRING_SELECT_MAX_EXCEEDS_OPTIONS",
		pass: () => ({ components: [row(stringSelect({ options: [opt(0), opt(1)], max_values: 2 }))] }),
		fail: () => ({ components: [row(stringSelect({ options: [opt(0), opt(1)], max_values: 3 }))] }),
		path: R0 + ".max_values",
	},
	{
		code: "SELECT_OPTION_BLANK",
		pass: () => ({ components: [row(stringSelect({ options: [opt(0, { label: " a " })] }))] }),
		fail: () => ({ components: [row(stringSelect({ options: [opt(0, { label: "  " })] }))] }),
		path: R0 + ".options[0].label",
	},
	{
		code: "BUTTON_BLANK",
		pass: () => ({ components: [row(btn({ label: undefined, emoji: { name: "🔥" } }))] }),
		fail: () => ({ components: [row(btn({ label: "  " }))] }),
		path: R0 + ".label",
	},
	{
		code: "BUTTON_URL_INVALID",
		pass: () => ({
			components: [row(btn({ style: 5, custom_id: undefined, url: "discord://-/channels/1" }))],
		}),
		fail: () => ({
			components: [row(btn({ style: 5, custom_id: undefined, url: "https://foo" }))],
		}),
		path: R0 + ".url",
	},
	{
		code: "EMOJI_INVALID",
		pass: () => ({ components: [row(btn({ emoji: { name: "1️⃣" } }))] }),
		fail: () => ({ components: [row(btn({ emoji: { name: ":fire:" } }))] }),
		path: R0 + ".emoji",
	},
	{
		code: "TEXT_DISPLAY_EMPTY",
		pass: () => v2(td("\u200b")),
		fail: () => v2(td("\n\n")),
		path: C0 + ".content",
	},
	{
		code: "MEDIA_URL_INVALID",
		pass: () => gallery("https://x.test/a.png"),
		fail: () => gallery("a.png"),
		path: C0 + ".items[0].media.url",
	},
	{
		code: "MENU_ITEM_URL_INVALID",
		pass: () => menu(menuLink("https://x.test")),
		fail: () => menu(menuLink("ftp://x.test")),
		path: G0 + ".components[0].url",
	},
	{
		code: "STRING_SELECT_DUPLICATE_VALUE",
		pass: () => ({
			components: [
				row(stringSelect({ options: [opt(0, { value: "a" }), opt(1, { value: "A" })] })),
			],
		}),
		fail: () => ({
			components: [
				row(stringSelect({ options: [opt(0, { value: "a" }), opt(1, { value: "a" })] })),
			],
		}),
		path: R0 + ".options[1].value",
	},
	{
		code: "STRING_SELECT_TOO_MANY_DEFAULTS",
		pass: () => ({
			components: [row(stringSelect({ options: [opt(0, { default: true }), opt(1)] }))],
		}),
		fail: () => ({
			components: [
				row(stringSelect({ options: [opt(0, { default: true }), opt(1, { default: true })] })),
			],
		}),
		path: R0 + ".options",
	},
	{
		code: "SELECT_OPTION_LABEL_TOO_LONG",
		pass: () => ({ components: [row(stringSelect({ options: [opt(0, { label: s(100) })] }))] }),
		fail: () => ({ components: [row(stringSelect({ options: [opt(0, { label: s(101) })] }))] }),
		path: R0 + ".options[0].label",
	},
	{
		code: "SELECT_OPTION_VALUE_TOO_LONG",
		pass: () => ({ components: [row(stringSelect({ options: [opt(0, { value: s(100) })] }))] }),
		fail: () => ({ components: [row(stringSelect({ options: [opt(0, { value: s(101) })] }))] }),
		path: R0 + ".options[0].value",
	},
	{
		code: "SELECT_OPTION_DESCRIPTION_TOO_LONG",
		pass: () => ({
			components: [row(stringSelect({ options: [opt(0, { description: s(100) })] }))],
		}),
		fail: () => ({
			components: [row(stringSelect({ options: [opt(0, { description: s(101) })] }))],
		}),
		path: R0 + ".options[0].description",
	},
	{
		code: "SELECT_DEFAULT_VALUES_COUNT",
		pass: () => ({
			components: [row(userSelect({ default_values: [{ id: "1", type: "user" }] }))],
		}),
		fail: () => ({
			components: [
				row(
					userSelect({
						default_values: [
							{ id: "1", type: "user" },
							{ id: "2", type: "user" },
						],
					}),
				),
			],
		}),
		path: R0 + ".default_values",
	},
	{
		code: "SELECT_DEFAULT_VALUE_TYPE_INVALID",
		pass: () => ({
			components: [row(userSelect({ default_values: [{ id: "1", type: "user" }] }))],
		}),
		fail: () => ({
			components: [row(userSelect({ default_values: [{ id: "1", type: "member" }] }))],
		}),
		path: R0 + ".default_values[0].type",
	},
	{
		code: "SELECT_DEFAULT_VALUE_TYPE_MISMATCH",
		pass: () => ({
			components: [row({ type: 6, custom_id: cid(), default_values: [{ id: "1", type: "role" }] })],
		}),
		fail: () => ({
			components: [row({ type: 6, custom_id: cid(), default_values: [{ id: "1", type: "user" }] })],
		}),
		path: R0 + ".default_values[0].type",
	},

	// Text input
	{
		code: "TEXT_INPUT_STYLE_INVALID",
		kind: "modal",
		pass: () => modal(label(ti({ style: 2 }))),
		fail: () => modal(label(ti({ style: 3 }))),
		path: L0 + ".style",
	},
	{
		code: "TEXT_INPUT_MIN_LENGTH_OUT_OF_RANGE",
		kind: "modal",
		pass: () => modal(label(ti({ min_length: 4000 }))),
		fail: () => modal(label(ti({ min_length: 4001 }))),
		path: L0 + ".min_length",
	},
	{
		code: "TEXT_INPUT_MAX_LENGTH_OUT_OF_RANGE",
		kind: "modal",
		pass: () => modal(label(ti({ max_length: 4000 }))),
		fail: () => modal(label(ti({ max_length: 4001 }))),
		path: L0 + ".max_length",
	},
	{
		code: "TEXT_INPUT_MIN_GREATER_THAN_MAX",
		kind: "modal",
		pass: () => modal(label(ti({ min_length: 10, max_length: 10 }))),
		fail: () => modal(label(ti({ min_length: 11, max_length: 10 }))),
		path: L0 + ".min_length",
	},
	{
		code: "TEXT_INPUT_VALUE_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(ti({ value: s(4000) }))),
		fail: () => modal(label(ti({ value: s(4001) }))),
		path: L0 + ".value",
	},
	{
		code: "TEXT_INPUT_PLACEHOLDER_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(ti({ placeholder: s(100) }))),
		fail: () => modal(label(ti({ placeholder: s(101) }))),
		path: L0 + ".placeholder",
	},
	{
		code: "TEXT_INPUT_LABEL_DEPRECATED",
		kind: "modal",
		pass: () => modal(label(ti())),
		fail: () => modal(label(ti({ label: "Name" }))),
		path: L0 + ".label",
	},

	// Components V2
	{
		code: "SECTION_COMPONENTS_COUNT",
		pass: () => v2(section({ components: times(3, () => td()) })),
		fail: () => v2(section({ components: times(4, () => td()) })),
		path: C0 + ".components",
	},
	{
		code: "SECTION_ACCESSORY_MISSING",
		pass: () => v2(section()),
		fail: () => v2({ type: 9, components: [td()] }),
		path: C0 + ".accessory",
	},
	{
		code: "TEXT_DISPLAY_TOO_LONG",
		pass: () => v2(td(s(4000))),
		fail: () => v2(td(s(4001))),
		path: C0 + ".content",
	},
	{
		code: "THUMBNAIL_DESCRIPTION_TOO_LONG",
		pass: () => v2(section({ accessory: thumb({ description: s(1024) }) })),
		fail: () => v2(section({ accessory: thumb({ description: s(1025) }) })),
		path: C0 + ".accessory.description",
	},
	{
		code: "THUMBNAIL_SIZE_INVALID",
		pass: () => v2(section({ accessory: thumb({ size: 4 }) })),
		fail: () => v2(section({ accessory: thumb({ size: 5 }) })),
		path: C0 + ".accessory.size",
	},
	{
		code: "MEDIA_GALLERY_ITEMS_COUNT",
		pass: () =>
			v2({ type: 12, items: times(10, () => ({ media: { url: "https://x.test/a.png" } })) }),
		fail: () =>
			v2({ type: 12, items: times(11, () => ({ media: { url: "https://x.test/a.png" } })) }),
		path: C0 + ".items",
	},
	{
		code: "MEDIA_GALLERY_DESCRIPTION_TOO_LONG",
		pass: () =>
			v2({ type: 12, items: [{ media: { url: "attachment://a.png" }, description: s(1024) }] }),
		fail: () =>
			v2({ type: 12, items: [{ media: { url: "attachment://a.png" }, description: s(1025) }] }),
		path: C0 + ".items[0].description",
	},
	{
		code: "FILE_URL_NOT_ATTACHMENT",
		pass: () => v2({ type: 13, file: { url: "attachment://a.pdf" } }),
		fail: () => v2({ type: 13, file: { url: "https://x.test/a.pdf" } }),
		path: C0 + ".file.url",
	},
	{
		code: "SEPARATOR_SPACING_INVALID",
		pass: () => v2({ type: 14, spacing: 2 }),
		fail: () => v2({ type: 14, spacing: 3 }),
		path: C0 + ".spacing",
	},
	{
		code: "CONTAINER_ACCENT_COLOR_OUT_OF_RANGE",
		pass: () => v2({ type: 17, accent_color: 0xffffff, components: [td()] }),
		fail: () => v2({ type: 17, accent_color: 0x1000000, components: [td()] }),
		path: C0 + ".accent_color",
	},
	{
		code: "CONTAINER_EMPTY",
		pass: () => v2({ type: 17, components: [td()] }),
		fail: () => v2({ type: 17, components: [] }),
		path: C0 + ".components",
	},
	{
		code: "COLLAPSIBLE_ITEMS_COUNT",
		pass: () => v2(collapsible(times(10, () => citem()))),
		fail: () => v2(collapsible(times(11, () => citem()))),
		path: C0 + ".items",
	},
	{
		code: "COLLAPSIBLE_ITEM_LABEL_LENGTH",
		pass: () => v2(collapsible([citem({ label: s(100) })])),
		fail: () => v2(collapsible([citem({ label: s(101) })])),
		path: C0 + ".items[0].label",
	},
	{
		code: "COLLAPSIBLE_ITEM_DESCRIPTION_LENGTH",
		pass: () => v2(collapsible([citem({ description: s(100) })])),
		fail: () => v2(collapsible([citem({ description: s(101) })])),
		path: C0 + ".items[0].description",
	},
	{
		code: "COLLAPSIBLE_ITEM_COMPONENTS_EMPTY",
		pass: () => v2(collapsible([citem()])),
		fail: () => v2(collapsible([citem({ components: [] })])),
		path: C0 + ".items[0].components",
	},
	{
		code: "OVERFLOW_MENU_GROUPS_COUNT",
		pass: () => overflowMsg(overflow(...times(8, () => [menuItem()]))),
		fail: () => overflowMsg(overflow(...times(9, () => [menuItem()]))),
		path: R0 + ".groups",
	},
	{
		code: "OVERFLOW_MENU_TOO_MANY_ITEMS",
		pass: () =>
			overflowMsg(
				overflow(
					times(4, () => menuItem()),
					times(4, () => menuItem()),
				),
			),
		fail: () =>
			overflowMsg(
				overflow(
					times(4, () => menuItem()),
					times(5, () => menuItem()),
				),
			),
		path: R0 + ".groups",
	},
	{
		code: "OVERFLOW_MENU_GROUP_LABEL_LENGTH",
		pass: () => overflowMsg({ type: 25, groups: [{ label: s(80), components: [menuItem()] }] }),
		fail: () => overflowMsg({ type: 25, groups: [{ label: s(81), components: [menuItem()] }] }),
		path: G0 + ".label",
	},
	{
		code: "OVERFLOW_MENU_GROUP_ITEMS_COUNT",
		pass: () => overflowMsg(overflow([menuItem()])),
		fail: () => overflowMsg(overflow([])),
		path: G0 + ".components",
	},
	{
		code: "MENU_ITEM_LABEL_LENGTH",
		pass: () => overflowMsg(overflow([menuItem({ label: s(80) })])),
		fail: () => overflowMsg(overflow([menuItem({ label: s(81) })])),
		path: M0 + ".label",
	},
	{
		code: "MENU_ITEM_STYLE_INVALID",
		pass: () => overflowMsg(overflow([menuItem({ style: 2 })])),
		fail: () => overflowMsg(overflow([menuItem({ style: 4 })])),
		path: M0 + ".style",
	},
	{
		code: "MENU_ITEM_DESCRIPTION_LENGTH",
		pass: () => overflowMsg(overflow([menuItem({ description: s(100) })])),
		fail: () => overflowMsg(overflow([menuItem({ description: s(101) })])),
		path: M0 + ".description",
	},
	{
		code: "MENU_ITEM_URL_TOO_LONG",
		pass: () =>
			overflowMsg(overflow([{ type: 26, label: "L", style: 3, url: "https://x.test/" + s(497) }])),
		fail: () =>
			overflowMsg(overflow([{ type: 26, label: "L", style: 3, url: "https://x.test/" + s(498) }])),
		path: M0 + ".url",
	},
	{
		code: "MENU_ITEM_REQUIRES_CUSTOM_ID",
		pass: () => overflowMsg(overflow([menuItem()])),
		fail: () => overflowMsg(overflow([{ type: 26, label: "L" }])),
		path: M0 + ".custom_id",
	},
	{
		code: "MENU_ITEM_FORBIDS_URL",
		pass: () => overflowMsg(overflow([menuItem()])),
		fail: () => overflowMsg(overflow([menuItem({ url: "https://x.test" })])),
		path: M0 + ".url",
	},
	{
		code: "MENU_ITEM_LINK_REQUIRES_URL",
		pass: () => overflowMsg(overflow([{ type: 26, label: "L", style: 3, url: "https://x.test" }])),
		fail: () => overflowMsg(overflow([{ type: 26, label: "L", style: 3 }])),
		path: M0 + ".url",
	},
	{
		code: "MENU_ITEM_LINK_FORBIDS_CUSTOM_ID",
		pass: () => overflowMsg(overflow([{ type: 26, label: "L", style: 3, url: "https://x.test" }])),
		fail: () =>
			overflowMsg(
				overflow([{ type: 26, label: "L", style: 3, url: "https://x.test", custom_id: "c" }]),
			),
		path: M0 + ".custom_id",
	},

	// Modal
	{
		code: "MODAL_TITLE_TOO_LONG",
		kind: "modal",
		pass: () => ({ ...modal(td()), title: s(45) }),
		fail: () => ({ ...modal(td()), title: s(46) }),
		path: "$.title",
	},
	{
		code: "MODAL_TITLE_EMPTY",
		kind: "modal",
		pass: () => modal(td()),
		fail: () => ({ ...modal(td()), title: " " }),
		path: "$.title",
	},
	{
		code: "MODAL_COMPONENTS_COUNT",
		kind: "modal",
		pass: () => modal(...times(5, () => td())),
		fail: () => modal(...times(6, () => td())),
		path: "$.components",
	},
	{
		code: "LABEL_TEXT_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(ti(), { label: s(45) })),
		fail: () => modal(label(ti(), { label: s(46) })),
		path: C0 + ".label",
	},
	{
		code: "LABEL_DESCRIPTION_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(ti(), { description: s(100) })),
		fail: () => modal(label(ti(), { description: s(101) })),
		path: C0 + ".description",
	},
	{
		code: "FILE_UPLOAD_MIN_VALUES_OUT_OF_RANGE",
		kind: "modal",
		pass: () => modal(label(upload({ min_values: 10, max_values: 10 }))),
		fail: () => modal(label(upload({ min_values: 11, max_values: 10 }))),
		path: L0 + ".min_values",
	},
	{
		code: "FILE_UPLOAD_MAX_VALUES_OUT_OF_RANGE",
		kind: "modal",
		pass: () => modal(label(upload({ max_values: 10 }))),
		fail: () => modal(label(upload({ max_values: 11 }))),
		path: L0 + ".max_values",
	},
	{
		code: "FILE_UPLOAD_TOO_MANY_FILE_TYPES",
		kind: "modal",
		pass: () => modal(label(upload({ file_types: times(10, (i) => ".e" + i) }))),
		fail: () => modal(label(upload({ file_types: times(11, (i) => ".e" + i) }))),
		path: L0 + ".file_types",
	},
	{
		code: "FILE_UPLOAD_FILE_TYPE_INVALID",
		kind: "modal",
		pass: () => modal(label(upload({ file_types: ["image", ".pdf"] }))),
		fail: () => modal(label(upload({ file_types: ["pdf"] }))),
		path: L0 + ".file_types[0]",
	},
	{
		code: "RADIO_GROUP_OPTIONS_COUNT",
		kind: "modal",
		pass: () => modal(label(radio([opt(0), opt(1)]))),
		fail: () => modal(label(radio([opt(0)]))),
		path: L0 + ".options",
	},
	{
		code: "RADIO_GROUP_MULTIPLE_DEFAULTS",
		kind: "modal",
		pass: () => modal(label(radio([opt(0, { default: true }), opt(1)]))),
		fail: () => modal(label(radio([opt(0, { default: true }), opt(1, { default: true })]))),
		path: L0 + ".options",
	},
	{
		code: "RADIO_OPTION_VALUE_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(radio([opt(0, { value: s(100) }), opt(1)]))),
		fail: () => modal(label(radio([opt(0, { value: s(101) }), opt(1)]))),
		path: L0 + ".options[0].value",
	},
	{
		code: "RADIO_OPTION_LABEL_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(radio([opt(0, { label: s(100) }), opt(1)]))),
		fail: () => modal(label(radio([opt(0, { label: s(101) }), opt(1)]))),
		path: L0 + ".options[0].label",
	},
	{
		code: "RADIO_OPTION_DESCRIPTION_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(radio([opt(0, { description: s(100) }), opt(1)]))),
		fail: () => modal(label(radio([opt(0, { description: s(101) }), opt(1)]))),
		path: L0 + ".options[0].description",
	},
	{
		code: "CHECKBOX_GROUP_OPTIONS_COUNT",
		kind: "modal",
		pass: () => modal(label(cbg(times(10, (i) => opt(i))))),
		fail: () => modal(label(cbg(times(11, (i) => opt(i))))),
		path: L0 + ".options",
	},
	{
		code: "CHECKBOX_GROUP_MIN_VALUES_OUT_OF_RANGE",
		kind: "modal",
		pass: () =>
			modal(
				label(
					cbg(
						times(10, (i) => opt(i)),
						{ min_values: 10 },
					),
				),
			),
		fail: () =>
			modal(
				label(
					cbg(
						times(10, (i) => opt(i)),
						{ min_values: 11 },
					),
				),
			),
		path: L0 + ".min_values",
	},
	{
		code: "CHECKBOX_GROUP_MAX_VALUES_OUT_OF_RANGE",
		kind: "modal",
		pass: () =>
			modal(
				label(
					cbg(
						times(10, (i) => opt(i)),
						{ max_values: 10 },
					),
				),
			),
		fail: () =>
			modal(
				label(
					cbg(
						times(10, (i) => opt(i)),
						{ max_values: 11 },
					),
				),
			),
		path: L0 + ".max_values",
	},
	{
		code: "CHECKBOX_OPTION_VALUE_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(cbg([opt(0, { value: s(100) })]))),
		fail: () => modal(label(cbg([opt(0, { value: s(101) })]))),
		path: L0 + ".options[0].value",
	},
	{
		code: "CHECKBOX_OPTION_LABEL_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(cbg([opt(0, { label: s(100) })]))),
		fail: () => modal(label(cbg([opt(0, { label: s(101) })]))),
		path: L0 + ".options[0].label",
	},
	{
		code: "CHECKBOX_OPTION_DESCRIPTION_TOO_LONG",
		kind: "modal",
		pass: () => modal(label(cbg([opt(0, { description: s(100) })]))),
		fail: () => modal(label(cbg([opt(0, { description: s(101) })]))),
		path: L0 + ".options[0].description",
	},
	{
		code: "COLOR_PICKER_DEFAULT_OUT_OF_RANGE",
		kind: "modal",
		pass: () => modal(label({ type: 28, custom_id: cid(), default: 0xffffff })),
		fail: () => modal(label({ type: 28, custom_id: cid(), default: 0x1000000 })),
		path: L0 + ".default",
	},
];

describe("every rule: valid boundary passes, one over fails at the exact path", () => {
	test("every rule case passes its boundary and fails one over at the exact path", () => {
		const failures: string[] = [];
		for (const c of cases) {
			try {
				const ok = validatePayload(c.pass(), c.kind);
				expect(ok.issues).toEqual([]);
				expect(ok.ok).toBe(true);
				const bad = validatePayload(c.fail(), c.kind);
				const hit = bad.issues.find((i) => i.code === c.code);
				expect(hit, JSON.stringify(bad.issues, null, 1)).toBeDefined();
				expect(hit?.path).toBe(c.path);
				const rule = RULES.find((r) => r.code === c.code);
				expect(bad.ok).toBe(
					rule?.severity !== "error" && bad.issues.every((i) => i.severity !== "error"),
				);
			} catch (error) {
				failures.push(`${c.code}: ${(error as Error).message}`);
			}
		}
		expect(failures).toEqual([]);
	});
});

test("the case table covers every rule in RULES", () => {
	const covered = new Set(cases.map((c) => c.code));
	expect(RULES.map((r) => r.code).filter((c) => !covered.has(c))).toEqual([]);
});

// Accepted and rejected values below were each sent to Discord's Create Message endpoint.
describe("matches what Discord's API accepted and rejected", () => {
	const codes = (payload: unknown) =>
		validatePayload(payload)
			.issues.filter((i) => i.severity === "error")
			.map((i) => `${i.code} ${i.path}`);

	const checkAll = <T>(items: T[], name: (item: T) => string, run: (item: T) => void) => {
		const failures: string[] = [];
		for (const item of items) {
			try {
				run(item);
			} catch (error) {
				failures.push(`${name(item)}: ${(error as Error).message}`);
			}
		}
		expect(failures).toEqual([]);
	};

	test("embed urls Discord accepted are accepted", () => {
		checkAll(
			[
				"",
				"HTTPS://EXAMPLE.COM/a",
				" https://example.com ",
				"http://localhost:3000",
				"https://example.com/a\tb",
				"https://example.com/a\nb",
				"https://example.com/a\uFEFFb",
			],
			(url) => JSON.stringify(url),
			(url) => {
				expect(codes(embed({ url }))).toEqual([]);
				expect(codes(embed({ author: { name: "a", url } }))).toEqual([]);
			},
		);
	});

	test("embed urls Discord rejected are rejected", () => {
		checkAll(
			[
				"  ",
				"example.com",
				"//example.com",
				"ftp://example.com/a",
				"attachment://a.png",
				"discord://-/channels/1",
				"https://",
				"https://exa mple.com",
				"https://example.com/a b",
				"https://example.com/a\u00A0b",
			],
			(url) => JSON.stringify(url),
			(url) => {
				expect(codes(embed({ url }))).toEqual(["EMBED_URL_SCHEME $.embeds[0].url"]);
				expect(codes(embed({ author: { name: "a", url } }))).toEqual([
					"EMBED_AUTHOR_URL_SCHEME $.embeds[0].author.url",
				]);
			},
		);
	});

	test("embed colors Discord rejected are rejected", () => {
		checkAll(
			[-1, 0x1000000],
			(color) => String(color),
			(color) => {
				expect(codes(embed({ color }))).toEqual(["EMBED_COLOR_OUT_OF_RANGE $.embeds[0].color"]);
			},
		);
	});

	test("every repeated select option value is reported, ignoring surrounding spaces", () => {
		const options = ["a", "b", "a", "a "].map((value, i) => opt(i, { value }));
		expect(codes({ components: [row(stringSelect({ options }))] })).toEqual([
			"STRING_SELECT_DUPLICATE_VALUE $.components[0].components[0].options[2].value",
			"STRING_SELECT_DUPLICATE_VALUE $.components[0].components[0].options[3].value",
		]);
	});

	test("hosts Discord accepted are accepted", () => {
		checkAll(
			[
				"https://foo.bar",
				"https://foo.com.",
				"https://foo.co-m",
				"https://user:pw@foo.com",
				"https://[::1]/",
				"https://127.0.0.1",
				"https://0.0.0.0",
				"https://localhost",
				"https://foo.com:99999",
				"https://foo.com?x",
				"https://münchen.de",
				"https://foo.рф",
				"https://💩.la",
				"https://xn--mnchen-3ya.de",
				`https://${"a".repeat(63)}.com`,
			],
			(url) => JSON.stringify(url),
			(url) => {
				expect(codes(embed({ url }))).toEqual([]);
			},
		);
	});

	test("hosts Discord rejected are rejected", () => {
		checkAll(
			[
				"https://foo",
				"https://foo/a.b",
				"https://foo?x=a.b",
				"https://user@foo",
				"https://a.b",
				"https://foo.",
				"https://localhost.",
				"https://.foo",
				"https://foo..bar",
				"https://foo.123",
				"https://foo.c1",
				"https://foo_bar.com",
				"https://-foo.com",
				"https://a-.com",
				"https://foo%20.com",
				"https://{host}.com",
				"https://foo.com:abc",
				"http://localhost:1",
				"https://999.1.1.1",
				"https://1.2.3",
				"https://[zz]/",
				`https://${"a".repeat(64)}.com`,
			],
			(url) => JSON.stringify(url),
			(url) => {
				expect(codes(embed({ url }))).toEqual(["EMBED_URL_SCHEME $.embeds[0].url"]);
			},
		);
	});

	test("text is trimmed before it is counted", () => {
		const pad = (n: number) => ` ${"a".repeat(n)} `;
		for (const ok of [
			{ content: pad(2000) },
			v2(td(pad(4000))),
			oneItem({ label: pad(100), description: pad(100) }),
			menu(menuItem({ label: pad(80) })),
			{ components: [row(btn({ label: pad(80) }))] },
			{ components: [row(stringSelect({ placeholder: pad(150) }))] },
		])
			expect(codes(ok)).toEqual([]);
		expect(codes(oneItem({ label: "  " }))).toEqual([
			"COLLAPSIBLE_ITEM_LABEL_LENGTH $.components[0].items[0].label",
		]);
		expect(codes(menu(menuItem({ label: "  " })))).toEqual([
			`MENU_ITEM_LABEL_LENGTH ${G0}.components[0].label`,
		]);
		expect(codes({ content: "   " })).toEqual(["MESSAGE_EMPTY $"]);
	});

	test("a link with an empty url is missing its url", () => {
		expect(codes(menu(menuLink("")))).toEqual([
			`MENU_ITEM_LINK_REQUIRES_URL ${G0}.components[0].url`,
		]);
		expect(codes({ components: [row(btn({ style: 5, custom_id: undefined, url: "" }))] })).toEqual([
			`BUTTON_LINK_REQUIRES_URL ${R0}.url`,
		]);
	});

	test("emojis Discord rejected are rejected", () => {
		checkAll(
			[
				{},
				{ name: "" },
				{ name: "zz" },
				{ name: "1" },
				{ name: "hi🔥" },
				{ name: "🔥🔥" },
				{ name: " 🔥 " },
				{ id: "abc", name: "x" },
				{ id: { toString: null } },
			],
			(emoji) => JSON.stringify(emoji),
			(emoji) => {
				expect(codes(menu(menuItem({ emoji })))).toEqual([
					`EMOJI_INVALID ${G0}.components[0].emoji`,
				]);
			},
		);
	});

	test("emojis Discord accepted are accepted", () => {
		checkAll(
			[
				{ name: "✔" },
				{ name: "▶️" },
				{ name: "🇺🇸" },
				{ name: "👨‍👩‍👧" },
				{ name: "👍🏽" },
				{ name: "©" },
				{ id: "100000000000000031" },
			],
			(emoji) => JSON.stringify(emoji),
			(emoji) => {
				expect(codes(menu(menuItem({ emoji })))).toEqual([]);
			},
		);
	});
});
