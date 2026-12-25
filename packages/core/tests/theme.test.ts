import { describe, expect, it } from "bun:test";
import { getTheme } from "../src/lib/theme.js";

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
		expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
	});
});
