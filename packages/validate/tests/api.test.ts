import { describe, expect, test } from "bun:test";
import {
	DOCS_COMMIT,
	RULES,
	detectKind,
	formatIssues,
	validateMessage,
	validateModal,
	validatePayload,
} from "../src/index.js";

const DOCS = /^developers\/[a-z-]+\/[a-z-]+\.mdx#L\d+$/;
const td = (content = "hi") => ({ type: 10, content });
const row = (...components: unknown[]) => ({ type: 1, components });
const btn = (custom_id: string) => ({ type: 2, style: 1, label: "Go", custom_id });

describe("detectKind / validatePayload", () => {
	test("modal shape is detected", () => {
		expect(detectKind({ custom_id: "f", title: "T", components: [] })).toBe("modal");
	});
	test("content or embeds make it a message", () => {
		expect(detectKind({ custom_id: "f", title: "T", components: [], content: "x" })).toBe(
			"message",
		);
		expect(detectKind({ custom_id: "f", title: "T", components: [], embeds: [] })).toBe("message");
		expect(detectKind({ content: "x" })).toBe("message");
		expect(detectKind("nope")).toBe("message");
	});
	test("validatePayload uses detectKind unless kind is given", () => {
		const modal = { custom_id: "f", title: "T", components: [td()] };
		expect(validatePayload(modal).kind).toBe("modal");
		expect(validatePayload(modal, "message").kind).toBe("message");
	});
});

describe("input handling", () => {
	test("renderer wrapper keys and unknown keys are ignored", () => {
		const r = validateMessage({
			content: "hi",
			author: { name: "Bot", bot: true },
			theme: "dark",
			appearance: "cozy",
			width: 600,
			compact: true,
			cdnBase: "http://localhost",
			files: [{ name: "a.png", url: "data:," }],
			something_new: 1,
		});
		expect(r).toEqual({ ok: true, kind: "message", issues: [] });
	});
	test("files alone satisfy the non-empty message rule", () => {
		expect(validateMessage({ files: [{ name: "a.png", url: "x" }] }).ok).toBe(true);
	});
	test("non-object modal input reports one error at $", () => {
		const r = validateModal([1, 2]);
		expect(r.issues).toHaveLength(1);
		expect(r.issues[0]).toMatchObject({ code: "PAYLOAD_NOT_OBJECT", path: "$", severity: "error" });
	});
	test("wrong JSON types are INVALID_TYPE at the field", () => {
		const r = validateMessage({ embeds: [{ title: 5 }] });
		expect(r.issues).toContainEqual(
			expect.objectContaining({
				code: "INVALID_TYPE",
				path: "$.embeds[0].title",
				docs: "developers/resources/message.mdx#L497",
			}),
		);
	});
	test("all issues are reported, not just the first", () => {
		const r = validateMessage({
			content: "x".repeat(2001),
			embeds: [{ title: "t".repeat(257), fields: [{ name: "n".repeat(257), value: "v" }] }],
		});
		expect(r.issues.map((i) => i.code).sort()).toEqual([
			"CONTENT_TOO_LONG",
			"EMBED_FIELD_NAME_TOO_LONG",
			"EMBED_TITLE_TOO_LONG",
		]);
		expect(r.ok).toBe(false);
	});
	test("warnings alone keep ok true", () => {
		const r = validateMessage({ embeds: [{ fields: [{ name: " ", value: "v" }] }] });
		expect(r.issues.map((i) => i.severity)).toEqual(["warning"]);
		expect(r.ok).toBe(true);
	});
	test("issues carry limit and actual for length rules", () => {
		const [issue] = validateMessage({ content: "x".repeat(2001) }).issues;
		expect(issue).toMatchObject({ limit: 2000, actual: 2001 });
		expect(issue?.message).toBe("content is 2001 characters; the limit is 2000.");
	});
	test("paths point at the nested node", () => {
		const r = validateMessage({
			embeds: [{ title: "t" }],
			components: [{ type: 1, components: [] }],
		});
		expect(r.issues[0]?.path).toBe("$.components[0].components");
	});
});

