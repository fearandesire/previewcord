import { ThumbnailSize, type APIThumbnailComponent } from "discord-api-types/v10";
import { dpPath } from "../../lib/dpPath.js";
import type { DiscordTheme } from "../../lib/theme.js";
import type { DraftFile } from "../../types.js";
import { Media } from "./Media.js";
import { Spoiler } from "./Spoiler.js";

/** Pixel size of a thumbnail. The responsive sizes shrink in narrow messages; no size means LargeResponsive. */
export function thumbnailPixels(size: ThumbnailSize | undefined, wide: boolean): number {
	switch (size) {
		case ThumbnailSize.Large:
			return 85;
		case ThumbnailSize.Medium:
			return 60;
		case ThumbnailSize.Small:
			return 40;
		case ThumbnailSize.MediumResponsive:
			return wide ? 60 : 40;
		default:
			return wide ? 85 : 60;
	}
}

interface ThumbnailProps {
	component: APIThumbnailComponent;
	files?: DraftFile[];
	theme?: DiscordTheme;
	/** Whether the message is wide enough for the larger responsive size. */
	wide?: boolean;
	path?: string | undefined;
}

export function Thumbnail({
	component,
	files = [],
	theme = "dark",
	wide = true,
	path,
}: ThumbnailProps) {
	const size = thumbnailPixels(component.size, wide);
	const image = (
		<Media
			media={component.media}
			files={files}
			theme={theme}
			description={component.description}
			compact
		/>
	);
	return (
		<div
			{...dpPath(path)}
			style={{ flexShrink: 0, width: size, height: size, borderRadius: 8, overflow: "hidden" }}
		>
			{component.spoiler ? (
				<Spoiler theme={theme} size={size} style={{ width: size, height: size }}>
					<div style={{ width: size, height: size }}>{image}</div>
				</Spoiler>
			) : (
				image
			)}
		</div>
	);
}
