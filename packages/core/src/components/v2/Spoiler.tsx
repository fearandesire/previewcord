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
	/** Width of the covered box. Set for thumbnails, where the full size pill does not fit. */
	size?: number;
}

/** The client's pill, then smaller ones so the whole word shows on a thumbnail. */
function pill(size = Infinity) {
	if (size <= 40) return { fontSize: 7, lineHeight: "10px", padding: "3px 1px" };
	if (size <= 60) return { fontSize: 10, lineHeight: "14px", padding: "4px" };
	if (size <= 85) return { fontSize: 13, lineHeight: "18px", padding: "6px 8px" };
	return { fontSize: 15, lineHeight: "20px", padding: "8px 12px" };
}

/** Obscured media as the client shows it before a click: blurred content and a SPOILER pill. */
export function Spoiler({ children, radius = 8, style, theme, path, size }: SpoilerProps) {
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
					...pill(size),
					borderRadius: 20,
					backgroundColor: "rgb(0 0 0 / 0.6)",
					color: "#ffffff",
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
