import { describe, expect, test } from "bun:test";
import { EXPECTED, missingFixtures } from "./head-to-head/expected.ts";

describe("missingFixtures", () => {
	test("expects 30 messages and 6 modals from both tools", () => {
		expect(EXPECTED).toHaveLength(36);
		expect(missingFixtures(EXPECTED, EXPECTED)).toEqual([]);
	});

	test("names a fixture either tool did not draw", () => {
		const without = (name: string) => EXPECTED.filter((other) => other !== name);
		expect(missingFixtures(without("06-buttons"), EXPECTED)).toEqual(["06-buttons"]);
		expect(missingFixtures(EXPECTED, without("modal-05-checks"))).toEqual(["modal-05-checks"]);
	});
});
