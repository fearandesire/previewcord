import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { brotliDecompress } from "node:zlib";
import { TWEMOJI_BASE } from "@previewcord/core";

let pack: Promise<Record<string, string>> | undefined;

/** Every Twemoji SVG by file name. Decompressed once per process, and only when a message has a unicode emoji. */
function loadPack(): Promise<Record<string, string>> {
	pack ??= readFile(new URL("../assets/twemoji.json.br", import.meta.url))
		.then(promisify(brotliDecompress))
		.then((json) => JSON.parse(json.toString("utf8")));
	return pack;
}

/** Stands in for a custom emoji that could not be fetched: a neutral rounded square that reads on both themes. */
export const EMOJI_PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22"><rect x="1" y="1" width="20" height="20" rx="5" fill="#80848e" fill-opacity=".4"/></svg>',
)}`;

/** Animated custom emoji ask for their static first frame, so a screenshot is the same every time. */
export function stillEmoji(markup: string): string {
	return markup.replace(/(src="[^"]*\/emojis\/\d+\.webp\?size=\d+)&amp;animated=true"/g, '$1"');
}

/** Inline unicode emoji from the bundled Twemoji files, so the document needs no emoji CDN. */
export async function inlineEmoji(markup: string): Promise<string> {
	if (!markup.includes(`src="${TWEMOJI_BASE}/`)) return markup;
	const svgs = await loadPack();
	const [head = "", ...rest] = markup.split(`src="${TWEMOJI_BASE}/`);
	return (
		head +
		rest
			.map((part) => {
				const name = part.slice(0, part.indexOf(".svg"));
				const svg = Object.hasOwn(svgs, name) ? svgs[name] : undefined;
				if (!svg) return `src="${TWEMOJI_BASE}/${part}`;
				const data = Buffer.from(svg).toString("base64");
				return `src="data:image/svg+xml;base64,${data}${part.slice(name.length + ".svg".length)}`;
			})
			.join("")
	);
}
