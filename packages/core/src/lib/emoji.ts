import type { APIMessageComponentEmoji, APIPartialEmoji } from "discord-api-types/v10";
import { EMOJI, TONED_EMOJI, TWEMOJI_VERSION } from "./emoji.generated.js";

/** A component, reaction, or poll emoji: `{ id, name, animated }` or `{ name: "👍" }`. */
export type AnyEmoji = APIMessageComponentEmoji | APIPartialEmoji;

/** The artwork the client ships, published by Discord as `@discordapp/twemoji`. */
export const TWEMOJI_BASE = `https://cdn.jsdelivr.net/npm/@discordapp/twemoji@${TWEMOJI_VERSION}/dist/svg`;

const DRAWN = new Set(EMOJI.split(" "));
const DRAWN_WITH_TONE = new Set(TONED_EMOJI.split(" "));
const SKIN_TONES = /[\u{1F3FB}-\u{1F3FF}]/gu;

/** The client shows these three as text although Twemoji has artwork for them. */
const TEXT_ONLY = new Set(["\u2122", "\u00a9", "\u00ae"]);

/** One emoji: a flag pair, a tag sequence such as England, a keycap, or a pictograph with modifiers and ZWJ joins. */
const SEQUENCE =
	/\p{RI}\p{RI}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})?(?:[\u{E0020}-\u{E007E}]+\u{E007F})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})?)*|\p{RI}/gu;

/**
 * The client looks for emoji in a run of text only when the run holds one of these. That is why a lone
 * "\u2764" without U+FE0F stays text, while the same character next to another emoji becomes an image.
 */
const HAS_EMOJI = /[\u{10000}-\u{10FFFF}\p{M}\u200D\u26A7]|\p{Emoji_Presentation}/u;

function hasEmoji(text: string): boolean {
	return HAS_EMOJI.test(text);
}

/** Drop U+FE0F unless the sequence has a ZWJ, as the client does before it looks up the artwork. */
function normalize(emoji: string): string {
	return emoji.includes("\u200d") ? emoji : emoji.replace("\ufe0f", "");
}

/** Twemoji file name without the extension: code points in hex joined by dashes. */
export function twemojiName(emoji: string): string {
	return Array.from(normalize(emoji), (ch) => ch.codePointAt(0)!.toString(16)).join("-");
}

/** Twemoji SVG for a unicode emoji, or `undefined` when the client shows the characters as text. */
export function unicodeEmojiUrl(emoji: string): string | undefined {
	const key = normalize(emoji);
	const base = key.replace(SKIN_TONES, "");
	const drawn = DRAWN.has(key) || (base !== key && DRAWN_WITH_TONE.has(base));
	return drawn && !TEXT_ONLY.has(key) ? `${TWEMOJI_BASE}/${twemojiName(emoji)}.svg` : undefined;
}

/** Custom emoji image URL the way the client requests it on a 2x display. */
export function customEmojiUrl(cdnBase: string, id: string, animated = false): string {
	return `${cdnBase}/emojis/${id}.webp?size=96${animated ? "&animated=true" : ""}`;
}

/** Split plain text into runs of text and the unicode emoji the client draws as images. */
export function splitEmoji(text: string): { type: "text" | "emoji"; value: string }[] {
	if (!hasEmoji(text)) return text ? [{ type: "text", value: text }] : [];
	const parts: { type: "text" | "emoji"; value: string }[] = [];
	let end = 0;
	for (const match of text.matchAll(SEQUENCE)) {
		if (!unicodeEmojiUrl(match[0])) continue;
		if (match.index > end) parts.push({ type: "text", value: text.slice(end, match.index) });
		parts.push({ type: "emoji", value: match[0] });
		end = match.index + match[0].length;
	}
	if (end < text.length) parts.push({ type: "text", value: text.slice(end) });
	return parts;
}
