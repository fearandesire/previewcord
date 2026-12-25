import { describe, expect, it } from "bun:test";
import { decimalToHex, hexToDecimal } from "../src/lib/color.js";

describe("decimalToHex", () => {
	it("converts Discord colors and pads short hex values", () => {
		expect(decimalToHex(16711680)).toBe("#ff0000");
		expect(decimalToHex(5793266)).toBe("#5865f2");
		expect(decimalToHex(255)).toBe("#0000ff");
	});

	it("rejects values outside 0..0xffffff, non-integers and strings", () => {
		for (const value of [-1, 0x1000000, 1.5, Number.NaN, "0;background:url(https://x)"]) {
			expect(decimalToHex(value as number)).toBeUndefined();
		}
	});
});

describe("hexToDecimal", () => {
	it("converts hex colors to decimal", () => {
		expect(hexToDecimal("#ff0000")).toBe(16711680);
		expect(hexToDecimal("#5865f2")).toBe(5793266);
	});
});
