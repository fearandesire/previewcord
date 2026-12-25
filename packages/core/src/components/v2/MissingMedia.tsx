import type { DiscordTheme } from "../../lib/theme.js";
import { getDiscordTokens } from "../../tokens/discord.generated.js";
import { ImageWarningIcon } from "../icons.js";

interface MissingMediaProps {
	/** The media URL that could not be resolved, named in the tooltip. */
	url: string | undefined;
	theme: DiscordTheme;
	/** Leaves out the caption, for spots too small to hold it. */
	compact?: boolean;
}

/** What the client draws when an image fails to load. Used for `attachment://` names with no file. */
export function MissingMedia({ url, theme, compact = false }: MissingMediaProps) {
	const tokens = getDiscordTokens(theme);
	const label = `Image failed to load: ${url ?? "no url"}`;
	return (
		<div
			role="img"
			aria-label={label}
			title={label}
			style={{
				boxSizing: "border-box",
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				gap: 8,
				width: "100%",
				height: "100%",
				overflow: "hidden",
				backgroundColor: tokens["background-base-low"],
				color: tokens["text-subtle"],
				fontSize: 14,
				lineHeight: "18px",
				fontWeight: 500,
				textAlign: "center",
			}}
		>
			<ImageWarningIcon size={compact ? 24 : 32} color={tokens["icon-muted"]} />
			{!compact && <span>Image failed to load.</span>}
		</div>
	);
}
