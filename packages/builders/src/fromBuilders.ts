import type { APIEmbed, APIMessageTopLevelComponent } from "discord-api-types/v10";
import type { DiscordTheme, RenderMessage, DraftFile } from "@previewcord/core";

/** Anything with a toJSON() method — covers discord.js builders. */
interface HasToJSON<T> {
	toJSON(): T;
}

function toRaw<T>(input: T | HasToJSON<T>): T {
	if (input != null && typeof (input as HasToJSON<T>).toJSON === "function") {
		return (input as HasToJSON<T>).toJSON();
	}
	return input as T;
}

export interface BuildersInput {
	author?: {
		name: string;
		avatar?: string;
		bot?: boolean;
		verified?: boolean;
		color?: number;
	};
	content?: string;
	embeds?: (APIEmbed | HasToJSON<APIEmbed>)[];
	components?: (APIMessageTopLevelComponent | HasToJSON<APIMessageTopLevelComponent>)[];
	files?: DraftFile[];
	theme?: DiscordTheme;
	appearance?: NonNullable<RenderMessage["appearance"]>;
	width?: number;
	flags?: number;
}

/**
 * Normalize discord.js builder objects or raw API JSON into a RenderMessage.
 * Builder objects are detected via `.toJSON()` and unwrapped automatically.
 */
export function fromBuilders(input: BuildersInput): RenderMessage {
	const { embeds, components, ...rest } = input;
	return {
		...rest,
		...(embeds && { embeds: embeds.map((e) => toRaw<APIEmbed>(e)) }),
		...(components && {
			components: components.map((c) => toRaw<APIMessageTopLevelComponent>(c)),
		}),
	};
}
