import { describe, expect, it } from "bun:test";
import { groupFields } from "../src/lib/fieldLayout.js";

describe("groupFields", () => {
	it("returns empty array for empty input", () => {
		expect(groupFields([])).toEqual([]);
	});

	it("puts a single non-inline field in its own row", () => {
		const rows = groupFields([{ name: "A", value: "a", inline: false }]);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toHaveLength(1);
	});

	it("groups up to 3 inline fields into one row", () => {
		const fields = [
			{ name: "F1", value: "v1", inline: true },
			{ name: "F2", value: "v2", inline: true },
			{ name: "F3", value: "v3", inline: true },
		];
		const rows = groupFields(fields);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toHaveLength(3);
	});

	it("splits 4 inline fields into rows of [3, 1]", () => {
		const fields = Array.from({ length: 4 }, (_, i) => ({
			name: `F${i}`,
			value: `v${i}`,
			inline: true,
		}));
		const rows = groupFields(fields);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toHaveLength(3);
		expect(rows[1]).toHaveLength(1);
	});

	it("non-inline field forces a row break after inline fields", () => {
		const fields = [
			{ name: "A", value: "a", inline: true },
			{ name: "B", value: "b", inline: true },
			{ name: "C", value: "c", inline: false },
			{ name: "D", value: "d", inline: true },
		];
		const rows = groupFields(fields);
		expect(rows).toHaveLength(3);
		expect(rows[0]).toHaveLength(2); // A, B
		expect(rows[1]).toHaveLength(1); // C (non-inline)
		expect(rows[2]).toHaveLength(1); // D
	});

	it("non-inline after full inline row creates 2 rows", () => {
		const fields = [
			{ name: "A", value: "a", inline: true },
			{ name: "B", value: "b", inline: true },
			{ name: "C", value: "c", inline: true },
			{ name: "D", value: "d", inline: false },
		];
		const rows = groupFields(fields);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toHaveLength(3); // A, B, C
		expect(rows[1]).toHaveLength(1); // D
	});
});
