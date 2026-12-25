import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Fresh-agent eval: realistic bot UIs an agent builds with only skills/previewcord/SKILL.md
 * and the CLI. `check` receives the normalized Discord API payload the agent produced and
 * returns what the brief asked for but the payload lacks (empty = met).
 */
// oxlint-disable-next-line typescript/no-explicit-any -- checks probe arbitrary agent JSON
type Json = Record<string, any>;
type Check = (payload: Json, kind: "message" | "modal") => string[];

export interface EvalTask {
	id: string;
	/** What the agent must deliver; `payload.json` unless `file` says otherwise. */
	file: string;
	brief: string;
	check: Check;
	/** Files placed in the work directory before the agent starts. */
	seed?: Record<string, string>;
	/** Repository files copied into the work directory: destination name to path from the root. */
	copy?: Record<string, string>;
	/** Checks on other files the agent had to produce, given its work directory. */
	checkDir?: (directory: string) => string[];
}

const readJson = (path: string): Json | undefined => {
	try {
		return JSON.parse(readFileSync(path, "utf8")) as Json;
	} catch {
		return undefined;
	}
};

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

export const TASKS: EvalTask[] = [
	{
		id: "ticket-panel",
		file: "payload.json",
		brief:
			"Build the support ticket panel our bot posts in #support: an embed titled 'Need help?' with a short description and the brand color 0x5865F2, a blurple 'Open ticket' button (custom_id 'ticket:open') and a link button 'Read the FAQ' to https://example.com/faq.",
		check: (p) => [
			...need(p.embeds?.[0]?.title === "Need help?", "embed title"),
			...need(p.embeds?.[0]?.color === 0x5865f2, "embed color"),
			...need(
				ofType(p, 2).some((b) => b.custom_id === "ticket:open" && b.style === 1),
				"primary open button",
			),
			...need(
				ofType(p, 2).some((b) => b.style === 5 && b.url === "https://example.com/faq"),
				"FAQ link button",
			),
		],
	},
	{
		id: "paginated-embed",
		file: "payload.json",
		brief:
			"Page 2 of 5 of a /inventory command: an embed listing three items as inline fields (name and quantity), footer text 'Page 2/5', and a row with '◀ Prev' and 'Next ▶' buttons (custom_ids 'inv:page:1' and 'inv:page:3') plus a disabled grey button showing '2/5' between them.",
		check: (p) => {
			const buttons = ofType(p, 2);
			return [
				...need(
					(p.embeds?.[0]?.fields ?? []).filter((f: Json) => f.inline).length >= 3,
					"3 inline fields",
				),
				...need(p.embeds?.[0]?.footer?.text === "Page 2/5", "footer Page 2/5"),
				...need(
					buttons.some((b) => b.custom_id === "inv:page:1"),
					"prev button",
				),
				...need(
					buttons.some((b) => b.custom_id === "inv:page:3"),
					"next button",
				),
				...need(
					buttons.some((b) => b.disabled && b.style === 2 && b.label === "2/5"),
					"disabled 2/5 indicator",
				),
				...need(buttons[1]?.label === "2/5", "indicator between prev and next"),
			];
		},
	},
	{
		id: "cv2-settings-card",
		file: "payload.json",
		brief:
			"A Components V2 server settings card: one container with accent color 0x57F287, a '## Server settings' heading, two sections ('Welcome messages' and 'Auto-moderation') each with a short description and a toggle button accessory, a divider separator, and a string select at the bottom to choose the bot language (English, Español, Deutsch).",
		check: (p) => [
			...need(((p.flags ?? 0) & V2) !== 0, "IS_COMPONENTS_V2 flag"),
			...need(ofType(p, 17)[0]?.accent_color === 0x57f287, "container accent color"),
			...need(
				ofType(p, 9).length >= 2 && ofType(p, 9).every((s) => s.accessory?.type === 2),
				"2 sections with button accessories",
			),
			...need(ofType(p, 14).length >= 1, "separator"),
			...need((ofType(p, 3)[0]?.options ?? []).length === 3, "language select with 3 options"),
			...need(text(p).includes("server settings"), "heading"),
		],
	},
	{
		id: "modal-bug-report",
		file: "payload.json",
		brief:
			"The modal our /bug command opens: title 'Report a bug', custom_id 'bug:submit', a required short text input for a one-line summary (max 100 characters), a required paragraph input for steps to reproduce, and a dropdown to pick severity (Low, Medium, High). Use the current Label-based modal layout.",
		check: (p, kind) => {
			const inputs = all(p.components).filter((c) => c.type === 4);
			return [
				...need(kind === "modal", "is a modal"),
				...need(p.title === "Report a bug" && p.custom_id === "bug:submit", "title and custom_id"),
				...need(ofType(p, 18).length >= 3, "three Label components"),
				...need(
					inputs.some((i) => i.style === 1 && i.max_length === 100),
					"short summary max 100",
				),
				...need(
					inputs.some((i) => i.style === 2),
					"paragraph input",
				),
				...need(
					(all(p.components).find((c) => c.type === 3)?.options ?? []).length === 3,
					"severity select",
				),
			];
		},
	},
	{
		id: "poll-select",
		file: "payload.json",
		brief:
			"A quick poll message: content 'What should we play on Friday?' and a single-choice string select (custom_id 'poll:friday', placeholder 'Cast your vote') with four games, each with an emoji and a one-line description.",
		check: (p) => {
			const select = ofType(p, 3)[0];
			return [
				...need(p.content?.includes("Friday"), "question content"),
				...need(select?.custom_id === "poll:friday", "select custom_id"),
				...need(select?.options?.length === 4, "4 options"),
				...need(
					select?.options?.every((o: Json) => o.emoji && o.description),
					"emoji and description on every option",
				),
				...need((select?.max_values ?? 1) === 1, "single choice"),
			];
		},
	},
	{
		id: "role-picker",
		file: "payload.json",
		brief:
			"A self-assign roles message: an embed explaining the roles, then a role select menu (the auto-populated kind, not a string select) letting members pick between 1 and 3 roles, custom_id 'roles:pick'.",
		check: (p) => {
			const select = ofType(p, 6)[0];
			return [
				...need(p.embeds?.length >= 1, "explaining embed"),
				...need(select?.custom_id === "roles:pick", "role select (type 6)"),
				...need(select?.min_values === 1 && select?.max_values === 3, "1-3 roles"),
			];
		},
	},
	{
		id: "leaderboard",
		file: "payload.json",
		brief:
			"A weekly XP leaderboard embed: gold color, author 'Season 3 Leaderboard' with an icon, a thumbnail, the top 10 members as a numbered list in the description with bold names, and a timestamp. Use https://cdn.discordapp.com/embed/avatars/0.png for any image.",
		check: (p) => {
			const e = p.embeds?.[0] ?? {};
			return [
				...need(
					e.author?.name === "Season 3 Leaderboard" && e.author?.icon_url,
					"author with icon",
				),
				...need(e.thumbnail?.url, "thumbnail"),
				...need(e.timestamp, "timestamp"),
				...need(
					(e.description ?? "")
						.split("\n")
						.filter((l: string) => /^\s*\d+[.)]/.test(l) || /\*\*/.test(l)).length >= 10,
					"10 ranked lines",
				),
				...need(typeof e.color === "number", "color"),
			];
		},
	},
	{
		id: "cv2-announcement-gallery",
		file: "payload.json",
		brief:
			"A Components V2 patch-notes announcement: a container with a '# Patch 1.4' heading, two short paragraphs, a media gallery of three screenshots (use https://cdn.discordapp.com/embed/avatars/1.png, 2.png and 3.png), and a row with a link button 'Full notes' to https://example.com/patch-1-4.",
		check: (p) => [
			...need(((p.flags ?? 0) & V2) !== 0, "IS_COMPONENTS_V2 flag"),
			...need(p.content === undefined && p.embeds === undefined, "no content/embeds"),
			...need(ofType(p, 12)[0]?.items?.length === 3, "gallery with 3 items"),
			...need(
				ofType(p, 2).some((b) => b.style === 5 && b.url === "https://example.com/patch-1-4"),
				"link button",
			),
			...need(text(p).includes("patch 1.4"), "heading"),
		],
	},
	{
		id: "confirm-delete",
		file: "payload.json",
		brief:
			"An ephemeral confirmation reply for /purge: content asking 'Delete the last 50 messages?', a red 'Delete' button (custom_id 'purge:confirm') and a grey 'Cancel' button (custom_id 'purge:cancel'). Only the invoking user should see it.",
		check: (p) => [
			...need(((p.flags ?? 0) & 64) !== 0, "ephemeral flag"),
			...need(
				ofType(p, 2).some((b) => b.style === 4 && b.custom_id === "purge:confirm"),
				"danger delete",
			),
			...need(
				ofType(p, 2).some((b) => b.style === 2 && b.custom_id === "purge:cancel"),
				"secondary cancel",
			),
		],
	},
	{
		id: "webhook-welcome",
		file: "payload.json",
		brief:
			"A webhook body (execute webhook) that posts as 'Welcome Bot' with avatar https://cdn.discordapp.com/embed/avatars/4.png and an embed welcoming a new member, with a large image (https://cdn.discordapp.com/embed/avatars/5.png) and a footer.",
		check: (p) => [
			...need(p.username === "Welcome Bot", "webhook username"),
			...need(
				p.avatar_url === "https://cdn.discordapp.com/embed/avatars/4.png",
				"webhook avatar_url",
			),
			...need(p.embeds?.[0]?.image?.url, "embed image"),
			...need(p.embeds?.[0]?.footer?.text, "footer"),
		],
	},
	{
		id: "builders-ticket-panel",
		file: "panel.mjs",
		brief:
			"Write panel.mjs, a module whose default export is the ticket panel message built with discord.js builders (discord.js is installed in this directory): EmbedBuilder titled 'Need help?' with color 0x5865F2, and an ActionRowBuilder with a primary ButtonBuilder 'Open ticket' (custom_id 'ticket:open'). Preview it from the module directly.",
		check: (p) => [
			...need(p.embeds?.[0]?.title === "Need help?", "embed title"),
			...need(
				ofType(p, 2).some((b) => b.custom_id === "ticket:open" && b.style === 1),
				"primary button",
			),
		],
	},
	{
		id: "shop-item-card",
		file: "payload.json",
		brief:
			"A Components V2 shop listing: a container with a section showing the item name in bold, its price '💎 450' and a one-line description, with the item image as the section's thumbnail accessory (https://cdn.discordapp.com/embed/avatars/2.png), then a row with a green 'Buy' button (custom_id 'shop:buy:sword') and a grey 'Wishlist' button (custom_id 'shop:wish:sword').",
		check: (p) => [
			...need(((p.flags ?? 0) & V2) !== 0, "IS_COMPONENTS_V2 flag"),
			...need(
				ofType(p, 9).some((s) => s.accessory?.type === 11),
				"section with thumbnail accessory",
			),
			...need(
				ofType(p, 2).some((b) => b.style === 3 && b.custom_id === "shop:buy:sword"),
				"green buy",
			),
			...need(
				ofType(p, 2).some((b) => b.style === 2 && b.custom_id === "shop:wish:sword"),
				"grey wishlist",
			),
			...need(text(p).includes("450"), "price"),
		],
	},
	{
		id: "fix-rejected-payload",
		file: "payload.json",
		brief:
			"payload.json in this directory is the bot's /stats reply, and Discord rejects it with a 400. Fix it in place so Discord accepts it, keeping every piece of information and every button (you may restructure, shorten wording and split across embeds or rows).",
		seed: {
			"payload.json": JSON.stringify(
				{
					content: "Server stats",
					embeds: [
						{
							title:
								"Weekly stats for the Example Gaming Community server, including all channels and voice activity across the week",
							description: "Activity summary. ".repeat(40),
							fields: Array.from({ length: 27 }, (_, i) => ({
								name: `Channel ${i + 1}`,
								value: `${(i + 1) * 13} messages`,
								inline: true,
							})),
						},
					],
					components: [
						{
							type: 1,
							components: [
								{ type: 2, style: 1, label: "Refresh", custom_id: "stats:refresh" },
								{ type: 2, style: 2, label: "Export", custom_id: "stats:export" },
								{ type: 2, style: 2, label: "Daily", custom_id: "stats:range" },
								{ type: 2, style: 2, label: "Weekly", custom_id: "stats:range" },
								{ type: 2, style: 2, label: "Monthly", custom_id: "stats:monthly" },
								{
									type: 2,
									style: 5,
									label: "Dashboard",
									url: "https://example.com/dash",
									custom_id: "stats:dash",
								},
							],
						},
					],
				},
				null,
				2,
			),
		},
		check: (p) => {
			const fields = (p.embeds ?? []).flatMap((e: Json) => e.fields ?? []);
			const labels = ofType(p, 2).map((b) => b.label);
			return [
				...need(fields.length >= 27 || text(p).includes("channel 27"), "all 27 channel stats kept"),
				...need(
					["Refresh", "Export", "Daily", "Weekly", "Monthly", "Dashboard"].every((l) =>
						labels.includes(l),
					),
					"all 6 buttons kept",
				),
			];
		},
	},
	{
		id: "modal-isolated-export",
		file: "payload.json",
		brief:
			"Our designer wants the /feedback modal as separate images for a design review. Write the modal (title 'Send feedback', custom_id 'feedback', a Label-wrapped string select custom_id 'topic' with options Bug, Idea and Praise, and a Label-wrapped paragraph text input custom_id 'details'), then export it in the isolated layout into a folder named parts/ with the topic dropdown shown open, so there is one image of the modal and one of the open dropdown.",
		check: (p, kind) => [
			...need(kind === "modal" && p.title === "Send feedback", "modal titled Send feedback"),
			...need(
				all(p.components).some(
					(c) => c.type === 3 && c.custom_id === "topic" && c.options?.length === 3,
				),
				"topic select with 3 options",
			),
		],
		checkDir: (directory) => {
			const manifest = readJson(join(directory, "parts", "manifest.json"));
			const parts: Json[] = manifest?.parts ?? [];
			return [
				...need(manifest, "parts/manifest.json"),
				...need(
					parts.some((part) => part.path === "$"),
					"modal part",
				),
				...need(
					parts.some((part) => part.label === "open select"),
					"open dropdown part",
				),
			];
		},
	},
	{
		id: "cv2-uploaded-images",
		file: "payload.json",
		brief:
			"A Components V2 item card that uses images our bot uploads with the message; the files are in assets/ (banner.png, icon.png). One container: a section with the text '**Crystal Sword**' and icon.png as its thumbnail, a media gallery showing banner.png, and a row with a green '💎 Buy' button (custom_id 'shop:buy') and a grey '⭐ Wishlist' button (custom_id 'shop:wish'), with the emoji set as the buttons' emoji. The preview must show the real images.",
		copy: {
			"assets/banner.png": "fixtures/attachments/banner.png",
			"assets/icon.png": "fixtures/attachments/icon.png",
		},
		check: (p) => [
			...need(((p.flags ?? 0) & V2) !== 0, "IS_COMPONENTS_V2 flag"),
			...need(
				ofType(p, 9).some((s) => s.accessory?.media?.url === "attachment://icon.png"),
				"thumbnail from attachment://icon.png",
			),
			...need(
				ofType(p, 12)[0]?.items?.[0]?.media?.url === "attachment://banner.png",
				"gallery from attachment://banner.png",
			),
			...need(ofType(p, 2).filter((b) => b.emoji?.name).length === 2, "emoji on both buttons"),
			...need(
				ofType(p, 2).some((b) => b.custom_id === "shop:buy" && b.style === 3),
				"green buy",
			),
		],
	},
	{
		id: "compare-panel-change",
		file: "payload.json",
		brief:
			"before.json is the ticket panel our bot posts today. Write the new version to payload.json: add a second line to the embed description saying replies take about 5 minutes, turn the 'Open ticket' button green, remove the 'FAQ' button, and change nothing else. Then show the reviewer what changed: one side-by-side image change.png with the heading 'Ticket panel' and the sides named 'Current' and 'Proposed', and a folder change-parts/ with a before/after image per part.",
		seed: {
			"before.json": JSON.stringify(
				{
					content: "Support is open.",
					embeds: [
						{
							title: "Need help?",
							description: "Open a ticket and staff will reply here.",
							color: 5793266,
						},
					],
					components: [
						{
							type: 1,
							components: [
								{ type: 2, style: 1, label: "Open ticket", custom_id: "ticket:open" },
								{ type: 2, style: 5, label: "FAQ", url: "https://example.com/faq" },
							],
						},
					],
				},
				null,
				2,
			),
		},
		check: (p) => {
			const buttons = ofType(p, 2);
			return [
				...need(p.content === "Support is open.", "content unchanged"),
				...need(
					/^Open a ticket and staff will reply here\.\n.*5 min/s.test(
						p.embeds?.[0]?.description ?? "",
					),
					"second description line",
				),
				...need(
					buttons.length === 1 &&
						buttons[0]?.style === 3 &&
						buttons[0]?.custom_id === "ticket:open",
					"one green Open ticket button",
				),
			];
		},
		checkDir: (directory) => {
			const parts: Json[] = readJson(join(directory, "change-parts", "manifest.json"))?.parts ?? [];
			const status = (path: string) => parts.find((part) => part.path === path)?.status;
			return [
				...need(existsSync(join(directory, "change.png")), "change.png"),
				...need(status("$.content") === "unchanged", "content part unchanged"),
				...need(status("$.embeds[0]") === "changed", "embed part changed"),
				...need(status("$.components[0]") === "changed", "button row part changed"),
			];
		},
	},
];
