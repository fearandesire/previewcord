import { describe, expect, it } from "bun:test";
import { getTheme, type DiscordTheme } from "../src/lib/theme.js";

describe("getTheme", () => {
	it("returns the documented palettes and the same token keys across themes", () => {
		const dark = getTheme("dark");
		expect(dark.bgPrimary).toBe("#313338");
		expect(dark.bgSecondary).toBe("#2b2d31");
		expect(dark.textNormal).toBe("#dbdee1");
		expect(dark.blurple).toBe("#5865f2");
		expect(dark.link).toBe("#00a8fc");
		expect(dark.textMuted).toBe("#80848e");
		const light = getTheme("light");
		expect(light.bgPrimary).toBe("#ffffff");
		expect(light.textNormal).toBe("#060607");
		for (const theme of ["dark", "light", "ash", "onyx"] as const satisfies DiscordTheme[]) {
			expect(Object.keys(getTheme(theme)).sort()).toEqual(Object.keys(dark).sort());
		}
	});

	it("derives ash and onyx from the extracted client tokens", () => {
		const ash = getTheme("ash");
		expect(ash.bgPrimary).toBe("#393a41");
		expect(ash.textNormal).toBe("#f3f3f4");
		expect(ash.border).toBe("rgb(151 151 159 / 0.2)");
		const onyx = getTheme("onyx");
		expect(onyx.bgPrimary).toBe("#101013");
		expect(onyx.textNormal).toBe("#d4d5d8");
		expect(onyx.border).toBe("rgb(151 151 159 / 0.239)");
	});
});
