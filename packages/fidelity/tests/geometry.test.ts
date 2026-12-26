import { describe, expect, test } from "bun:test";
import type { ModalProps, RenderMessage } from "@previewcord/core";
import { ComponentType } from "discord-api-types/v10";
import {
	geometrySummary,
	mapExpectation,
	parseGeometryCases,
	rectangleError,
	summarizeFixture,
	type GeometryRow,
} from "../src/geometry.js";

describe("parseGeometryCases", () => {
	test("reads source-owned literals without importing the rival's tests", () => {
		const [message] = parseGeometryCases(
			`const CASES: Case[] = [{ fixture: "01-markdown", grouped: true, expect: [["pre", 0, [1, 2, 3, 4]]] }];`,
			"message",
		);
		expect(message).toMatchObject({ id: "01-markdown", kind: "message", grouped: true });
		expect(message?.expect[0]?.[2]).toEqual([1, 2, 3, 4]);

		const cases = parseGeometryCases(
			`const CASES: Case[] = [{ name: "paragraph, 4 lines", modal: paragraph(lines(4)), expect: [[".m-input-wrap", 0, [25, 187, 430, 111]]] }];`,
			"modal",
		);
		expect(cases[0]?.modal?.components[0]).toMatchObject({
			component: { value: "Line 1\nLine 2\nLine 3\nLine 4" },
		});
	});
});

describe("mapExpectation", () => {
	const message = {
		flags: 1 << 15,
		components: [
			{
				type: ComponentType.Container,
				components: [
					{
						type: ComponentType.Section,
						components: [
							{ type: ComponentType.TextDisplay, content: "first" },
							{ type: ComponentType.TextDisplay, content: "second" },
						],
						accessory: { type: ComponentType.Button, style: 1, label: "Accessory", custom_id: "a" },
					},
					{
						type: ComponentType.ActionRow,
						components: [
							{ type: ComponentType.Button, style: 1, label: "Confirm", custom_id: "c" },
							{ type: ComponentType.Button, style: 4, label: "Cancel", custom_id: "x" },
						],
					},
				],
			},
		],
	} as RenderMessage;

	test("keeps action-row and first-section indexes scoped to their source selectors", () => {
		expect(mapExpectation("message", message, ".action-row .button", 1)).toMatchObject({
			target: { path: "$.components[0].components[1].components[1]" },
		});
		expect(mapExpectation("message", message, ".v2-text-children > *", 1)).toMatchObject({
			target: { path: "$.components[0].components[0].components[1]" },
		});
	});

	test("selects a multi-value pill rather than a single default or its wrapper", () => {
		const data = {
			components: [
				{
					type: ComponentType.UserSelect,
					custom_id: "single",
					default_values: [{ id: "3", type: "user" }],
				},
				{
					type: ComponentType.RoleSelect,
					custom_id: "multi",
					max_values: 2,
					default_values: [{ id: "4", type: "role" }],
				},
			].map((component, i) => ({
				type: ComponentType.ActionRow,
				components: [component],
				custom_id: String(i),
			})),
		} as unknown as RenderMessage;
		expect(mapExpectation("message", data, ".pill-item", 0)).toMatchObject({
			target: {
				path: "$.components[1].components[0]",
				selector: "> div > span:first-child > span",
				text: "Test Role",
			},
		});
	});

	test("uses the legacy modal field's label and maps a resolved modal default", () => {
		const modal = {
			custom_id: "m",
			title: "Modal",
			components: [
				{
					type: ComponentType.ActionRow,
					components: [
						{ type: ComponentType.TextInput, custom_id: "t", style: 1, label: "Legacy" },
					],
				},
				{
					type: ComponentType.Label,
					label: "Captain",
					component: {
						type: ComponentType.UserSelect,
						custom_id: "u",
						default_values: [{ id: "2", type: "user" }],
					},
				},
			],
		} as unknown as ModalProps["modal"];
		expect(mapExpectation("modal", modal, ".m-label", 0)).toMatchObject({
			target: { selector: "> div > div:first-child" },
		});
		expect(mapExpectation("modal", modal, ".value-icon", 0)).toMatchObject({
			target: {
				path: "$.components[1].component",
				selector: "> div > span:first-child > *:first-child",
			},
		});
	});

	test("keeps original modal ActionRow indexes when filtering controls", () => {
		const modal = {
			custom_id: "m",
			title: "Modal",
			components: [
				{
					type: ComponentType.ActionRow,
					components: [
						{ type: ComponentType.Button, style: 1, label: "Other", custom_id: "b" },
						{ type: ComponentType.TextInput, custom_id: "t", style: 1, label: "Legacy" },
					],
				},
			],
		} as unknown as ModalProps["modal"];
		expect(mapExpectation("modal", modal, ".m-input-wrap", 0)).toMatchObject({
			target: { path: "$.components[0].components[1]" },
		});
	});
});

describe("rectangle results", () => {
	test("uses the worst of x, y, width and height and the 0.55 px bar", () => {
		expect(rectangleError([1.2, 2, 3, 4], [1, 2, 3, 4])).toEqual({
			error: 0.19999999999999996,
			diffs: [0.19999999999999996, 0, 0, 0],
			pass: true,
		});
		expect(rectangleError([1, 2, 3.56, 4], [1, 2, 3, 4]).pass).toBe(false);
	});

	test("summarizes compared, excluded, missing and failing rows separately", () => {
		const rows: GeometryRow[] = [
			{
				selector: "a",
				index: 0,
				expected: [0, 0, 1, 1],
				actual: [0, 0, 2, 1],
				error: 1,
				diffs: [0, 0, 1, 0],
				pass: false,
			},
			{
				selector: "b",
				index: 0,
				expected: [0, 0, 1, 1],
				actual: [0, 0, 1, 1],
				error: 0,
				diffs: [0, 0, 0, 0],
				pass: true,
			},
			{ selector: "c", index: 0, expected: [0, 0, 1, 1], excluded: "no equivalent" },
			{ selector: "d", index: 0, expected: [0, 0, 1, 1], target: { path: "$.missing" } },
		];
		const fixture = summarizeFixture("fixture", "message", rows);
		expect(fixture).toMatchObject({
			compared: 2,
			excluded: 1,
			missing: 1,
			failed: 1,
			worst: 1,
			median: 0.5,
		});
		expect(geometrySummary([fixture])).toMatchObject({
			fixtures: 1,
			compared: 2,
			excluded: 1,
			missing: 1,
			failed: 1,
			passed: 1,
			median: 0.5,
		});
	});
});
