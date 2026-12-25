import { describe, expect, test } from "bun:test";
import { generateBlindCases } from "./blind-generate.js";
import verdicts from "./discord-verdicts-blind.json" with { type: "json" };

interface Recorded {
	name: string;
	payload: unknown;
	previewcord: { verdict: string; codes: string[] };
}

const recorded = verdicts as Recorded[];

describe("blind validator payloads", () => {
	test("recorded payloads match the seeded generator", () => {
		const generated = generateBlindCases();
		expect(recorded).toHaveLength(generated.length);
		expect(recorded.map((entry) => entry.name)).toEqual(generated.map((item) => item.name));
		expect(recorded.map((entry) => entry.payload)).toEqual(generated.map((item) => item.payload));
	});

	test("every payload has a pre-contact previewcord verdict with rule codes", () => {
		for (const entry of recorded) {
			expect(["accept", "reject"]).toContain(entry.previewcord.verdict);
			expect(Array.isArray(entry.previewcord.codes)).toBe(true);
			for (const code of entry.previewcord.codes) expect(typeof code).toBe("string");
			if (entry.previewcord.verdict === "reject") {
				expect(entry.previewcord.codes.length).toBeGreaterThan(0);
			}
		}
	});
});
