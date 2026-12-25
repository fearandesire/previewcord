import type { EvalTask } from "./tasks.ts";

/**
 * Held-out briefs for the no-tool vs previewcord benchmark. None of these briefs or their
 * reference payloads were used to build the tool or its skill; they were added with the
 * benchmark on 2026-12-25. Some cover areas also touched by development briefs with different
 * details (modal form, channel list, game-night poll): new, not topic-disjoint. Same shape and
 * checks as `tasks.ts`.
 */
// oxlint-disable-next-line typescript/no-explicit-any -- checks probe arbitrary agent JSON
type Json = Record<string, any>;

const all = (node: unknown): Json[] => {
	const out: Json[] = [];
	const walk = (value: unknown) => {
		if (Array.isArray(value)) value.forEach(walk);
		else if (value && typeof value === "object") {
			const object = value as Json;
			if (typeof object.type === "number") out.push(object);
			Object.values(object).forEach(walk);
		}
	};
	walk(node);
	return out;
};
const ofType = (payload: Json, type: number) =>
	all(payload.components).filter((c) => c.type === type);
const need = (ok: unknown, problem: string) => (ok ? [] : [problem]);
const V2 = 1 << 15;
const text = (payload: Json) => JSON.stringify(payload).toLowerCase();

const hasField = (p: Json, name: string, value: string | RegExp, inline?: boolean) =>
	(p.embeds ?? []).some((embed: Json) =>
		(embed.fields ?? []).some((field: Json) => {
			const valueOk =
				typeof value === "string" ? field.value === value : value.test(field.value ?? "");
			return (
				field.name === name && valueOk && (inline === undefined || Boolean(field.inline) === inline)
			);
		}),
	);

