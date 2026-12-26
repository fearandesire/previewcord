const TEXT_RE =
	/\.(txt|md|markdown|log|csv|tsv|json|jsonc|yaml|yml|toml|ini|cfg|conf|xml|html?|css|scss|less|js|mjs|cjs|jsx|ts|tsx|py|rb|rs|go|java|kt|kts|c|h|cpp|hpp|cc|cs|php|lua|sh|bash|zsh|ps1|bat|sql|swift|dart|r|scala|ex|exs|erl|hs|clj|vue|svelte)$/i;

/** Whether the client previews the text of an uploaded file, going by its name. */
export const isTextFile = (filename: string): boolean => TEXT_RE.test(filename);

/** The text and size in bytes of a `data:` URL, or undefined for any other or a malformed URL. */
export function readDataText(url: string | undefined): { text: string; bytes: number } | undefined {
	const match = /^data:([^,]*),/.exec(url ?? "");
	if (!match) return undefined;
	const data = url!.slice(match[0].length);
	try {
		const bytes = /;base64$/i.test(match[1]!)
			? Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
			: new TextEncoder().encode(decodeURIComponent(data));
		return { text: new TextDecoder().decode(bytes), bytes: bytes.length };
	} catch {
		return undefined;
	}
}
