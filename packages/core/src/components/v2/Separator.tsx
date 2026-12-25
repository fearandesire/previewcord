import { SeparatorSpacingSize, type APISeparatorComponent } from "discord-api-types/v10";
import { dpPath } from "../../lib/dpPath.js";
import { getDiscordTokens } from "../../tokens/discord.generated.js";
import type { DiscordTheme } from "../../lib/theme.js";

interface SeparatorProps {
	component: APISeparatorComponent;
	theme?: DiscordTheme;
	path?: string | undefined;
}

/**
 * The client draws the divider as a 1px bottom border and adds 8px of margin
 * above and below for large spacing; the 8px gap between siblings supplies
 * the small spacing.
 */
export function Separator({ component, theme = "dark", path }: SeparatorProps) {
	const tokens = getDiscordTokens(theme);
	const large = component.spacing === SeparatorSpacingSize.Large;
	const divider = component.divider !== false;
	return (
		<div
			{...dpPath(path)}
			role={divider ? "separator" : undefined}
			style={{
				margin: large && divider ? "8px 0" : 0,
				height: large && !divider ? 16 : undefined,
				borderBottom: divider ? `1px solid ${tokens["background-mod-strong"]}` : undefined,
			}}
		/>
	);
}
