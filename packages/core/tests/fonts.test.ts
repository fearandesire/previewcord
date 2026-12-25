import { describe, expect, it } from "bun:test";
import { FONT_CODE, FONT_PRIMARY } from "../src/lib/fonts.js";

describe("Discord font stacks", () => {
	it("asks for gg sans first, then Noto Sans, Helvetica and Arial", () => {
		expect(FONT_PRIMARY).toBe(
			'"gg sans", "Noto Sans", "Helvetica Neue", Helvetica, Arial, sans-serif',
		);
	});

	it("asks for gg mono first for code, then Source Code Pro and Consolas", () => {
		expect(FONT_CODE.startsWith('"gg mono", "Source Code Pro", Consolas')).toBe(true);
	});
});
