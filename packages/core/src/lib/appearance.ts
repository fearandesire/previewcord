import type { CSSProperties } from "react";
import { getTheme, type DiscordTheme } from "./theme.js";

export function getAppearanceStyles(
	appearance: "legacy" | "refresh" | undefined,
	theme: DiscordTheme,
): CSSProperties {
	const tokens = getTheme(theme);
	const refresh = appearance === "refresh";
	return refresh
		? ({
				"--preview-button-height": "40px",
				"--preview-button-radius": "999px",
				"--preview-button-font-size": "16px",
				"--preview-button-primary": "#1984ff",
				"--preview-button-secondary": "transparent",
				"--preview-button-secondary-text":
					theme === "light" ? tokens.textNormal : tokens.textOnAccent,
				"--preview-button-border": `1px solid ${theme === "dark" ? "#51525a" : tokens.border}`,
				"--preview-button-border-color": theme === "dark" ? "#51525a" : tokens.border,
			} as CSSProperties)
		: {};
}
