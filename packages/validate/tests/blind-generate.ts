import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validatePayload } from "../src/index.js";

type Json = Record<string, unknown>;

export interface BlindCase {
	name: string;
	payload: unknown;
}

export interface BlindVerdicts {
	name: string;
	payload: unknown;
	previewcord: {
		verdict: "accept" | "reject";
		codes: string[];
	};
	discord?: "accept" | "reject";
	discord_error?: string;
}

export const SEED = 20261225;

const opt = (i: number, extra: Json = {}): Json => ({
	label: `Option ${i}`,
	value: `option_${i}`,
	...extra,
});

const opts = (count: number): Json[] => Array.from({ length: count }, (_, i) => opt(i + 1));

const button = (extra: Json = {}): Json => ({
	type: 2,
	style: 1,
	label: "Continue",
	custom_id: "action:continue",
	...extra,
});

const linkButton = (url: unknown = "https://example.com/guide", extra: Json = {}): Json => ({
	type: 2,
	style: 5,
	label: "Guide",
	url,
	...extra,
});

const actionRow = (...components: unknown[]): Json => ({ type: 1, components });

const stringSelect = (extra: Json = {}): Json => ({
	type: 3,
	custom_id: "action:pick",
	options: [opt(1), opt(2)],
	...extra,
});

const rowMessage = (...components: unknown[]): Json => ({
	content: "Choose an option.",
	components: [actionRow(...components)],
});

const selectMessage = (select: Json): Json => rowMessage(select);

const embedMessage = (embed: Json): Json => ({ embeds: [embed] });

const baseSection = (
	components: unknown[] = [{ type: 10, content: "Ticket summary" }],
	extra: Json = {},
): Json => ({
	type: 9,
	components,
	accessory: { type: 11, media: { url: "https://example.com/thumb.png" } },
	...extra,
});

const baseV2 = (extra: Json = {}): Json => ({
	flags: 32768,
	components: [
		{
			type: 17,
			accent_color: 0x5865f2,
			components: [
				{ type: 10, content: "## Support summary\nEverything is on track." },
				{ type: 14, divider: true, spacing: 2 },
				baseSection([{ type: 10, content: "Your ticket was opened." }]),
				{
					type: 12,
					items: [{ media: { url: "https://example.com/a.png" }, description: "Preview" }],
				},
			],
		},
		{
			type: 24,
			items: [
				{
					label: "Details",
					description: "More information",
					expanded: true,
					components: [{ type: 10, content: "The ticket is assigned." }],
				},
			],
		},
		{
			type: 1,
			components: [
				{ type: 25, groups: [{ label: "More", components: [menuItem()] }] },
				button({ label: "Refresh", custom_id: "ticket:refresh" }),
				linkButton("https://example.com/ticket", { label: "Open in browser" }),
			],
		},
	],
	...extra,
});

const menuItem = (extra: Json = {}): Json => ({
	type: 26,
	label: "Copy id",
	custom_id: "ticket:copy",
	...extra,
});

const overflow = (groups: unknown[]): Json => ({ type: 25, groups });

const v2With = (component: unknown): Json => ({ flags: 32768, components: [component] });

const label = (component: unknown, extra: Json = {}): Json => ({
	type: 18,
	label: "Field",
	component,
	...extra,
});

const textInput = (extra: Json = {}): Json => ({
	type: 4,
	style: 1,
	custom_id: "form:field",
	...extra,
});

const modal = (components: unknown[], extra: Json = {}): Json => ({
	custom_id: "support_form",
	title: "Support request",
	components,
	...extra,
});

const baseModal = (extra: Json = {}): Json =>
	modal(
		[
			label(
				textInput({
					custom_id: "form:subject",
					required: true,
					min_length: 1,
					max_length: 100,
					placeholder: "Short summary",
				}),
				{ label: "Subject" },
			),
			label(
				textInput({
					style: 2,
					custom_id: "form:details",
					required: false,
					max_length: 1000,
				}),
				{ label: "Details", description: "What happened?" },
			),
			label(
				stringSelect({
					custom_id: "form:priority",
					options: [
						opt(1, { label: "Normal", value: "normal" }),
						opt(2, { label: "High", value: "high" }),
					],
				}),
				{ label: "Priority" },
			),
			label(
				{
					type: 19,
					custom_id: "form:files",
					min_values: 0,
					max_values: 3,
					required: false,
					file_types: ["image", ".pdf"],
				},
				{ label: "Attachments" },
			),
			label(
				{
					type: 21,
					custom_id: "form:rating",
					options: [
						{ label: "Good", value: "good" },
						{ label: "Bad", value: "bad" },
					],
				},
				{ label: "Rating" },
			),
		],
		extra,
	);