export const HELDOUT_TASKS: EvalTask[] = [
	{
		id: "rules-v2",
		file: "payload.json",
		brief:
			"Post the server rules as a Components V2 message: one container with accent color 0x5865F2, a '# Server rules' heading, a welcome line 'Be kind and help each other.', a divider separator, then three numbered rules as separate text displays: '1. Follow the Discord Terms of Service.', '2. Keep discussions on topic.', and '3. No spam or self-promotion.' Finish with a row holding a link button 'Read the full rules' to https://example.com/rules.",
		check: (p) => [
			...need(((p.flags ?? 0) & V2) !== 0, "IS_COMPONENTS_V2 flag"),
			...need(p.content === undefined && p.embeds === undefined, "no content/embeds"),
			...need(ofType(p, 17).length === 1, "one container"),
			...need(ofType(p, 17)[0]?.accent_color === 0x5865f2, "container accent color"),
			...need(text(p).includes("server rules"), "heading"),
			...need(text(p).includes("be kind and help each other"), "welcome line"),
			...need(ofType(p, 14).length >= 1, "divider separator"),
			...need(text(p).includes("follow the discord terms of service"), "rule 1"),
			...need(text(p).includes("keep discussions on topic"), "rule 2"),
			...need(text(p).includes("no spam or self-promotion"), "rule 3"),
			...need(
				ofType(p, 2).some(
					(b) =>
						b.style === 5 &&
						b.label === "Read the full rules" &&
						b.url === "https://example.com/rules",
				),
				"link button",
			),
		],
	},
	{
		id: "report-modal",
		file: "payload.json",
		brief:
			"The modal our /report command opens: title 'Report an issue', custom_id 'report:issue'. Three Label-wrapped fields: a required short text input for the issue title (custom_id 'title', max 80 characters), a required paragraph input for what happened (custom_id 'details', max 1200 characters), and a required dropdown to pick a priority (Low, Normal, High with values low, normal, high, custom_id 'priority').",
		check: (p, kind) => {
			const inputs = all(p.components).filter((c) => c.type === 4);
			const select = all(p.components).find((c) => c.type === 3);
			return [
				...need(kind === "modal", "is a modal"),
				...need(
					p.title === "Report an issue" && p.custom_id === "report:issue",
					"title and custom_id",
				),
				...need(ofType(p, 18).length >= 3, "three Label components"),
				...need(
					inputs.some(
						(i) =>
							i.style === 1 &&
							i.custom_id === "title" &&
							i.max_length === 80 &&
							i.required === true,
					),
					"required short title input max 80",
				),
				...need(
					inputs.some(
						(i) =>
							i.style === 2 &&
							i.custom_id === "details" &&
							i.max_length === 1200 &&
							i.required === true,
					),
					"required paragraph input max 1200",
				),
				...need(
					select?.custom_id === "priority" &&
						select?.required === true &&
						select?.options?.length === 3,
					"required priority select with 3 options",
				),
				...need(
					select?.options?.every((o: Json) =>
						[o.label, o.value].every((v: unknown) => typeof v === "string" && v.length > 0),
					),
					"priority options with labels and values",
				),
				...need(
					["low", "normal", "high"].every((value) =>
						(select?.options ?? []).some((o: Json) => o.value === value),
					),
					"priority values low, normal, high",
				),
			];
		},
	},
	{
		id: "deploy-status-embed",
		file: "payload.json",
		brief:
			"A /deploys status post: one embed with title 'Deploy #482 failed', url https://example.com/deploys, color 0xED4245, an ANSI code block in the description containing the line 'Error: connection timed out after 30s', two inline fields 'Service' = 'ticket-bot' and 'Environment' = 'production', and a footer 'Deploy Bot'.",
		check: (p) => {
			const embed = p.embeds?.[0] ?? {};
			return [
				...need(p.embeds?.length === 1, "one embed"),
				...need(embed.title === "Deploy #482 failed", "title"),
				...need(embed.url === "https://example.com/deploys", "url"),
				...need(embed.color === 0xed4245, "color 0xED4245"),
				...need(
					/```ansi[\s\S]*Error: connection timed out after 30s[\s\S]*```/.test(
						embed.description ?? "",
					),
					"ANSI code block with timeout line",
				),
				...need(hasField(p, "Service", "ticket-bot", true), "inline Service field"),
				...need(hasField(p, "Environment", "production", true), "inline Environment field"),
				...need(embed.footer?.text === "Deploy Bot", "footer"),
			];
		},
	},
	{
		id: "game-night-poll",
		file: "payload.json",
		brief:
			"A native Discord poll message for Friday game night: content 'Vote now!', and a poll with question 'Which game should we play Friday?', four answers 'Valorant', 'Minecraft', 'Stardew Valley' and 'Rocket League' each with an emoji, running for 48 hours, and allowing multiple answers.",
		check: (p) => {
			const poll = p.poll ?? {};
			const answers = (poll.answers ?? []).map((a: Json) => a.poll_media ?? {});
			return [
				...need(p.content === "Vote now!", "content"),
				...need(poll.question?.text === "Which game should we play Friday?", "poll question"),
				...need(answers.length === 4, "4 answers"),
				...need(
					["Valorant", "Minecraft", "Stardew Valley", "Rocket League"].every((name) =>
						answers.some((m: Json) => m.text === name),
					),
					"all four game answers",
				),
				...need(
					answers.every((m: Json) => typeof (m.emoji?.name ?? m.emoji?.id) === "string"),
					"emoji on every answer",
				),
				...need(poll.duration === 48, "48 hour duration"),
				...need(poll.allow_multiselect === true, "multiselect allowed"),
			];
		},
	},
	{
		id: "faq-collapsible-v2",
		file: "payload.json",
		brief:
			"A Components V2 FAQ card: one container with accent color 0x57F287, a '## Frequently asked questions' heading, and a Collapsible with three items: 'How do I reset my password?' (description 'Account recovery steps', expanded, with a text display 'Use the password reset link on the login page.'), 'How do I invite friends?' (with a text display 'Open Server Settings, then Invites.'), and 'How do I contact staff?' (with a text display 'Open a ticket in #support.').",
		check: (p) => {
			const collapsible = ofType(p, 24)[0];
			const items: Json[] = collapsible?.items ?? [];
			const item = (label: string) => items.find((i) => i.label === label);
			const itemText = (label: string) =>
				all(item(label)?.components ?? [])
					.filter((c) => c.type === 10)
					.map((c) => c.content)
					.join("\n")
					.toLowerCase();
			return [
				...need(((p.flags ?? 0) & V2) !== 0, "IS_COMPONENTS_V2 flag"),
				...need(p.content === undefined && p.embeds === undefined, "no content/embeds"),
				...need(ofType(p, 17).length === 1, "one container"),
				...need(ofType(p, 17)[0]?.accent_color === 0x57f287, "container accent color"),
				...need(text(p).includes("frequently asked questions"), "heading"),
				...need(collapsible !== undefined, "Collapsible component"),
				...need(items.length === 3, "3 collapsible items"),
				...need(
					[
						"How do I reset my password?",
						"How do I invite friends?",
						"How do I contact staff?",
					].every((label) => item(label) !== undefined),
					"three item labels",
				),
				...need(
					item("How do I reset my password?")?.expanded === true &&
						item("How do I reset my password?")?.description === "Account recovery steps",
					"first item expanded with description",
				),
				...need(
					itemText("How do I reset my password?").includes("password reset link on the login page"),
					"password item text",
				),
				...need(
					itemText("How do I invite friends?").includes("server settings, then invites"),
					"invite item text",
				),
				...need(
					itemText("How do I contact staff?").includes("ticket in #support"),
					"staff item text",
				),
			];
		},
	},
	{
		id: "server-overview",
		file: "payload.json",
		brief:
			"Our /server-overview command reports message counts for 28 channels. Keep the title 'Server overview' on the first embed and list every channel #channel-1 through #channel-28 as its own inline field, with the value '<count> messages' (channel-1 has 10 messages, channel-2 has 20, and so on), and do not lose any channel.",
		check: (p) => {
			const fields = (p.embeds ?? []).flatMap((e: Json) => e.fields ?? []);
			const problems: string[] = [];
			if (p.embeds?.[0]?.title !== "Server overview") problems.push("first embed title");
			for (let n = 1; n <= 28; n++) {
				const field = fields.find((f: Json) => f.name === `#channel-${n}`);
				if (!field) problems.push(`missing #channel-${n}`);
				else if (field.value !== `${n * 10} messages`) problems.push(`#channel-${n} count`);
				else if (!field.inline) problems.push(`#channel-${n} inline`);
			}
			return problems;
		},
	},
	{
		id: "giveaway-panel",
		file: "payload.json",
		brief:
			"A giveaway announcement: an embed with title 'Giveaway: Mechanical Keyboard', description 'Press Enter to join. The winner is drawn Friday at 18:00 UTC.', color 0xFEE75C, and a field 'Ends' with value 'Friday, 18:00 UTC'. Below it, two action rows: the first has a green 'Enter giveaway' button (custom_id 'giveaway:enter') and a grey 'Notify me' button (custom_id 'giveaway:notify'); the second has a link button 'Giveaway rules' to https://example.com/giveaway-rules.",
		check: (p) => {
			const embed = p.embeds?.[0] ?? {};
			const rows = ofType(p, 1);
			const firstRow = rows[0]?.components ?? [];
			const secondRow = rows[1]?.components ?? [];
			return [
				...need(embed.title === "Giveaway: Mechanical Keyboard", "embed title"),
				...need(
					embed.description === "Press Enter to join. The winner is drawn Friday at 18:00 UTC.",
					"embed description",
				),
				...need(embed.color === 0xfee75c, "gold color 0xFEE75C"),
				...need(hasField(p, "Ends", "Friday, 18:00 UTC"), "Ends field"),
				...need(rows.length === 2, "two action rows"),
				...need(
					firstRow.some(
						(b: Json) =>
							b.style === 3 && b.label === "Enter giveaway" && b.custom_id === "giveaway:enter",
					),
					"green Enter giveaway button",
				),
				...need(
					firstRow.some(
						(b: Json) =>
							b.style === 2 && b.label === "Notify me" && b.custom_id === "giveaway:notify",
					),
					"grey Notify me button in the first row",
				),
				...need(
					secondRow.some(
						(b: Json) =>
							b.style === 5 &&
							b.label === "Giveaway rules" &&
							b.url === "https://example.com/giveaway-rules",
					),
					"link button in the second row",
				),
			];
		},
	},
	{
		id: "moderation-actions",
		file: "payload.json",
		brief:
			"The mod-log panel our bot posts: an embed titled 'Moderation actions' with description 'Choose an action for the reported message.' and three inline fields: 'Warn' = 'Send the member a warning.', 'Timeout' = 'Mute the member for 1 hour.', and 'Ban' = 'Remove the member from the server.' Under the embed, a single-choice string select with custom_id 'mod:action', placeholder 'Pick an action', and three options: Warn with 🔨, Timeout with ⏳, and Ban with 🚫 (values warn, timeout, ban).",
		check: (p) => {
			const embed = p.embeds?.[0] ?? {};
			const select = ofType(p, 3)[0];
			const option = (value: string) =>
				(select?.options ?? []).find((o: Json) => o.value === value);
			const emojiOk = (value: string, emoji: string) => {
				const o = option(value);
				return (
					o !== undefined &&
					(Boolean(o.label?.toLowerCase().includes(emoji)) || o.emoji?.name === emoji)
				);
			};
			return [
				...need(embed.title === "Moderation actions", "embed title"),
				...need(
					embed.description === "Choose an action for the reported message.",
					"embed description",
				),
				...need(hasField(p, "Warn", "Send the member a warning.", true), "Warn field"),
				...need(hasField(p, "Timeout", "Mute the member for 1 hour.", true), "Timeout field"),
				...need(hasField(p, "Ban", "Remove the member from the server.", true), "Ban field"),
				...need(
					select?.custom_id === "mod:action" && select?.placeholder === "Pick an action",
					"select custom_id and placeholder",
				),
				...need(select?.options?.length === 3, "3 select options"),
				...need(
					["warn", "timeout", "ban"].every((v) => option(v) !== undefined),
					"option values warn, timeout, ban",
				),
				...need(
					option("warn")?.label?.toLowerCase().includes("warn") &&
						option("timeout")?.label?.toLowerCase().includes("timeout") &&
						option("ban")?.label?.toLowerCase().includes("ban"),
					"option labels",
				),
				...need(
					emojiOk("warn", "🔨") && emojiOk("timeout", "⏳") && emojiOk("ban", "🚫"),
					"emoji on every option",
				),
				...need((select?.max_values ?? 1) === 1, "single choice"),
			];
		},
	},
];
