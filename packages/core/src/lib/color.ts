/** Converts a Discord API decimal color integer to a CSS hex string (e.g. 16711680 → "#ff0000"). Returns undefined for anything that is not an integer in 0..0xffffff. */
export function decimalToHex(decimal: unknown): string | undefined {
	if (
		typeof decimal !== "number" ||
		!Number.isInteger(decimal) ||
		decimal < 0 ||
		decimal > 0xffffff
	) {
		return undefined;
	}
	return `#${decimal.toString(16).padStart(6, "0")}`;
}

/** Converts a CSS hex string to a Discord API decimal color integer */
export function hexToDecimal(hex: string): number {
	return Number.parseInt(hex.replace("#", ""), 16);
}