const baseModalExtras = (extra: Json = {}): Json =>
	modal(
		[
			label(
				{
					type: 22,
					custom_id: "pref:topics",
					options: [
						{ label: "Billing", value: "billing" },
						{ label: "Technical", value: "technical" },
					],
					min_values: 1,
					max_values: 2,
				},
				{ label: "Topics" },
			),
			label({ type: 23, custom_id: "pref:alerts", default: true }, { label: "Alerts" }),
			label({ type: 28, custom_id: "pref:accent", default: 0x5865f2 }, { label: "Accent" }),
		],
		{ custom_id: "settings_form", title: "Preferences", ...extra },
	);

const modalWithLabel = (component: unknown, extra: Json = {}): Json =>
	modal([label(component, extra)]);

const poll = (extra: Json = {}): Json => ({
	question: { text: "Which day works best?" },
	answers: [{ poll_media: { text: "Monday" } }, { poll_media: { text: "Tuesday" } }],
	...extra,
});

const pollWithAnswers = (count: number, extra: Json = {}): Json =>
	poll({
		answers: Array.from({ length: count }, (_, i) => ({
			poll_media: { text: `Day ${i + 1}` },
		})),
		...extra,
	});

export function generateBlindCases(): BlindCase[] {
	const cases: BlindCase[] = [];
	const names = new Set<string>();
	let state = SEED >>> 0;
	const rand = (): number => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
	const seededText = (length: number): string => {
		let text = "";
		for (let i = 0; i < length; i++) {
			text += alphabet.charAt(Math.floor(rand() * alphabet.length));
		}
		return text;
	};
	const add = (name: string, payload: unknown): void => {
		if (names.has(name)) throw new Error(`Duplicate blind case name: ${name}`);
		names.add(name);
		cases.push({ name, payload });
	};

	add("message: valid baseline", {
		content: "Ticket update for the support queue.",
		embeds: [
			{
				title: "Ticket update",
				description: "A support agent replied to your request.",
				color: 0x5865f2,
				fields: [{ name: "Status", value: "Waiting on you", inline: true }],
			},
		],
		components: [
			actionRow(button({ label: "Open ticket", custom_id: "ticket:open" }), linkButton()),
			actionRow(stringSelect({ custom_id: "ticket:priority" })),
		],
	});
	add("message: content empty string", { content: "" });
	add("message: content whitespace only", { content: "   \t\n" });
	add("message: content zero width space", { content: "\u200b" });
	add("message: content 1999 chars", { content: seededText(1999) });
	add("message: content 2000 chars", { content: seededText(2000) });
	add("message: content 2001 chars", { content: seededText(2001) });
	add("message: content 2000 padded", { content: `  ${"a".repeat(2000)}  ` });
	add("message: content 1000 fire emoji", {
		content: Array.from({ length: 1000 }, () => "🔥").join(""),
	});
	add("message: content 1001 fire emoji", {
		content: Array.from({ length: 1001 }, () => "🔥").join(""),
	});
	add("message: content number", { content: 42 });
	add("message: empty object", {});
	add("message: null payload", null);
	add("message: unknown top field", { content: "Hello", made_up_field: true });
	add("message: message_reference empty object", {
		content: "Replying to something.",
		message_reference: {},
	});
	add("message: nonce 25", { content: "Nonce test", nonce: seededText(25) });
	add("message: nonce 26", { content: "Nonce test", nonce: seededText(26) });
	add("message: tts true", { content: "Spoken update.", tts: true });
	add("message: flags unknown bit", { content: "Flags test", flags: 1 });
	add("message: flags ephemeral", { content: "Flags test", flags: 64 });
	add("message: flags v2 bit with content", {
		content: "Flags test",
		flags: 32768,
	});
	add("message: sticker_ids wrong type", { content: "Sticker test", sticker_ids: "1" });
	add("message: attachment description 1024", {
		content: "Attachment test",
		attachments: [{ id: 0, filename: "notes.txt", description: seededText(1024) }],
	});
	add("message: attachment description 1025", {
		content: "Attachment test",
		attachments: [{ id: 0, filename: "notes.txt", description: seededText(1025) }],
	});

	for (const n of [256, 257]) {
		add(`embed: title ${n}`, embedMessage({ title: seededText(n) }));
	}
	for (const n of [4096, 4097]) {
		add(`embed: description ${n}`, embedMessage({ description: seededText(n) }));
	}
	add("embed: fields 25", {
		embeds: [
			{
				fields: Array.from({ length: 25 }, (_, i) => ({
					name: `Field ${i + 1}`,
					value: "Value",
				})),
			},
		],
	});
	add("embed: fields 26", {
		embeds: [
			{
				fields: Array.from({ length: 26 }, (_, i) => ({
					name: `Field ${i + 1}`,
					value: "Value",
				})),
			},
		],
	});
	for (const n of [256, 257]) {
		add(`embed: field name ${n}`, {
			embeds: [{ fields: [{ name: seededText(n), value: "Value" }] }],
		});
	}
	for (const n of [1024, 1025]) {
		add(`embed: field value ${n}`, {
			embeds: [{ fields: [{ name: "Field", value: seededText(n) }] }],
		});
	}
	for (const n of [2048, 2049]) {
		add(`embed: footer text ${n}`, embedMessage({ footer: { text: seededText(n) } }));
	}
	for (const n of [256, 257]) {
		add(`embed: author name ${n}`, embedMessage({ author: { name: seededText(n) } }));
	}
	const total6000 = {
		embeds: [
			{
				title: seededText(256),
				description: seededText(4096),
				fields: [{ name: seededText(256), value: seededText(1024) }],
				author: { name: seededText(256) },
				footer: { text: seededText(112) },
			},
		],
	};
	add("embed: total 6000", total6000);
	add("embed: total 6001", {
		embeds: [
			{
				title: seededText(256),
				description: seededText(4096),
				fields: [{ name: seededText(256), value: seededText(1024) }],
				author: { name: seededText(256) },
				footer: { text: seededText(113) },
			},
		],
	});
	add("embed: color -1", embedMessage({ color: -1 }));
	add("embed: color 16777215", embedMessage({ color: 16777215 }));
	add("embed: color 16777216", embedMessage({ color: 16777216 }));
	add("embed: color string", embedMessage({ color: "red" }));
	add("embed: timestamp valid", embedMessage({ timestamp: "2026-12-25T12:00:00.000Z" }));
	add("embed: timestamp invalid", embedMessage({ timestamp: "not-a-date" }));
	add("embed: url https path", embedMessage({ url: "https://example.com/path" }));
	add("embed: url 2048", embedMessage({ url: `https://example.com/${"a".repeat(2048 - 20)}` }));
	add("embed: url 2049", embedMessage({ url: `https://example.com/${"a".repeat(2049 - 20)}` }));
	add("embed: url empty", embedMessage({ url: "" }));
	add("embed: url ftp", embedMessage({ url: "ftp://example.com/file" }));
	add("embed: url javascript", embedMessage({ url: "javascript:alert(1)" }));
	add(
		"embed: image attachment missing",
		embedMessage({ image: { url: "attachment://missing.png" } }),
	);
	add("embed: field name empty", {
		embeds: [{ fields: [{ name: "", value: "Value" }] }],
	});
	add("embed: field value empty", {
		embeds: [{ fields: [{ name: "Field", value: "" }] }],
	});
	add("embed: wrong type string", { embeds: ["not an embed"] });

	add("poll: valid baseline", poll());
	add("poll: question 300", poll({ question: { text: seededText(300) } }));
	add("poll: question 301", poll({ question: { text: seededText(301) } }));
	add("poll: answers 10", pollWithAnswers(10));
	add("poll: answers 11", pollWithAnswers(11));
	add("poll: answer 55", {
		answers: [{ poll_media: { text: seededText(55) } }],
	});
	add("poll: answer 56", {
		answers: [{ poll_media: { text: seededText(56) } }],
	});
	add("poll: duration 768", poll({ duration: 768 }));
	add("poll: duration 769", poll({ duration: 769 }));
	add("poll: missing question", poll({ question: undefined }));
	add("poll: question empty", poll({ question: { text: "" } }));

	add("mentions: parse users roles", {
		content: "Ping <@123456789012345678>",
		allowed_mentions: { parse: ["users", "roles"] },
	});
	add("mentions: parse unknown", {
		content: "Ping",
		allowed_mentions: { parse: ["bots"] },
	});
	add("mentions: parse conflict users", {
		content: "Ping",
		allowed_mentions: { parse: ["users"], users: ["123456789012345678"] },
	});
	add("mentions: roles 101", {
		content: "Ping",
		allowed_mentions: {
			roles: Array.from({ length: 101 }, (_, i) => String(100000000000000000 + i)),
		},
	});
	add("mentions: replied_user string", {
		content: "Ping",
		allowed_mentions: { replied_user: "true" },
	});
	add("mentions: wrong type array", {
		content: "Ping",
		allowed_mentions: [],
	});

	add("components: 5 action rows", {
		content: "Rows test",
		components: Array.from({ length: 5 }, (_, i) =>
			actionRow(button({ label: `Row ${i + 1}`, custom_id: `row:${i + 1}` })),
		),
	});
	add("components: 6 action rows", {
		content: "Rows test",
		components: Array.from({ length: 6 }, (_, i) =>
			actionRow(button({ label: `Row ${i + 1}`, custom_id: `row:${i + 1}` })),
		),
	});
	add("components: row with 5 buttons", {
		content: "Buttons test",
		components: [
			actionRow(
				...Array.from({ length: 5 }, (_, i) =>
					button({ label: `Button ${i + 1}`, custom_id: `button:${i + 1}` }),
				),
			),
		],
	});
	add("components: row with 6 buttons", {
		content: "Buttons test",
		components: [
			actionRow(
				...Array.from({ length: 6 }, (_, i) =>
					button({ label: `Button ${i + 1}`, custom_id: `button:${i + 1}` }),
				),
			),
		],
	});
	add("components: row mixing select and button", {
		content: "Mixed row",
		components: [actionRow(stringSelect(), button({ custom_id: "mixed:continue" }))],
	});
	add("components: button label 81", rowMessage(button({ label: seededText(81) })));
	add("components: button blank label", rowMessage(button({ label: "" })));
	add("components: button style 7", rowMessage(button({ style: 7 })));
	add("components: button link missing url", rowMessage(linkButton(undefined, { url: undefined })));
	add("components: button primary with url", rowMessage(button({ url: "https://example.com" })));
	add("components: button premium without sku", rowMessage(button({ style: 6 })));
	add(
		"components: button url 512",
		rowMessage(linkButton(`https://example.com/${"a".repeat(512 - 20)}`)),
	);
	add(
		"components: button url 513",
		rowMessage(linkButton(`https://example.com/${"a".repeat(513 - 20)}`)),
	);
	add("components: button emoji unicode", rowMessage(button({ emoji: { name: "🔥" } })));
	add("components: button emoji nonemoji", rowMessage(button({ emoji: { name: "abc" } })));
	add("components: button emoji id number", rowMessage(button({ emoji: { id: 123, name: "x" } })));
	add("components: custom_id empty", rowMessage(button({ custom_id: "" })));
	add("components: custom_id 101", rowMessage(button({ custom_id: seededText(101) })));
	add("components: duplicate custom_id", {
		content: "Duplicate custom ids",
		components: [
			actionRow(
				button({ label: "One", custom_id: "same:id" }),
				button({ label: "Two", custom_id: "same:id" }),
			),
		],
	});
	add("components: duplicate component id", {
		content: "Duplicate component ids",
		components: [
			actionRow(
				button({ label: "One", custom_id: "one:id", id: 7 }),
				button({ label: "Two", custom_id: "two:id", id: 7 }),
			),
		],
	});
	add("components: component id above int32", rowMessage(button({ id: 2147483648 })));
	add("components: unknown type 99", { content: "Unknown type", components: [{ type: 99 }] });

	add("select: 25 options", selectMessage(stringSelect({ options: opts(25) })));
	add("select: 26 options", selectMessage(stringSelect({ options: opts(26) })));
	add(
		"select: duplicate value",
		selectMessage(
			stringSelect({
				options: [opt(1), opt(2, { value: "option_1" })],
			}),
		),
	);
	add(
		"select: duplicate padded value",
		selectMessage(
			stringSelect({
				options: [opt(1), opt(2, { value: " option_1 " })],
			}),
		),
	);
	add(
		"select: case different values",
		selectMessage(
			stringSelect({
				options: [opt(1, { value: "Normal" }), opt(2, { value: "normal" })],
			}),
		),
	);
	add(
		"select: option blank label",
		selectMessage(stringSelect({ options: [opt(1, { label: "  " })] })),
	);
	add(
		"select: option label 101",
		selectMessage(stringSelect({ options: [opt(1, { label: seededText(101) })] })),
	);
	add(
		"select: option value 101",
		selectMessage(stringSelect({ options: [opt(1, { value: seededText(101) })] })),
	);
	add(
		"select: option description 101",
		selectMessage(stringSelect({ options: [opt(1, { description: seededText(101) })] })),
	);
	add("select: placeholder 151", selectMessage(stringSelect({ placeholder: seededText(151) })));
	add("select: max_values 26", selectMessage(stringSelect({ max_values: 26 })));
	add(
		"select: min greater than max",
		selectMessage(stringSelect({ min_values: 3, max_values: 2 })),
	);
	add("select: max exceeds options", selectMessage(stringSelect({ max_values: 5 })));
	add(
		"select: defaults exceed max",
		selectMessage(
			stringSelect({
				options: [opt(1, { default: true }), opt(2, { default: true })],
				max_values: 1,
			}),
		),
	);
	add(
		"select: user default valid",
		selectMessage({
			type: 5,
			custom_id: "user:pick",
			default_values: [{ id: "123456789012345678", type: "user" }],
		}),
	);
	add(
		"select: channel_types wrong type",
		selectMessage({
			type: 8,
			custom_id: "channel:pick",
			channel_types: ["guild"],
		}),
	);
	add(
		"select: disabled in modal",
		baseModal({ components: [label(stringSelect({ disabled: true }))] }),
	);
	add("select: missing custom_id", selectMessage(stringSelect({ custom_id: undefined })));

	add("v2: valid baseline", baseV2());
	add("v2: baseline without flags", baseV2({ flags: undefined }));
	add("v2: baseline with content", baseV2({ content: "Extra text" }));
	add("v2: components 40", {
		flags: 32768,
		components: Array.from({ length: 40 }, (_, i) => ({ type: 10, content: `Item ${i + 1}` })),
	});
	add("v2: components 41", {
		flags: 32768,
		components: Array.from({ length: 41 }, (_, i) => ({ type: 10, content: `Item ${i + 1}` })),
	});
	add("v2: text display 4001", v2With({ type: 10, content: seededText(4001) }));
	add(
		"v2: text display total 4001",
		v2With({
			type: 17,
			components: [
				{ type: 10, content: seededText(2000) },
				{ type: 10, content: seededText(2001) },
			],
		}),
	);
	add("v2: text display empty", v2With({ type: 10, content: "" }));
	add(
		"v2: section four components",
		v2With(
			baseSection([
				{ type: 10, content: "One" },
				{ type: 10, content: "Two" },
				{ type: 10, content: "Three" },
				{ type: 10, content: "Four" },
			]),
		),
	);
	add("v2: section missing accessory", v2With(baseSection(undefined, { accessory: undefined })));
	add(
		"v2: section text display accessory",
		v2With(
			baseSection(undefined, {
				accessory: { type: 10, content: "Not an accessory" },
			}),
		),
	);
	add(
		"v2: container nested container",
		v2With({
			type: 17,
			components: [{ type: 17, components: [{ type: 10, content: "Nested" }] }],
		}),
	);
	add(
		"v2: container accent 16777215",
		v2With({ type: 17, accent_color: 16777215, components: [{ type: 10, content: "x" }] }),
	);
	add(
		"v2: container accent 16777216",
		v2With({ type: 17, accent_color: 16777216, components: [{ type: 10, content: "x" }] }),
	);
	add(
		"v2: container accent string",
		v2With({ type: 17, accent_color: "blue", components: [{ type: 10, content: "x" }] }),
	);
	add("v2: separator spacing 0", v2With({ type: 14, spacing: 0 }));
	add("v2: separator spacing 3", v2With({ type: 14, spacing: 3 }));
	add("v2: separator divider string", v2With({ type: 14, divider: "yes" }));
	add(
		"v2: thumbnail size 5",
		v2With({ type: 11, media: { url: "https://example.com/a.png" }, size: 5 }),
	);
	add("v2: thumbnail url invalid", v2With({ type: 11, media: { url: "not a url" } }));
	add(
		"v2: thumbnail description 1025",
		v2With({
			type: 11,
			media: { url: "https://example.com/a.png" },
			description: seededText(1025),
		}),
	);
	add(
		"v2: gallery 11 items",
		v2With({
			type: 12,
			items: Array.from({ length: 11 }, (_, i) => ({
				media: { url: `https://example.com/${i + 1}.png` },
			})),
		}),
	);
	add("v2: file attachment url", v2With({ type: 13, file: { url: "attachment://notes.pdf" } }));
	add(
		"v2: file external url",
		v2With({ type: 13, file: { url: "https://example.com/notes.pdf" } }),
	);
	add(
		"v2: collapsible 11 items",
		v2With({
			type: 24,
			items: Array.from({ length: 11 }, (_, i) => ({
				label: `Item ${i + 1}`,
				components: [{ type: 10, content: "Body" }],
			})),
		}),
	);
	add("v2: collapsible 0 items", v2With({ type: 24, items: [] }));
	add(
		"v2: collapsible label 101",
		v2With({
			type: 24,
			items: [{ label: seededText(101), components: [{ type: 10, content: "Body" }] }],
		}),
	);
	add(
		"v2: collapsible label empty",
		v2With({
			type: 24,
			items: [{ label: "", components: [{ type: 10, content: "Body" }] }],
		}),
	);
	add(
		"v2: collapsible description 101",
		v2With({
			type: 24,
			items: [
				{
					label: "Item",
					description: seededText(101),
					components: [{ type: 10, content: "Body" }],
				},
			],
		}),
	);
	add(
		"v2: collapsible item components empty",
		v2With({
			type: 24,
			items: [{ label: "Item", components: [] }],
		}),
	);
	add(
		"v2: collapsible nested collapsible",
		v2With({
			type: 24,
			items: [{ label: "Item", components: [{ type: 24, items: [] }] }],
		}),
	);
	add(
		"v2: overflow 9 groups",
		v2With(
			overflow(
				Array.from({ length: 9 }, (_, i) => ({
					label: `Group ${i + 1}`,
					components: [menuItem({ label: `Item ${i + 1}`, custom_id: `menu:${i + 1}` })],
				})),
			),
		),
	);
	add(
		"v2: overflow 9 items",
		v2With(
			overflow([
				{
					components: Array.from({ length: 9 }, (_, i) =>
						menuItem({ label: `Item ${i + 1}`, custom_id: `menu:${i + 1}` }),
					),
				},
			]),
		),
	);
	add(
		"v2: overflow group label 81",
		v2With(overflow([{ label: seededText(81), components: [menuItem()] }])),
	);
	add(
		"v2: menu item label 81",
		v2With(overflow([{ components: [menuItem({ label: seededText(81) })] }])),
	);
	add(
		"v2: menu item description 101",
		v2With(overflow([{ components: [menuItem({ description: seededText(101) })] }])),
	);
	add("v2: menu item style 4", v2With(overflow([{ components: [menuItem({ style: 4 })] }])));
	add(
		"v2: menu item link valid",
		v2With(
			overflow([
				{ components: [menuItem({ style: 3, custom_id: undefined, url: "https://example.com" })] },
			]),
		),
	);
	add(
		"v2: menu item link missing url",
		v2With(overflow([{ components: [menuItem({ style: 3, custom_id: undefined })] }])),
	);
	add(
		"v2: menu item link with custom_id",
		v2With(overflow([{ components: [menuItem({ style: 3, url: "https://example.com" })] }])),
	);
	add(
		"v2: menu item missing custom_id",
		v2With(overflow([{ components: [menuItem({ custom_id: undefined })] }])),
	);
	add("v2: menu item outside group", v2With(menuItem()));

	add("modal: valid baseline", baseModal());
	add("modal: extras baseline", baseModalExtras());
	add("modal: missing title", baseModal({ title: undefined }));
	add("modal: title empty", baseModal({ title: "" }));
	add("modal: title 46", baseModal({ title: seededText(46) }));
	add("modal: custom_id empty", baseModal({ custom_id: "" }));
	add("modal: custom_id 101", baseModal({ custom_id: seededText(101) }));
	add("modal: components 0", modal([]));
	add(
		"modal: components 6",
		modal([
			label(textInput({ custom_id: "form:one" })),
			label(textInput({ custom_id: "form:two" })),
			label(textInput({ custom_id: "form:three" })),
			label(textInput({ custom_id: "form:four" })),
			label(textInput({ custom_id: "form:five" })),
			label(textInput({ custom_id: "form:six" })),
		]),
	);
	add("modal: top level button", modal([button()]));
	add(
		"modal: legacy action row",
		modal([actionRow(textInput({ custom_id: "legacy:field", label: "Legacy" }))]),
	);
	add("modal: label missing label", modal([label(textInput(), { label: undefined })]));
	add("modal: label 46", modalWithLabel(textInput(), { label: seededText(46) }));
	add("modal: label empty", modalWithLabel(textInput(), { label: "" }));
	add(
		"modal: label description 101",
		modalWithLabel(textInput(), { description: seededText(101) }),
	);
	add("modal: label missing component", modal([{ type: 18, label: "Field" }]));
	add("modal: label child button", modalWithLabel(button()));
	add("modal: text input style 3", modalWithLabel(textInput({ style: 3 })));
	add("modal: text input missing custom_id", modalWithLabel(textInput({ custom_id: undefined })));
	add("modal: text input min_length -1", modalWithLabel(textInput({ min_length: -1 })));
	add("modal: text input max_length 0", modalWithLabel(textInput({ max_length: 0 })));
	add("modal: text input max_length 4001", modalWithLabel(textInput({ max_length: 4001 })));
	add(
		"modal: text input min above max",
		modalWithLabel(textInput({ min_length: 100, max_length: 50 })),
	);
	add("modal: text input value 4001", modalWithLabel(textInput({ value: seededText(4001) })));
	add("modal: text input label inside label", modalWithLabel(textInput({ label: "Inner label" })));
	add("modal: text input disabled", modalWithLabel(textInput({ disabled: true })));
	add(
		"modal: file upload min 0 required",
		modalWithLabel({
			type: 19,
			custom_id: "form:files",
			min_values: 0,
		}),
	);
	add(
		"modal: file upload min 0 optional",
		modalWithLabel({
			type: 19,
			custom_id: "form:files",
			min_values: 0,
			required: false,
		}),
	);
	add(
		"modal: file upload max 11",
		modalWithLabel({
			type: 19,
			custom_id: "form:files",
			max_values: 11,
		}),
	);
	add(
		"modal: file upload types 11",
		modalWithLabel({
			type: 19,
			custom_id: "form:files",
			file_types: Array.from({ length: 11 }, (_, i) => `.ext${i + 1}`),
		}),
	);
	add(
		"modal: file upload type no dot",
		modalWithLabel({
			type: 19,
			custom_id: "form:files",
			file_types: ["pdf"],
		}),
	);
	add(
		"modal: radio group 1 option",
		modalWithLabel({
			type: 21,
			custom_id: "form:choice",
			options: [{ label: "One", value: "one" }],
		}),
	);
	add(
		"modal: radio group 11 options",
		modalWithLabel({
			type: 21,
			custom_id: "form:choice",
			options: opts(11),
		}),
	);
	add(
		"modal: radio multiple defaults",
		modalWithLabel({
			type: 21,
			custom_id: "form:choice",
			options: [
				{ label: "One", value: "one", default: true },
				{ label: "Two", value: "two", default: true },
			],
		}),
	);
	add(
		"modal: radio option blank label",
		modalWithLabel({
			type: 21,
			custom_id: "form:choice",
			options: [
				{ label: "", value: "one" },
				{ label: "Two", value: "two" },
			],
		}),
	);
	add(
		"modal: radio option label 101",
		modalWithLabel({
			type: 21,
			custom_id: "form:choice",
			options: [
				{ label: seededText(101), value: "one" },
				{ label: "Two", value: "two" },
			],
		}),
	);
	add(
		"modal: checkbox group 0 options",
		modalWithLabel({
			type: 22,
			custom_id: "form:checks",
			options: [],
		}),
	);
	add(
		"modal: checkbox group 11 options",
		modalWithLabel({
			type: 22,
			custom_id: "form:checks",
			options: opts(11),
		}),
	);
	add(
		"modal: checkbox group min 0 required",
		modalWithLabel({
			type: 22,
			custom_id: "form:checks",
			options: opts(2),
			min_values: 0,
		}),
	);
	add(
		"modal: checkbox group min 0 optional",
		modalWithLabel({
			type: 22,
			custom_id: "form:checks",
			options: opts(2),
			min_values: 0,
			required: false,
		}),
	);
	add(
		"modal: checkbox group max 11",
		modalWithLabel({
			type: 22,
			custom_id: "form:checks",
			options: opts(2),
			max_values: 11,
		}),
	);
	add(
		"modal: checkbox option blank value",
		modalWithLabel({
			type: 22,
			custom_id: "form:checks",
			options: [{ label: "One", value: "" }],
		}),
	);
	add("modal: checkbox missing custom_id", modalWithLabel({ type: 23 }));
	add(
		"modal: checkbox disabled",
		modalWithLabel({ type: 23, custom_id: "form:check", disabled: true }),
	);
	add(
		"modal: color picker 16777216",
		modalWithLabel({ type: 28, custom_id: "form:color", default: 16777216 }),
	);
	add(
		"modal: color picker string",
		modalWithLabel({ type: 28, custom_id: "form:color", default: "blue" }),
	);
	add("modal: top level text display", modal([{ type: 10, content: "Modal note" }]));
	add(
		"modal: text display total 4001",
		modal([
			{ type: 10, content: seededText(2000) },
			{ type: 10, content: seededText(2001) },
		]),
	);
	add("modal: unknown extra field", baseModal({ extra_field: true }));
	add(
		"modal: duplicate custom_id",
		modal([
			label(textInput({ custom_id: "form:same" })),
			label(textInput({ custom_id: "form:same" })),
		]),
	);

	return cases;
}

