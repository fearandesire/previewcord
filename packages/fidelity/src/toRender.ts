import { readFile, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { type ModalProps, type RenderMessage, renderableNodes } from "@previewcord/core";
import {
	ComponentType,
	PollLayoutType,
	type APIAttachment,
	type APIPoll,
	type APIReaction,
	type RESTAPIPoll,
} from "discord-api-types/v10";
import { ASSET_DIR, type Fixture, type TemplateVar } from "./fixture.js";

/** Stand-in IDs used when rendering; captures fill the same placeholders from the test guild. */
export const RENDER_VARS: Record<TemplateVar, string> = {
	USER_ID: "100000000000000001",
	ROLE_ID: "100000000000000002",
	CHANNEL_ID: "100000000000000003",
	EMOJI_ID: "100000000000000004",
	ANIMATED_EMOJI_ID: "100000000000000005",
	COMMAND_ID: "100000000000000006",
	SKU_ID: "100000000000000007",
};

/** How the test bot appears in captures; the renderer draws the same author. */
export const FIDELITY_AUTHOR = { name: "Fidelity", avatarAsset: "avatar.png" } as const;

const MIME: Record<string, string> = {
	".png": "image/png",
	".mp4": "video/mp4",
	".txt": "text/plain",
};

export function fillTemplate<T>(value: T, vars: Record<string, string>): T {
	return JSON.parse(
		JSON.stringify(value).replace(
			/\{\{(\w+)\}\}/g,
			(_, name: string) => vars[name] ?? `{{${name}}}`,
		),
	) as T;
}

async function dataUrl(asset: string): Promise<string> {
	const bytes = await readFile(join(ASSET_DIR, asset));
	return `data:${MIME[extname(asset)] ?? "application/octet-stream"};base64,${bytes.toString("base64")}`;
}

export type RenderInput =
	| { kind: "message"; message: RenderMessage }
	| { kind: "modal"; modal: ModalProps["modal"]; theme: "dark" | "light" };

const SENT_AT = "2026-01-15T18:30:00.000Z";
const MEMBER = { name: "nova" };
const VIDEO_SIZE = { width: 320, height: 180 };

/** Pixel size from a PNG header, or the known size of the one video asset. */
async function mediaSize(asset: string): Promise<{ width: number; height: number } | undefined> {
	if (extname(asset) === ".mp4") return VIDEO_SIZE;
	if (extname(asset) !== ".png") return undefined;
	const bytes = await readFile(join(ASSET_DIR, asset));
	return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Uploads that no embed or component references show as message attachments. */
async function toAttachment(asset: string, id: number): Promise<APIAttachment> {
	const url = await dataUrl(asset);
	return {
		id: String(id),
		filename: asset,
		size: (await stat(join(ASSET_DIR, asset))).size,
		url,
		proxy_url: url,
		content_type: MIME[extname(asset)] ?? "application/octet-stream",
		...(await mediaSize(asset)),
	};
}

function toReaction(emoji: string): APIReaction {
	const [name = "", id] = emoji.split(":");
	return {
		count: 1,
		count_details: { burst: 0, normal: 1 },
		me: false,
		me_burst: false,
		emoji: { name, id: id ?? null },
		burst_colors: [],
	};
}

/** The poll a create request (`duration` in hours) becomes once Discord has posted it. */
function toPoll(poll: RESTAPIPoll, expired: boolean): APIPoll {
	const hours = expired ? 0 : (poll.duration ?? 24);
	return {
		question: poll.question,
		answers: poll.answers.map((answer, i) => ({ answer_id: i + 1, ...answer })),
		expiry: new Date(Date.parse(SENT_AT) + hours * 3_600_000).toISOString(),
		allow_multiselect: poll.allow_multiselect ?? false,
		layout_type: poll.layout_type ?? PollLayoutType.Default,
		results: { is_finalized: expired, answer_counts: [] },
	};
}

function firstSelectId(components: RenderMessage["components"]): string | undefined {
	for (const row of components ?? []) {
		if (row.type !== ComponentType.ActionRow) continue;
		for (const child of row.components) if ("custom_id" in child) return child.custom_id;
	}
	return undefined;
}

/**
 * Maps a fixture to what the renderer takes, including the state that `setup` and `client` create in
 * Discord. Discord's separate "poll ended" message (`capture.target`) is not modelled: the row draws
 * the ended poll itself, which shows up as fidelity mismatch.
 */
export async function fixtureToRenderInput(
	fixture: Pick<Fixture, "payload" | "delivery" | "files" | "setup" | "client">,
	opts: { theme: "dark" | "light"; width?: number },
): Promise<RenderInput> {
	const payload = fillTemplate(fixture.payload, RENDER_VARS);
	if (fixture.delivery === "modal")
		return {
			kind: "modal",
			modal: payload as unknown as ModalProps["modal"],
			theme: opts.theme,
		};
	const p = payload as Pick<RenderMessage, "content" | "embeds" | "components" | "flags"> & {
		poll?: RESTAPIPoll;
	};
	const setup = fillTemplate(fixture.setup ?? {}, RENDER_VARS);
	const payloadJson = JSON.stringify(payload);
	const attachments = await Promise.all(
		(fixture.files ?? [])
			.filter((name) => !payloadJson.includes(`attachment://${name}`))
			.map(toAttachment),
	);
	const openSelect =
		fixture.client?.action === "open-select" ? firstSelectId(p.components) : undefined;
	const files = await Promise.all(
		(fixture.files ?? []).map(async (name) => ({ name, url: await dataUrl(name) })),
	);
	const openOverflow =
		fixture.client?.action === "open-overflow"
			? renderableNodes(payload).find((n) => n.kind === `component.${ComponentType.OverflowMenu}`)
					?.path
			: undefined;
	const message: RenderMessage = {
		author: {
			name: FIDELITY_AUTHOR.name,
			avatar: await dataUrl(FIDELITY_AUTHOR.avatarAsset),
			bot: true,
			verified: true,
		},
		theme: opts.theme,
		...(opts.width === undefined ? {} : { width: opts.width }),
		timestamp: SENT_AT,
		now: SENT_AT,
		timeZone: "UTC",
		mentions: {
			users: { [RENDER_VARS.USER_ID]: MEMBER.name },
			roles: { [RENDER_VARS.ROLE_ID]: { name: "Moderators" } },
			channels: { [RENDER_VARS.CHANNEL_ID]: "general" },
		},
		preview: {
			skus: { [RENDER_VARS.SKU_ID]: { name: "Fidelity Plus", price: "$4.99" } },
			...(openSelect === undefined ? {} : { openSelect }),
			...(openOverflow === undefined ? {} : { openOverflow }),
		},
		...(p.content === undefined ? {} : { content: p.content }),
		...(p.embeds === undefined ? {} : { embeds: p.embeds }),
		...(p.components === undefined ? {} : { components: p.components }),
		...(p.flags === undefined ? {} : { flags: p.flags }),
		...(files.length ? { files } : {}),
		...(attachments.length ? { attachments } : {}),
		...(p.poll ? { poll: toPoll(p.poll, setup.expirePoll ?? false) } : {}),
		...(setup.edit ? { ...setup.edit, edited_timestamp: SENT_AT } : {}),
		...(setup.reactions ? { reactions: setup.reactions.map(toReaction) } : {}),
		...(setup.replyTo
			? { referenced_message: { ...setup.replyTo, author: MEMBER, timestamp: SENT_AT } }
			: {}),
		...(fixture.delivery === "interaction"
			? { interaction: { name: "fixture", user: MEMBER } }
			: {}),
	};
	return { kind: "message", message };
}
