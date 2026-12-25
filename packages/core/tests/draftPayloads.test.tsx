import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
	Container,
	Message,
	Modal,
	type ModalProps,
	renderableNodes,
	type RenderMessage,
} from "../src/index.js";

const modal = (label: object) =>
	renderToStaticMarkup(
		createElement(Modal, {
			modal: {
				custom_id: "m",
				title: "Draft",
				components: [{ type: 18, label: "Field", ...label }],
			},
		} as unknown as ModalProps),
	);

describe("unfinished payloads still render", () => {
	test("a label without a component is skipped", () => {
		expect(modal({})).toContain("Draft");
	});

	test("selects without options still render their label", () => {
		for (const [name, type] of [
			["string select", 3],
			["radio group", 21],
			["checkbox group", 22],
		] as const)
			expect(modal({ component: { type, custom_id: "c" } }), name).toContain("Field");
	});

	test("a section without a usable accessory renders only its text", () => {
		for (const [name, accessory] of [
			["no accessory", undefined],
			["an unknown accessory", { type: 99 }],
		] as const) {
			const data = {
				flags: 32768,
				components: [{ type: 9, components: [{ type: 10, content: "Hello" }], accessory }],
			} as unknown as RenderMessage;
			const html = renderToStaticMarkup(createElement(Message, { data }));
			expect(html, name).toContain("Hello");
			expect(html, name).not.toContain("<button");
		}
	});
});

const text = { type: 10, content: "Hello" };
const button = { type: 2, style: 1, label: "Go", custom_id: "go" };
const menu = { type: 25, groups: [{ components: [{ type: 26, custom_id: "a", label: "A" }] }] };

test("an unfinished Components V2 node does not throw", () => {
	const nodes = [
		{ type: 10 },
		{ type: 12, items: [{}] },
		{ type: 12, items: [{}, null] },
		{ type: 13 },
		{ type: 13, file: {} },
		{ type: 9, components: [text], accessory: { type: 11 } },
		{ type: 9, components: [{ type: 10 }], accessory: button },
		{ type: 9, components: [{ type: 10 }, null], accessory: { type: 11 } },
		{ type: 9, components: [text], accessory: { type: 25 } },
		{ type: 1 },
		{ type: 1, components: [null, button, { type: 25 }] },
		{ type: 17 },
		{ type: 17, components: [null, { type: 24 }] },
		{ type: 24, items: [null, { expanded: true }] },
		null,
	];
	for (const component of nodes) {
		const data = { flags: 1 << 15, components: [component, text] } as unknown as RenderMessage;
		expect(
			renderToStaticMarkup(createElement(Message, { data })),
			JSON.stringify(component),
		).toContain("Hello");
	}
});

test("an unfinished modal row does not throw", () => {
	for (const row of [{ type: 1 }, { type: 1, components: [] }, { type: 10 }, { type: 18 }, null]) {
		const props = { modal: { custom_id: "m", title: "Draft", components: [row] } };
		expect(
			renderToStaticMarkup(createElement(Modal, props as unknown as ModalProps)),
			JSON.stringify(row),
		).toContain("Draft");
	}
});

test("a label keeps its text before its component is chosen", () => {
	expect(modal({ label: "Pick one" })).toContain("Pick one");
});

test("empty containers, galleries and collapsibles are not expected in the render", () => {
	const components = [{ type: 17, components: [] }, { type: 12, items: [] }, { type: 24 }];
	expect(renderableNodes({ flags: 1 << 15, components })).toEqual([]);
});

test("an open menu before another button is drawn once, below the row", () => {
	const data = {
		flags: 1 << 15,
		components: [{ type: 1, components: [button, menu, button] }],
		preview: { openOverflow: "$.components[0].components[1]" },
	} as unknown as RenderMessage;
	const html = renderToStaticMarkup(createElement(Message, { data }));
	expect(html.match(/role="menu"/g)).toHaveLength(1);
	expect(html.match(/data-dp-path="\$\.components\[0\]\.components\[\d\]"/g)).toHaveLength(3);
});

test("null entries in nested lists are skipped", () => {
	for (const type of [3, 21, 22])
		expect(
			modal({
				component: { type, custom_id: "c", options: [null, { label: "Kept", value: "k" }] },
			}),
		).toContain("Field");
	const data = {
		flags: 1 << 15,
		components: [
			{
				type: 1,
				components: [{ ...menu, groups: [null, { components: [null] }, ...menu.groups] }],
			},
		],
		preview: { openOverflow: "$.components[0].components[0]" },
	} as unknown as RenderMessage;
	expect(renderToStaticMarkup(createElement(Message, { data }))).toContain('role="menuitem"');
});

test("a closed menu rendered without a path says it is closed", () => {
	const component = { type: 17, components: [{ type: 1, components: [menu] }] };
	const html = renderToStaticMarkup(createElement(Container, { component } as never));
	expect(html).toContain('aria-expanded="false"');
});

test("a message select with a null option still renders", () => {
	const data = {
		components: [
			{
				type: 1,
				components: [{ type: 3, custom_id: "s", options: [null, { label: "A", value: "a" }] }],
			},
		],
	} as unknown as RenderMessage;
	expect(renderToStaticMarkup(createElement(Message, { data }))).toContain("Make a selection");
});
