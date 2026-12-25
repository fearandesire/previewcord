import { describe, expect, it } from "bun:test";
import { normalize } from "../src/normalize.js";

const v2 = { type: 17, components: [{ type: 10, content: "hi" }] };

describe("normalize", () => {
	it("keeps display keys out of the API payload", () => {
		const result = normalize({
			content: "hi",
			theme: "light",
			author: { name: "Bot" },
			width: 400,
		});
		expect(result.kind).toBe("message");
		expect(result.payload).toEqual({ content: "hi" });
		if (result.kind === "message") expect(result.message.theme).toBe("light");
	});

	it("serializes builders through toJSON, nested", () => {
		const embed = { toJSON: () => ({ title: "Built" }) };
		const result = normalize({ embeds: [embed] });
		expect(result.payload).toEqual({ embeds: [{ title: "Built" }] });
	});

	it("unwraps interaction responses", () => {
		expect(normalize({ type: 4, data: { content: "reply" } }).payload).toEqual({
			content: "reply",
		});
		const modal = normalize({ type: 9, data: { title: "T", custom_id: "m", components: [] } });
		expect(modal.kind).toBe("modal");
	});

	it("rejects interaction response types without a preview", () => {
		expect(() => normalize({ type: 6, data: {} })).toThrow(/type 6/);
	});

	it("detects a modal body", () => {
		const result = normalize({ title: "Form", custom_id: "f", components: [], theme: "light" });
		expect(result.kind).toBe("modal");
		if (result.kind === "modal") expect(result.display.theme).toBe("light");
	});

	it("keeps a message with a display author and embeds as a message", () => {
		const input = { author: { name: "Bot", bot: true }, embeds: [{ title: "x" }] };
		expect(normalize(input).payload).toEqual({ embeds: [{ title: "x" }] });
	});

	it("keeps an embed author inside a bare embed", () => {
		expect(normalize({ author: { name: "Support" }, title: "T" }).payload).toEqual({
			embeds: [{ author: { name: "Support" }, title: "T" }],
		});
	});

	it("wraps a bare embed and arrays", () => {
		expect(normalize({ title: "E", description: "d" }).payload).toEqual({
			embeds: [{ title: "E", description: "d" }],
		});
		expect(normalize([{ title: "a" }, { title: "b" }]).payload).toEqual({
			embeds: [{ title: "a" }, { title: "b" }],
		});
		expect(normalize([v2]).payload).toEqual({ components: [v2] });
	});

	it("maps discord.js flag names to bits", () => {
		expect(
			normalize({ components: [v2], flags: ["IsComponentsV2", "Ephemeral"] }).payload.flags,
		).toBe(32768 | 64);
	});

	it("renders V2 components without the flag but leaves the payload untouched and says why", () => {
		const result = normalize({ components: [v2] });
		expect(result.payload.flags).toBeUndefined();
		if (result.kind === "message") expect(result.message.flags).toBe(32768);
		expect(result.notes.join(" ")).toContain("IS_COMPONENTS_V2");
	});

	it("recognizes a collapsible and an overflow menu in an action row as Components V2", () => {
		for (const [name, component] of [
			["a collapsible", { type: 24 }],
			["an overflow menu in an action row", { type: 1, components: [{ type: 25 }] }],
		] as const) {
			const result = normalize({ components: [component] });
			if (result.kind === "message") expect(result.message.flags, name).toBe(32768);
			expect(result.notes.join(" "), name).toContain("IS_COMPONENTS_V2");
		}
	});

	it("passes preview knobs to the renderer and keeps them out of the payload", () => {
		const preview = { openOverflow: "$.components[0].components[0]" };
		const result = normalize({ components: [v2], preview });
		expect(result.payload).not.toHaveProperty("preview");
		if (result.kind === "message") expect(result.message.preview).toEqual(preview);
	});

	it("uses webhook username and avatar_url as the author", () => {
		const result = normalize({
			content: "x",
			username: "Hook",
			avatar_url: "https://cdn.discordapp.com/a.png",
		});
		if (result.kind === "message")
			expect(result.message.author).toEqual({
				name: "Hook",
				avatar: "https://cdn.discordapp.com/a.png",
				bot: true,
			});
	});

	it("keeps every display key out of the payload, also beside interaction data", () => {
		const display = {
			mentions: { users: { "1": "Nova" } },
			timestamp: "2026-12-21T10:00:00Z",
			now: "2026-12-21T11:00:00Z",
			timeZone: "UTC",
			preview: { openSelect: "a" },
		};
		for (const input of [
			{ content: "x", ...display },
			{ type: 4, data: { content: "x" }, ...display },
		]) {
			const result = normalize(input);
			expect(result.payload).toEqual({ content: "x" });
			if (result.kind === "message") expect(result.message).toEqual({ content: "x", ...display });
		}
	});

	it("leaves the timestamp and author of a bare embed in the embed", () => {
		const embed = { title: "x", author: { name: "a" }, timestamp: "2026-12-21T10:00:00Z" };
		const result = normalize({ ...embed, mentions: { users: {} } });
		expect(result.payload).toEqual({ embeds: [embed] });
		if (result.kind === "message") expect(result.message.mentions).toEqual({ users: {} });
	});

	it("rejects non-objects", () => {
		expect(() => normalize("hello")).toThrow(/JSON object/);
	});
});

describe("display author", () => {
	it("notes keys that belong to an embed author", () => {
		const { notes } = normalize({
			author: { name: "Bot", icon_url: "https://example.com/a.png" },
			embeds: [{ title: "t" }],
		});
		expect(notes.join(" ")).toContain("ignored icon_url");
	});

	it("says nothing about the sender's own keys", () => {
		expect(normalize({ author: { name: "Bot", bot: true }, content: "hi" }).notes).toEqual([]);
	});
});
