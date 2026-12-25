import type { CSSProperties, ReactNode } from "react";
import { dpPath } from "../../lib/dpPath.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { getDiscordTokens } from "../../tokens/discord.generated.js";

/** Blur radius the client applies to obscured attachments and containers. */
export const SPOILER_BLUR = "blur(44px)";

interface SpoilerProps {
	theme: DiscordTheme;
	children: ReactNode;
	radius?: number;
	style?: CSSProperties;
	/** Set when the cover is the outermost element of a payload node. */
	path?: string | undefined;
}

/** Obscured media as the client shows it before a click: blurred content and a SPOILER pill. */
export function Spoiler({ children, radius = 8, style, theme, path }: SpoilerProps) {
	return (
		<div
			{...dpPath(path)}
			style={{
				position: "relative",
				overflow: "hidden",
				backgroundColor: getDiscordTokens(theme)["spoiler-hidden-background"],
				borderRadius: radius,
				...style,
			}}
		>
			<div aria-hidden style={{ filter: SPOILER_BLUR, pointerEvents: "none" }}>
				{children}
			</div>
			<span
				style={{
					position: "absolute",
					top: "50%",
					left: "50%",
					transform: "translate(-50%, -50%)",
					padding: "5.5px 12px",
					borderRadius: 20,
					backgroundColor: "rgb(0 0 0 / 0.6)",
					color: "#ffffff",
					fontSize: 15,
					lineHeight: "20px",
					fontWeight: 600,
					letterSpacing: "0.5px",
					textTransform: "uppercase",
					whiteSpace: "nowrap",
				}}
			>
				Spoiler
			</span>
		</div>
	);
}
