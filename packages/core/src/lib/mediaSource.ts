import type { APIUnfurledMediaItem } from "discord-api-types/v10";
import type { DraftFile } from "../types.js";
import { resolveAttachmentUri } from "./attachmentUri.js";
import { safeUrl } from "./safeUrl.js";

export type MediaSource =
	| { kind: "image"; src: string }
	/** `src` is absent when the URL cannot be loaded safely; the player is drawn without a frame. */
	| { kind: "video"; src?: string }
	| { kind: "missing" };

const VIDEO_NAME = /\.(mp4|webm|mov)$/i;

/** What a gallery tile or thumbnail can draw for a media item, after resolving `attachment://`. */
export function mediaSource(
	media: APIUnfurledMediaItem | undefined,
	files: DraftFile[],
): MediaSource {
	const url: string | undefined = media?.url;
	const resolved = url ? resolveAttachmentUri(url, files) : undefined;
	if (!media || !url || resolved === undefined) return { kind: "missing" };
	const isVideo =
		media.content_type?.startsWith("video/") ||
		resolved.startsWith("data:video/") ||
		VIDEO_NAME.test(url.split(/[?#]/, 1)[0]!);
	if (isVideo) {
		const src = resolved.startsWith("data:video/") ? resolved : safeUrl(resolved);
		return src === undefined || src.startsWith("attachment:")
			? { kind: "video" }
			: { kind: "video", src };
	}
	const src = safeUrl(resolved, "image");
	return src === undefined || src.startsWith("attachment:")
		? { kind: "missing" }
		: { kind: "image", src };
}
