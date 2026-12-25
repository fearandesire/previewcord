const LINK_PROTOCOLS = new Set(["http:", "https:", "attachment:"]);

/** Returns `url` when it is safe to place in an href (or, in image mode, an img src); otherwise undefined. */
export function safeUrl(
	url: string | undefined,
	mode: "link" | "image" = "link",
): string | undefined {
	if (!url) return undefined;
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return undefined;
	}
	if (LINK_PROTOCOLS.has(parsed.protocol)) return url;
	if (mode === "image" && parsed.protocol === "data:" && parsed.pathname.startsWith("image/")) {
		return url;
	}
	return undefined;
}
