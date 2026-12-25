import { describe, expect, it } from "bun:test";
import { groupFields } from "../src/lib/fieldLayout.js";

const inline = (name: string) => ({ name, value: name.toLowerCase(), inline: true });

describe("groupFields", () => {
	it("groups inline fields into rows of at most 3", () => {
		expect(groupFields([])).toEqual([]);
		expect(groupFields([{ name: "A", value: "a", inline: false }]).map((r) => r.length)).toEqual([
			1,
		]);
		expect(groupFields([inline("F1"), inline("F2"), inline("F3")]).map((r) => r.length)).toEqual([
			3,
		]);
		expect(
			groupFields([inline("F1"), inline("F2"), inline("F3"), inline("F4")]).map((r) => r.length),
		).toEqual([3, 1]);
	});

	it("a non-inline field forces a row break", () => {
		expect(
			groupFields([
				inline("A"),
				inline("B"),
				{ name: "C", value: "c", inline: false },
				inline("D"),
			]).map((r) => r.length),
		).toEqual([2, 1, 1]);
		expect(
			groupFields([
				inline("A"),
				inline("B"),
				inline("C"),
				{ name: "D", value: "d", inline: false },
			]).map((r) => r.length),
		).toEqual([3, 1]);
	});
});
