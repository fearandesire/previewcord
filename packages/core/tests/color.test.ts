import { describe, expect, it } from "bun:test";
import { decimalToHex, hexToDecimal } from "../src/lib/color.js";

describe("decimalToHex", () => {
	it("converts Discord red (16711680) to #ff0000", () => {
		expect(decimalToHex(16711680)).toBe("#ff0000");
	});

	it("converts Discord blurple (5793266) to #5865f2", () => {
		expect(decimalToHex(5793266)).toBe("#5865f2");
	});

	it("pads short hex values with leading zeros", () => {
		expect(decimalToHex(255)).toBe("#0000ff");
	});

	it("rejects values outside 0..0xffffff and non-integers", () => {
		for (const value of [-1, 0x1000000, 1.5, Number.NaN]) {
			expect(decimalToHex(value)).toBeUndefined();
		}
	});

	it("rejects strings so payloads cannot inject CSS", () => {
		expect(decimalToHex("0;background:url(https://x)")).toBeUndefined();
	});
});

describe("hexToDecimal", () => {
	it("converts #ff0000 to 16711680", () => {
		expect(hexToDecimal("#ff0000")).toBe(16711680);
	});

	it("converts #5865f2 to 5793266", () => {
		expect(hexToDecimal("#5865f2")).toBe(5793266);
	});
});
