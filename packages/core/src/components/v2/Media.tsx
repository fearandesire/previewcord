import type { APIUnfurledMediaItem } from "discord-api-types/v10";
import type { CSSProperties } from "react";
import { mediaSource } from "../../lib/mediaSource.js";
import type { DiscordTheme } from "../../lib/theme.js";
import type { DraftFile } from "../../types.js";
import { PlayIcon } from "../icons.js";
import { MissingMedia } from "./MissingMedia.js";

interface MediaProps {
	/** Missing in unfinished drafts. */
	media: APIUnfurledMediaItem | undefined;
	files: DraftFile[];
	theme: DiscordTheme;
	description?: string | null | undefined;
	/** Drawn at thumbnail size: no caption on the placeholder, no play button. */
	compact?: boolean;
	/** Styles for a loaded image; the default fills and crops to the parent. */
	imageStyle?: CSSProperties;
}

const FILL: CSSProperties = {
	display: "block",
	width: "100%",
	height: "100%",
	objectFit: "cover",
};

/** One media item: the image, a paused video with the client's play button, or the failed-to-load tile. */
export function Media({
	media,
	files,
	theme,
	description,
	compact = false,
	imageStyle = FILL,
}: MediaProps) {
	const source = mediaSource(media, files);
	if (source.kind === "missing")
		return <MissingMedia url={media?.url} theme={theme} compact={compact} />;
	if (source.kind === "image")
		return (
			<img
				src={source.src}
				alt={description ?? ""}
				title={description ?? undefined}
				style={imageStyle}
			/>
		);
	return (
		<div
			title={description ?? undefined}
			style={{ position: "relative", width: "100%", height: "100%", backgroundColor: "#000000" }}
		>
			<video
				src={source.src}
				aria-label={description ?? undefined}
				muted
				playsInline
				preload="metadata"
				style={FILL}
			/>
			{!compact && (
				<div
					style={{
						position: "absolute",
						inset: 0,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
					}}
				>
					<div
						style={{
							display: "flex",
							padding: 12,
							borderRadius: 24,
							backgroundColor: "rgb(0 0 0 / 0.6)",
							color: "#ffffff",
						}}
					>
						<PlayIcon size={24} />
					</div>
				</div>
			)}
		</div>
	);
}
