import { describe, expect, it } from "bun:test";
import { fromBuilders } from "../src/fromBuilders.js";
import type { APIEmbed } from "discord-api-types/v10";

describe("fromBuilders — raw JSON passthrough", () => {
	it("passes through a plain embed object unchanged", () => {
		const embed: APIEmbed = { title: "Hello", description: "World", color: 0x5865f2 };
		const result = fromBuilders({ embeds: [embed] });
		expect(result.embeds).toEqual([embed]);
	});

	it("preserves content, theme, flags", () => {
		const result = fromBuilders({
			content: "hi",
			theme: "light",
			flags: 1 << 15,
		});
		expect(result.content).toBe("hi");
		expect(result.theme).toBe("light");
		expect(result.flags).toBe(1 << 15);
	});

	it("preserves author", () => {
		const author = { name: "Bot", bot: true, verified: true };
		const result = fromBuilders({ author });
		expect(result.author).toEqual(author);
	});
});

describe("fromBuilders — builder objects (toJSON)", () => {
	it("calls toJSON() on an embed builder", () => {
		const fakeBuilder = {
			toJSON(): APIEmbed {
				return { title: "From Builder", color: 0xff0000 };
			},
		};
		const result = fromBuilders({ embeds: [fakeBuilder] });
		expect(result.embeds).toEqual([{ title: "From Builder", color: 0xff0000 }]);
	});

	it("handles mixed raw + builder embeds", () => {
		const raw: APIEmbed = { title: "Raw" };
		const built = { toJSON: (): APIEmbed => ({ title: "Built" }) };
		const result = fromBuilders({ embeds: [raw, built] });
		expect(result.embeds).toEqual([{ title: "Raw" }, { title: "Built" }]);
	});

	it("calls toJSON() on a component builder", () => {
		const rawRow = {
			type: 1 as const,
			components: [],
		};
		const builderRow = { toJSON: () => rawRow };
		const result = fromBuilders({ components: [builderRow] });
		expect(result.components).toEqual([rawRow]);
	});
});

describe("fromBuilders — empty / undefined fields", () => {
	it("omits undefined fields", () => {
		const result = fromBuilders({});
		expect(result.embeds).toBeUndefined();
		expect(result.components).toBeUndefined();
		expect(result.content).toBeUndefined();
	});

	it("returns empty arrays for empty arrays", () => {
		const result = fromBuilders({ embeds: [], components: [] });
		expect(result.embeds).toEqual([]);
		expect(result.components).toEqual([]);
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
