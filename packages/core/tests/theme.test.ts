import { describe, expect, it } from "bun:test";
import { getTheme } from "../src/lib/theme.js";

describe("getTheme", () => {
	it("returns the documented dark palette for load-bearing tokens", () => {
		const tokens = getTheme("dark");
		expect(tokens.bgPrimary).toBe("#313338");
		expect(tokens.bgSecondary).toBe("#2b2d31");
		expect(tokens.textNormal).toBe("#dbdee1");
		expect(tokens.blurple).toBe("#5865f2");
		expect(tokens.link).toBe("#00a8fc");
		expect(tokens.textMuted).toBe("#80848e");
	});

	it("returns a readable light palette", () => {
		const tokens = getTheme("light");
		expect(tokens.bgPrimary).toBe("#ffffff");
		expect(tokens.textNormal).toBe("#060607");
	});

	it("defines the same token keys across themes", () => {
		const darkKeys = Object.keys(getTheme("dark")).sort();
		const lightKeys = Object.keys(getTheme("light")).sort();
		expect(darkKeys).toEqual(lightKeys);
	});
});
