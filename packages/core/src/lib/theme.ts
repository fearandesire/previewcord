import {
	getDiscordTokens,
	type DiscordThemeName,
	type DiscordTokenSet,
} from "../tokens/discord.generated.js";

export type DiscordTheme = DiscordThemeName;

export type DiscordTokens = Readonly<{
	/** Message surface background. */
	bgPrimary: string;
	/** Embed + code surface background. */
	bgSecondary: string;
	/** Inputs + select background. */
	bgTertiary: string;

	textNormal: string;
	textMuted: string;
	textSubtle: string;
	subtext: string;

	link: string;
	blurple: string;
	green: string;
	red: string;
	redBright: string;
	secondary: string;
	textOnAccent: string;

	border: string;
	borderDarker: string;
	divider: string;

	mentionBg: string;
	mentionBgRole: string;
	mentionFg: string;
	spoilerBg: string;
	blockquoteBorder: string;
}>;

const DARK_TOKENS = {
	bgPrimary: "#313338",
	bgSecondary: "#2b2d31",
	bgTertiary: "#1e1f22",

	textNormal: "#dbdee1",
	textMuted: "#80848e",
	textSubtle: "#b5bac1",
	subtext: "#949ba4",

	link: "#00a8fc",
	blurple: "#5865f2",
	green: "#248046",
	red: "#da373c",
	redBright: "#ed4245",
	secondary: "#4e5058",
	textOnAccent: "#fff",

	border: "#1e1f22",
	borderDarker: "#1a1b1e",
	divider: "#3f4147",

	mentionBg: "rgba(88,101,242,0.3)",
	mentionBgRole: "rgba(88,101,242,0.2)",
	mentionFg: "#c9cdfb",
	spoilerBg: "#202225",
	blockquoteBorder: "#4e5058",
} as const satisfies DiscordTokens;

const LIGHT_TOKENS = {
	bgPrimary: "#ffffff",
	bgSecondary: "#f2f3f5",
	bgTertiary: "#e3e5e8",

	textNormal: "#060607",
	textMuted: "#4e5058",
	textSubtle: "#4e5058",
	subtext: "#5c5e66",

	link: "#00a8fc",
	blurple: "#5865f2",
	green: "#248046",
	red: "#da373c",
	redBright: "#ed4245",
	secondary: "#4e5058",
	textOnAccent: "#fff",

	border: "#e3e5e8",
	borderDarker: "#e3e5e8",
	divider: "#e3e5e8",

	mentionBg: "rgba(88,101,242,0.15)",
	mentionBgRole: "rgba(88,101,242,0.1)",
	mentionFg: "#5865f2",
	spoilerBg: "#e3e5e8",
	blockquoteBorder: "#c7c9cc",
} as const satisfies DiscordTokens;

/** Ash and Onyx exist only in the refreshed client: read their palette from the extracted tokens. */
function extractedPalette(t: DiscordTokenSet): DiscordTokens {
	return {
		bgPrimary: t["chat-background-default"],
		bgSecondary: t["embed-background"],
		bgTertiary: t["background-base-lowest"],
		textNormal: t["text-default"],
		textMuted: t["text-muted"],
		textSubtle: t["text-subtle"],
		subtext: t["text-muted"],
		link: t["text-link"],
		blurple: t["control-primary-background-default"],
		green: t["status-positive"],
		red: t["control-critical-primary-background-default"],
		redBright: t["text-feedback-critical"],
		secondary: t["control-secondary-background-default"],
		textOnAccent: t["control-primary-text-default"],
		border: t["border-normal"],
		borderDarker: t["border-strong"],
		divider: t["border-subtle"],
		mentionBg: t["mention-background"],
		mentionBgRole: t["mention-background"],
		mentionFg: t["mention-foreground"],
		spoilerBg: t["spoiler-hidden-background"],
		blockquoteBorder: t["border-strong"],
	};
}

export function getTheme(theme: DiscordTheme): DiscordTokens {
	if (theme === "dark") return DARK_TOKENS;
	if (theme === "light") return LIGHT_TOKENS;
	return extractedPalette(getDiscordTokens(theme));
}
