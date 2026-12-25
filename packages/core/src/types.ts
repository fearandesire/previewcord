import type {
	APIEmbed,
	APIActionRowComponent,
	APIAttachment,
	APIComponentInMessageActionRow,
	APIMessageTopLevelComponent,
	APIPoll,
	APIReaction,
} from "discord-api-types/v10";
import type { DiscordTheme } from "./lib/theme.js";

export interface DraftFile {
	name: string;
	url: string;
}

/** The message author as shown in the header. Not `APIEmbed.author`. */
export interface RenderAuthor {
	name: string;
	avatar?: string;
	bot?: boolean;
	/** Verified app: shows the checkmark in the APP tag. */
	verified?: boolean;
	/** Role color as a decimal integer, like `APIRole.color`. */
	color?: number;
}

/** Display names for IDs that markdown mentions and select defaults reference. */
export interface MentionNames {
	users?: Record<string, string>;
	roles?: Record<string, { name: string; color?: number }>;
	channels?: Record<string, string>;
}

/** An uploaded file as Discord returns it, or the `{ id, filename }` form a create request sends. */
export type RenderAttachment = Pick<APIAttachment, "filename"> &
	Partial<
		Pick<
			APIAttachment,
			| "id"
			| "title"
			| "description"
			| "content_type"
			| "size"
			| "url"
			| "proxy_url"
			| "width"
			| "height"
			| "ephemeral"
			| "duration_secs"
			| "waveform"
		>
	>;

/** A poll as Discord returns it, or as a create request sends it (`duration` in hours, no answer IDs). */
export type RenderPoll = Pick<APIPoll, "question"> &
	Partial<Omit<APIPoll, "question" | "answers" | "results">> & {
		answers: (Omit<APIPoll["answers"][number], "answer_id"> & { answer_id?: number })[];
		results?: Partial<NonNullable<APIPoll["results"]>>;
		duration?: number;
	};

/** Preview-only knobs. None of these exist on a real Discord message. */
export interface PreviewOptions {
	/** `custom_id` of a select menu to draw open, with its option list. */
	openSelect?: string;
	/** JSON path of a Components V2 overflow menu to draw open, such as `$.components[1].components[2]`. */
	openOverflow?: string;
	/** Store data for premium (SKU) buttons, keyed by `sku_id`. */
	skus?: Record<string, { name: string; price: string }>;
}

export interface RenderMessage {
	author?: RenderAuthor;
	content?: string;
	embeds?: APIEmbed[];
	/** V1: action rows. V2 (IS_COMPONENTS_V2 flag): top-level component tree. */
	components?:
		| APIActionRowComponent<APIComponentInMessageActionRow>[]
		| APIMessageTopLevelComponent[];
	/** Bitfield. 1 << 6 = EPHEMERAL, 1 << 15 = IS_COMPONENTS_V2. */
	flags?: number;
	files?: DraftFile[];
	/** Uploaded files. One that an embed or component shows through `attachment://` is not listed again. */
	attachments?: RenderAttachment[];
	reactions?: APIReaction[];
	poll?: RenderPoll;
	/** ISO 8601 send time shown in the header ("Today at 9:41 PM"). */
	timestamp?: string;
	/** ISO 8601 edit time; adds the "(edited)" marker. */
	edited_timestamp?: string | null;
	/** The message this one replies to, drawn as the reply preview above the header. */
	referenced_message?: RenderMessage;
	/** Slash command that produced this message ("mira used /play"). */
	interaction?: { name: string; user: RenderAuthor };
	/** Names for mentioned users, roles and channels (otherwise "@unknown-user", "@unknown-role" and "unknown"). */
	mentions?: MentionNames;
	preview?: PreviewOptions;
	/** ISO 8601 "current time" for Today/Yesterday and relative timestamps. Defaults to the real clock. */
	now?: string;
	/** IANA time zone for every rendered time. Defaults to the host's zone. */
	timeZone?: string;
	theme?: DiscordTheme;
	/** Screenshot-calibrated refreshed Discord controls; default preserves legacy styling. */
	appearance?: "legacy" | "refresh";
	/** Message width in CSS pixels; shrinks to fit its parent. */
	width?: number;
	compact?: boolean;
	/** Custom emoji CDN base used by markdown in messages, embeds, and V2 text displays (defaults to https://cdn.discordapp.com). */
	cdnBase?: string;
}
