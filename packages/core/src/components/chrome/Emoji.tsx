import type React from "react";
import { customEmojiUrl, unicodeEmojiUrl, type AnyEmoji } from "../../lib/emoji.js";

interface EmojiProps {
	emoji: AnyEmoji;
	/** Pixel size, or a CSS length such as `1.375em`. */
	size: number | string;
	cdnBase: string;
	style?: React.CSSProperties;
}

/**
 * Every emoji in the library: message text, embeds, buttons, selects, reactions, polls and modals.
 * Custom emoji come from the CDN and unicode emoji from Twemoji; the few unicode emoji the client
 * does not draw stay text. `data-type="emoji"` (the client's own marker) lets the PNG renderer find them.
 */
export function Emoji({ emoji, size, cdnBase, style }: EmojiProps) {
	const name = emoji.name ?? "";
	const src = emoji.id ? customEmojiUrl(cdnBase, emoji.id, emoji.animated) : unicodeEmojiUrl(name);
	if (!src) return name ? <span style={{ flexShrink: 0, ...style }}>{name}</span> : null;
	return (
		<img
			src={src}
			alt={emoji.id ? `:${name || "emoji"}:` : name}
			data-type="emoji"
			draggable={false}
			style={{ display: "block", width: size, height: size, objectFit: "contain", ...style }}
		/>
	);
}
