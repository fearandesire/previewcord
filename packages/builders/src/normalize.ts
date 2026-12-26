import type { APIModalInteractionResponseCallbackData } from "discord-api-types/v10";
import type { DiscordTheme, RenderMessage } from "@previewcord/core";

/** Message flags the renderer and validator understand, by discord.js `MessageFlags` name. */
const FLAG_BITS: Record<string, number> = {
	SuppressEmbeds: 1 << 2,
	Ephemeral: 1 << 6,
	SuppressNotifications: 1 << 12,
	IsVoiceMessage: 1 << 13,
	IsComponentsV2: 1 << 15,
};

/** Component types that only exist in Components V2 messages. */
const V2_TYPES = new Set([9, 10, 11, 12, 13, 14, 17, 24, 25]);
const INTERACTION_MESSAGE_TYPES = new Set([4, 7]);
const INTERACTION_MODAL_TYPE = 9;
const DISPLAY_KEYS = [
	"author",
	"theme",
	"appearance",
	"width",
	"compact",
	"cdnBase",
	"files",
	"state",
	"application",
	"mentions",
	"mentioned",
	"timestamp",
	"now",
	"timeZone",
	"locale",
	"preview",
] as const;
/** Display keys that are also embed fields, so a bare embed keeps them. */
const EMBED_KEYS: readonly string[] = ["author", "timestamp"];
/** What the display `author` (the sender shown above a message) can set. */
const SENDER_KEYS: readonly string[] = ["name", "id", "avatar", "bot", "verified", "color"];

/** Interaction state to draw, keyed by component custom_id (renderer support varies by component). */
export interface PreviewState {
	/** Draw this input focused. */
	focused?: string;
	/** Draw this select menu with its option list open. */
	open?: string;
	/** Validation messages to show under inputs, keyed by custom_id. */
	errors?: Record<string, string>;
}

/** The app shown in a modal's header. */
export interface PreviewApplication {
	name: string;
	icon?: string;
}

export interface ModalDisplay {
	theme?: DiscordTheme;
	appearance?: "legacy" | "refresh";
	state?: PreviewState;
	application?: PreviewApplication;
	mentions?: RenderMessage["mentions"];
}

type Json = Record<string, unknown>;

export type Normalized =
	| {
			kind: "message";
			/** The Discord API body (what the bot sends), with display-only keys removed. */
			payload: Json;
			/** What the renderer draws: the payload plus display keys. */
			message: RenderMessage;
			/** Interpretations applied to the input, for the caller to show. */
			notes: string[];
	  }
	| {
			kind: "modal";
			payload: Json;
			modal: APIModalInteractionResponseCallbackData;
			display: ModalDisplay;
			notes: string[];
	  };

export class PayloadShapeError extends Error {
	readonly code = "UNRECOGNIZED_PAYLOAD";
	constructor(message: string) {
		super(message);
		this.name = "PayloadShapeError";
	}
}

