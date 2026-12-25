import type { CSSProperties } from "react";
import { getDiscordTokens, type DiscordTokenSet } from "../../tokens/discord.generated.js";
import type { DiscordTheme } from "../../lib/theme.js";

export type { DiscordTokenSet };

/** Inline notice warning border per theme; Discord's `inlinenotice-border-warning` is not in the generated token set. */
export const WARNING_BORDER = {
	dark: "rgb(248 163 0 / 0.32)",
	light: "rgb(248 163 0 / 0.36)",
	ash: "rgb(248 163 0 / 0.32)",
	onyx: "rgb(248 163 0 / 0.72)",
} as const;

export function modalTokens(theme: DiscordTheme): DiscordTokenSet {
	return getDiscordTokens(theme);
}

/** Text styles from the client's type scale (font size / line height / weight). */
export const TEXT = {
	"heading-xl/semibold": { fontSize: 24, lineHeight: "32px", fontWeight: 600 },
	"body-md/normal": { fontSize: 16, lineHeight: "20px", fontWeight: 400 },
	"body-md/medium": { fontSize: 16, lineHeight: "20px", fontWeight: 500 },
	"body-sm/normal": { fontSize: 14, lineHeight: "18px", fontWeight: 400 },
	"body-sm/medium": { fontSize: 14, lineHeight: "18px", fontWeight: 500 },
	"body-xs/normal": { fontSize: 12, lineHeight: "16px", fontWeight: 400 },
} as const satisfies Record<string, CSSProperties>;

export type InputState = "default" | "focused" | "error";

/** The Mana input frame shared by text inputs, selects and the file drop zone. */
export function inputFrame(tokens: DiscordTokenSet, state: InputState): CSSProperties {
	const border =
		state === "error"
			? tokens["input-border-error-default"]
			: state === "focused"
				? tokens["input-border-active"]
				: tokens["input-border-default"];
	return {
		boxSizing: "border-box",
		backgroundColor:
			state === "error"
				? tokens["input-background-error-default"]
				: tokens["input-background-default"],
		border: `1px solid ${border}`,
		borderRadius: 8,
		color: state === "error" ? tokens["input-text-error-default"] : tokens["input-text-default"],
		...(state === "focused" ? { outline: `2px solid ${border}`, outlineOffset: -2 } : {}),
	};
}
