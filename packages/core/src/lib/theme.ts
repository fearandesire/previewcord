export type DiscordTheme = "dark" | "light";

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

export function getTheme(theme: DiscordTheme): DiscordTokens {
	return theme === "light" ? LIGHT_TOKENS : DARK_TOKENS;
}