function isObject(value: unknown): value is Json {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Serialize discord.js builders (and anything else with toJSON) into plain API JSON. */
export function toPlainJson(input: unknown): unknown {
	return input === undefined ? undefined : JSON.parse(JSON.stringify(input));
}

function looksLikeModal(value: Json): boolean {
	return (
		typeof value.title === "string" &&
		typeof value.custom_id === "string" &&
		Array.isArray(value.components) &&
		value.content === undefined &&
		value.embeds === undefined
	);
}

function looksLikeEmbed(value: Json): boolean {
	return (
		value.type === undefined &&
		value.content === undefined &&
		value.embeds === undefined &&
		value.components === undefined &&
		["title", "description", "fields", "footer", "image", "thumbnail"].some(
			(key) => value[key] !== undefined,
		)
	);
}

function flagsFrom(value: unknown, notes: string[]): number | undefined {
	if (typeof value === "number") return value;
	if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
	if (Array.isArray(value)) {
		let bits = 0;
		for (const flag of value) {
			if (typeof flag === "number") bits |= flag;
			else if (typeof flag === "string" && FLAG_BITS[flag] !== undefined) bits |= FLAG_BITS[flag];
			else notes.push(`Ignored unknown flag ${JSON.stringify(flag)}.`);
		}
		return bits;
	}
	return undefined;
}

/** Looks inside action rows too, where an overflow menu is the only Components V2 type. */
function hasV2Component(components: unknown): boolean {
	return (
		Array.isArray(components) &&
		components.some(
			(component) =>
				isObject(component) &&
				(V2_TYPES.has(component.type as number) || hasV2Component(component.components)),
		)
	);
}

/**
 * Accept anything a bot author is likely to have and return what Discord would receive plus
 * what the renderer draws. Inputs: a message body (create message, webhook execute, interaction
 * reply, discord.js reply options), an interaction response `{ type, data }`, a modal, a bare
 * embed, an array of embeds or top-level components, or any of these as discord.js builders.
 * previewcord display keys (DISPLAY_KEYS) pass through to the renderer and never reach `payload`.
 */
export function normalize(input: unknown): Normalized {
	const notes: string[] = [];
	let value = toPlainJson(input);

	if (Array.isArray(value)) {
		if (value.length > 0 && value.every((item) => isObject(item) && item.type === undefined)) {
			notes.push("Read a top-level array as embeds.");
			value = { embeds: value };
		} else {
			notes.push("Read a top-level array as message components.");
			value = { components: value };
		}
	}
	if (!isObject(value)) {
		throw new PayloadShapeError(
			"Expected a JSON object: a message body, a modal, an interaction response, or an embed.",
		);
	}

	let body: Json = value;

	if (typeof body.type === "number" && isObject(body.data) && body.components === undefined) {
		const wrapper = body;
		if (wrapper.type === INTERACTION_MODAL_TYPE) {
			notes.push("Unwrapped an interaction response of type 9 (MODAL).");
		} else if (INTERACTION_MESSAGE_TYPES.has(wrapper.type as number)) {
			notes.push(`Unwrapped an interaction response of type ${String(wrapper.type)}.`);
		} else {
			throw new PayloadShapeError(
				`Interaction response type ${String(wrapper.type)} has nothing to preview; use 4, 7 or 9.`,
			);
		}
		body = { ...(wrapper.data as Json) };
		for (const key of DISPLAY_KEYS) if (wrapper[key] !== undefined) body[key] = wrapper[key];
	}

	if (isObject(body.modal) && body.components === undefined && body.title === undefined) {
		notes.push("Read { modal, ...display } as a modal preview.");
		const { modal, ...rest } = body;
		body = { ...(modal as Json), ...rest };
	}

	if (looksLikeEmbed(body)) {
		notes.push("Read a bare embed object as { embeds: [embed] }.");
		const embed = { ...body };
		body = { embeds: [embed] };
		for (const key of DISPLAY_KEYS) {
			if (EMBED_KEYS.includes(key) || embed[key] === undefined) continue;
			body[key] = embed[key];
			delete embed[key];
		}
	}

	const display: Json = {};
	const payload: Json = {};
	for (const [key, entry] of Object.entries(body)) {
		if (entry === undefined) continue;
		if ((DISPLAY_KEYS as readonly string[]).includes(key)) display[key] = entry;
		else payload[key] = entry;
	}

	if (looksLikeModal(payload)) {
		return {
			kind: "modal",
			payload,
			modal: payload as unknown as APIModalInteractionResponseCallbackData,
			display: display as ModalDisplay,
			notes,
		};
	}

	if (payload.flags !== undefined) {
		const flags = flagsFrom(payload.flags, notes);
		if (flags === undefined) notes.push("Ignored flags that are not a number or list of names.");
		else payload.flags = flags;
	}

	if (isObject(display.author)) {
		const ignored = Object.keys(display.author).filter((key) => !SENDER_KEYS.includes(key));
		if (ignored.length > 0) {
			notes.push(
				`The top-level author only names the sender in the preview and is not sent to Discord; ignored ${ignored.join(", ")}. An embed's author goes in embeds[n].author.`,
			);
		}
	}

	const message: RenderMessage = { ...(payload as RenderMessage), ...(display as RenderMessage) };
	if (payload.username !== undefined || payload.avatar_url !== undefined) {
		message.author ??= {
			name: typeof payload.username === "string" ? payload.username : "Webhook",
			...(typeof payload.avatar_url === "string" && { avatar: payload.avatar_url }),
			bot: true,
		};
	}
	if (
		hasV2Component(payload.components) &&
		((typeof payload.flags === "number" ? payload.flags : 0) & FLAG_BITS.IsComponentsV2!) === 0
	) {
		notes.push(
			"Components V2 types are present but flags lacks IS_COMPONENTS_V2 (32768); Discord rejects this. Rendered as V2 anyway.",
		);
		message.flags = (message.flags ?? 0) | FLAG_BITS.IsComponentsV2!;
	}
	return { kind: "message", payload, message, notes };
}
