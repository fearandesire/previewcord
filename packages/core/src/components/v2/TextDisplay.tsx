import type { APITextDisplayComponent } from "discord-api-types/v10";
import { dpPath } from "../../lib/dpPath.js";
import type { RenderContext } from "../../lib/context.js";
import { getDiscordTokens } from "../../tokens/discord.generated.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { renderMarkdown } from "../../markdown/render.js";

interface TextDisplayProps {
	component: APITextDisplayComponent;
	theme?: DiscordTheme;
	cdnBase?: string | undefined;
	/** The message's names, times, SKUs and preview state. */
	message?: RenderContext | undefined;
	/** "reduced" is the 14px size the client uses inside containers. */
	size?: "default" | "reduced";
	path?: string | undefined;
}

/** The text the client draws: trimmed, and empty for a draft whose `content` is not a string. */
export const displayText = ({ content }: APITextDisplayComponent): string =>
	typeof content === "string" ? content.trim() : "";

export function TextDisplay({
	component,
	theme = "dark",
	cdnBase,
	message,
	size = "default",
	path,
}: TextDisplayProps) {
	const tokens = getDiscordTokens(theme);
	const reduced = size === "reduced";
	return (
		<div
			{...dpPath(path)}
			style={{
				fontSize: reduced ? 14 : 16,
				lineHeight: reduced ? "19.25px" : "22px",
				color: tokens["text-default"],
				whiteSpace: "pre-wrap",
				overflowWrap: "anywhere",
				minWidth: 0,
			}}
		>
			{renderMarkdown(displayText(component), {
				theme,
				flush: true,
				...(cdnBase === undefined ? {} : { cdnBase }),
				...(message ? { time: message.time, mentions: message.message.mentions } : {}),
			})}
		</div>
	);
}
