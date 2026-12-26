import type { RenderMessage } from "../types.js";
import { getDiscordTokens, type DiscordTokenSet } from "../tokens/discord.generated.js";
import type { DiscordTheme } from "./theme.js";
import type { TimeOptions } from "./time.js";

export const DEFAULT_CDN = "https://cdn.discordapp.com";

/** Everything a classic component needs besides its own payload. */
export interface RenderContext {
	theme: DiscordTheme;
	t: DiscordTokenSet;
	cdnBase: string;
	time: TimeOptions;
	message: RenderMessage;
}

export function createContext(message: RenderMessage): RenderContext {
	const theme = message.theme ?? "dark";
	const now = message.now ? new Date(message.now) : undefined;
	return {
		theme,
		t: getDiscordTokens(theme),
		cdnBase: message.cdnBase ?? DEFAULT_CDN,
		time: {
			...(now && !Number.isNaN(now.getTime()) ? { now } : {}),
			...(message.timeZone ? { timeZone: message.timeZone } : {}),
			...(message.locale ? { locale: message.locale } : {}),
		},
		message,
	};
}

/** Discord's brand blurple at 5% and 100%: palette values, not semantic tokens. */
export const BRAND_500 = "#5865f2";
export const BRAND_05A = "rgb(88 101 242 / 0.05)";

/** `--spine-default` (reply spine, blockquote bar) per theme; not in the token set. Dark and light keep their published values; ash and onyx are from the CSS snapshot with the tokens. */
export const SPINE_DEFAULT = {
	dark: "#474752",
	light: "#c4c7c9",
	ash: "#595a63",
	onyx: "#383940",
} as const;
