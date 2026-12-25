import { describe, expect, it } from "bun:test";
import { fromBuilders } from "../src/fromBuilders.js";
import type { APIEmbed } from "discord-api-types/v10";

describe("fromBuilders — raw JSON passthrough", () => {
	it("passes through plain embed objects, content, theme, flags and author unchanged", () => {
		const embed: APIEmbed = { title: "Hello", description: "World", color: 0x5865f2 };
		expect(fromBuilders({ embeds: [embed] }).embeds).toEqual([embed]);
		const result = fromBuilders({
			content: "hi",
			theme: "light",
			flags: 1 << 15,
		});
		expect(result.content).toBe("hi");
		expect(result.theme).toBe("light");
		expect(result.flags).toBe(1 << 15);
		const author = { name: "Bot", bot: true, verified: true };
		expect(fromBuilders({ author }).author).toEqual(author);
	});
});

describe("fromBuilders — builder objects (toJSON)", () => {
	it("calls toJSON() on embed and component builders, mixed with raw objects", () => {
		const fakeBuilder = {
			toJSON(): APIEmbed {
				return { title: "From Builder", color: 0xff0000 };
			},
		};
		expect(fromBuilders({ embeds: [fakeBuilder] }).embeds).toEqual([
			{ title: "From Builder", color: 0xff0000 },
		]);
		const raw: APIEmbed = { title: "Raw" };
		const built = { toJSON: (): APIEmbed => ({ title: "Built" }) };
		expect(fromBuilders({ embeds: [raw, built] }).embeds).toEqual([
			{ title: "Raw" },
			{ title: "Built" },
		]);
		const rawRow = {
			type: 1 as const,
			components: [],
		};
		const builderRow = { toJSON: () => rawRow };
		expect(fromBuilders({ components: [builderRow] }).components).toEqual([rawRow]);
	});
});

describe("fromBuilders — empty / undefined fields", () => {
	it("omits undefined fields and returns empty arrays for empty arrays", () => {
		const result = fromBuilders({});
		expect(result.embeds).toBeUndefined();
		expect(result.components).toBeUndefined();
		expect(result.content).toBeUndefined();
		const empty = fromBuilders({ embeds: [], components: [] });
		expect(empty.embeds).toEqual([]);
		expect(empty.components).toEqual([]);
	});
});

it("preserves Components V2 containers from builders", () => {
	const container = {
		type: 17 as const,
		components: [{ type: 10 as const, content: "Export loaded" }],
	};
	const message = fromBuilders({
		flags: 32768,
		appearance: "refresh",
		width: 780,
		components: [{ toJSON: () => container }],
	});
	expect(message.components).toEqual([container]);
	expect(message.appearance).toBe("refresh");
	expect(message.width).toBe(780);
});
