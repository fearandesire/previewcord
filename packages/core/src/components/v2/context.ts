import type { DraftFile } from "../../types.js";
import type { RenderContext } from "../../lib/context.js";
import type { DiscordTheme } from "../../lib/theme.js";

/** What every Components V2 node needs from the message it renders in. */
export interface V2Context {
	files: DraftFile[];
	theme: DiscordTheme;
	cdnBase?: string | undefined;
	/** The message's names, times, SKUs and preview state. */
	message?: RenderContext | undefined;
	/** True inside a Container, where the client renders text at its reduced 14px size. */
	inContainer: boolean;
	/** Width of the component column, when the message has a fixed width. */
	width?: number | undefined;
	/** `data-dp-path` of the overflow menu to draw open. */
	openOverflow?: string | undefined;
}