export function previewVerdict(payload: unknown): BlindVerdicts["previewcord"] {
	const result = validatePayload(payload);
	return {
		verdict: result.ok ? "accept" : "reject",
		codes: [...new Set(result.issues.map((issue) => issue.code))].sort(),
	};
}

if (import.meta.main) {
	const args = new Set(process.argv.slice(2));
	const outPath = fileURLToPath(new URL("./discord-verdicts-blind.json", import.meta.url));
	if (existsSync(outPath)) {
		const existing = JSON.parse(readFileSync(outPath, "utf8")) as unknown;
		if (
			Array.isArray(existing) &&
			existing.some((entry) => typeof entry === "object" && entry !== null && "discord" in entry) &&
			!args.has("--force")
		) {
			process.stderr.write(
				"discord-verdicts-blind.json already holds Discord answers; pass --force to regenerate the pre-contact file.\n",
			);
			process.exit(1);
		}
	}
	const cases = generateBlindCases();
	const entries: BlindVerdicts[] = cases.map((item) => ({
		name: item.name,
		payload: item.payload,
		previewcord: previewVerdict(item.payload),
	}));
	const raw = `${JSON.stringify(entries, null, "\t")}\n`;
	const { format } = await import("oxfmt");
	const formatted = await format("discord-verdicts-blind.json", raw, {
		useTabs: true,
		printWidth: 100,
	});
	writeFileSync(outPath, formatted.code);
	process.stdout.write(`Wrote ${entries.length} blind payloads to ${outPath}\n`);
}
