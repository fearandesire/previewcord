/** Splits an RGB integer into hue (0-360), saturation and value (0-1). */
export function rgbToHsv(color: number): { h: number; s: number; v: number } {
	const r = ((color >> 16) & 0xff) / 255;
	const g = ((color >> 8) & 0xff) / 255;
	const b = (color & 0xff) / 255;
	const v = Math.max(r, g, b);
	const delta = v - Math.min(r, g, b);
	if (delta === 0) return { h: 0, s: 0, v };
	const sector =
		v === r ? ((g - b) / delta + 6) % 6 : v === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
	return { h: sector * 60, s: delta / v, v };
}