describe("Components V2", () => {
	test("V2 components without the flag are still validated in one pass", () => {
		const r = validateMessage({ components: [td("x".repeat(4001))] });
		const codes = r.issues.map((i) => i.code);
		expect(codes).toContain("COMPONENTS_V2_FLAG_REQUIRED");
		expect(codes).toContain("TEXT_DISPLAY_TOO_LONG");
		expect(codes).not.toContain("COMPONENT_NOT_ALLOWED_HERE");
		expect(r.issues.find((i) => i.code === "COMPONENTS_V2_FLAG_REQUIRED")?.docs).toBe(
			"developers/components/reference.mdx#L1589",
		);
	});
	test("an overflow menu inside a legacy action row needs the flag", () => {
		const r = validateMessage({
			components: [
				row({ type: 25, groups: [{ components: [{ type: 26, label: "A", custom_id: "a" }] }] }),
			],
		});
		expect(r.issues.map((i) => [i.code, i.path])).toEqual([
			["COMPONENTS_V2_FLAG_REQUIRED", "$.components[0].components[0]"],
		]);
	});
	test("nested components, overflow menu items and collapsible children count toward 40", () => {
		const items = Array.from({ length: 8 }, (_, i) => ({
			type: 26,
			label: "A",
			custom_id: "m" + i,
		}));
		const components: unknown[] = [
			row({ type: 25, groups: [{ components: items }] }), // 1 + 1 + 8 = 10
			{ type: 24, items: [{ label: "x", components: Array.from({ length: 9 }, () => td("a")) }] }, // 1 + 9
			{ type: 17, components: Array.from({ length: 19 }, () => td("a")) }, // 1 + 19 = 20
		];
		expect(validateMessage({ flags: 32768, components }).ok).toBe(true);
		components.push(td("a"), td("a"));
		const r = validateMessage({ flags: 32768, components });
		expect(r.issues).toContainEqual(
			expect.objectContaining({ code: "TOO_MANY_COMPONENTS", actual: 42 }),
		);
	});
	test("the legacy 5-row limit does not apply to V2 messages", () => {
		const rows = Array.from({ length: 6 }, (_, i) => row(btn("b" + i)));
		expect(validateMessage({ flags: 32768, components: rows }).ok).toBe(true);
	});
	test("a container cannot hold a container; docs point at the container children table", () => {
		const r = validateMessage({
			flags: 32768,
			components: [{ type: 17, components: [{ type: 17, components: [td()] }] }],
		});
		expect(r.issues).toEqual([
			expect.objectContaining({
				code: "COMPONENT_NOT_ALLOWED_HERE",
				path: "$.components[0].components[0]",
				docs: "developers/components/reference.mdx#L1958",
			}),
		]);
	});
	test("a collapsible cannot nest inside a collapsible", () => {
		const inner = { type: 24, items: [{ label: "b", components: [td()] }] };
		const r = validateMessage({
			flags: 32768,
			components: [{ type: 24, items: [{ label: "a", components: [inner] }] }],
		});
		expect(r.issues).toEqual([
			expect.objectContaining({
				code: "COMPONENT_NOT_ALLOWED_HERE",
				path: "$.components[0].items[0].components[0]",
				docs: "developers/components/reference.mdx#L2035",
			}),
		]);
	});
	test("custom_id uniqueness spans the whole message", () => {
		const r = validateMessage({
			flags: 32768,
			components: [row(btn("same")), { type: 9, components: [td()], accessory: btn("same") }],
		});
		expect(r.issues).toEqual([
			expect.objectContaining({
				code: "DUPLICATE_CUSTOM_ID",
				path: "$.components[1].accessory.custom_id",
			}),
		]);
	});
});

describe("modals", () => {
	test("a select in a modal action row must move into a Label", () => {
		const r = validateModal({
			custom_id: "f",
			title: "T",
			components: [row({ type: 3, custom_id: "s", options: [{ label: "a", value: "a" }] })],
		});
		expect(r.issues).toContainEqual(
			expect.objectContaining({
				code: "COMPONENT_NOT_ALLOWED_HERE",
				path: "$.components[0].components[0]",
				docs: "developers/components/reference.mdx#L296",
			}),
		);
	});
	test("message-only components in a modal cite the component type table", () => {
		const r = validateModal({ custom_id: "f", title: "T", components: [btn("b")] });
		expect(r.issues[0]).toMatchObject({
			code: "COMPONENT_NOT_ALLOWED_HERE",
			docs: "developers/components/reference.mdx#L44",
		});
	});
	test("text display totals across a modal are capped at 4000", () => {
		const ok = validateModal({
			custom_id: "f",
			title: "T",
			components: [td("a".repeat(2000)), td("a".repeat(2000))],
		});
		expect(ok.ok).toBe(true);
		const bad = validateModal({
			custom_id: "f",
			title: "T",
			components: [td("a".repeat(2000)), td("a".repeat(2001))],
		});
		expect(bad.issues).toContainEqual(
			expect.objectContaining({ code: "TEXT_DISPLAY_TOTAL_TOO_LONG", path: "$.components" }),
		);
	});
	test("a full modern modal passes", () => {
		const r = validateModal({
			custom_id: "feedback",
			title: "Feedback",
			components: [
				td("Tell us what you think."),
				{
					type: 18,
					label: "Name",
					component: { type: 4, custom_id: "name", style: 1, max_length: 80 },
				},
				{
					type: 18,
					label: "Rating",
					component: {
						type: 21,
						custom_id: "rating",
						options: [
							{ label: "Good", value: "g" },
							{ label: "Bad", value: "b" },
						],
					},
				},
				{
					type: 18,
					label: "Screenshots",
					component: {
						type: 19,
						custom_id: "shots",
						min_values: 0,
						max_values: 3,
						required: false,
						file_types: ["image"],
					},
				},
				{
					type: 18,
					label: "Color",
					component: { type: 28, custom_id: "color", default: 0x5865f2 },
				},
			],
		});
		expect(r).toEqual({ ok: true, kind: "modal", issues: [] });
	});
});

describe("RULES and formatIssues", () => {
	test("every rule has a unique SCREAMING_SNAKE code, a docs line and a summary", () => {
		const codes = RULES.map((r) => r.code);
		expect(new Set(codes).size).toBe(codes.length);
		for (const r of RULES) {
			expect(r.code).toMatch(/^[A-Z][A-Z0-9_]+$/);
			expect(r.docs).toMatch(DOCS);
			expect(r.summary.length).toBeGreaterThan(0);
		}
		expect(DOCS_COMMIT).toBe("fe380a03edb90d4ebb3eef592b194566ef17247d");
	});
	test("formatIssues renders one line per issue", () => {
		const r = validateMessage({ embeds: [{ title: "t".repeat(257) }] });
		expect(formatIssues(r)).toBe(
			"error  $.embeds[0].title  EMBED_TITLE_TOO_LONG  Embed title is 257 characters; the limit is 256. Fix: Shorten the embed title to at most 256 characters.",
		);
		expect(formatIssues(validateMessage({ content: "x" }))).toBe(
			"ok  message payload has no issues",
		);
	});
});
