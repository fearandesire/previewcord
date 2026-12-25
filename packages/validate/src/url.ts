// The URL shape Discord's API accepts, measured by sending boundary cases to Create Message: a host
// with a dot and a top-level domain of two or more letters, localhost, IPv4 or bracketed IPv6, then
// an optional port of 2-5 digits.
const LETTER = "a-z\\u{a1}-\\u{10ffff}";
const LABEL = `[${LETTER}0-9](?:[${LETTER}0-9-]{0,61}[${LETTER}0-9])?`;
const TLD = `(?!-)(?:[${LETTER}-]{2,63}|xn--[a-z0-9]{1,59})(?<!-)\\.?`;
const OCTET = "(?:25[0-5]|2[0-4]\\d|1\\d{0,2}|[1-9]\\d?|0)";
const HOST = `(?:${OCTET}(?:\\.${OCTET}){3}|\\[[0-9a-f:.]+\\]|(?:${LABEL}\\.)+${TLD}|localhost)`;
const AFTER_SCHEME = new RegExp(
	`^(?:[^\\s:@/]+(?::[^\\s:@/]*)?@)?${HOST}(?::\\d{2,5})?(?:[/?#]\\S*)?$`,
	"iu",
);

/** Whether Discord would call this a well-formed URL with one of the given schemes. */
export function isWebUrl(url: string, schemes: readonly string[] = ["http", "https"]): boolean {
	// Discord ignores tabs, line breaks and BOMs inside a URL.
	const clean = url.replace(/[\t\r\n\uFEFF]/g, "");
	const at = clean.indexOf("://");
	return (
		at > 0 &&
		schemes.includes(clean.slice(0, at).toLowerCase()) &&
		AFTER_SCHEME.test(clean.slice(at + 3))
	);
}
