import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Modal } from "../src/index.js";

const modal = {
	custom_id: "m",
	title: "Post",
	components: [
		{
			type: 18,
			label: "Channel",
			component: {
				type: 8,
				custom_id: "c",
				default_values: [{ id: "1", type: "channel" }],
			},
		},
		{
			type: 18,
			label: "Reviewers",
			component: { type: 5, custom_id: "u", max_values: 2, placeholder: "Pick people" },
		},
	],
} as never;

describe("modal select defaults", () => {
	test("draws a default value by the name given for it", () => {
		const html = renderToStaticMarkup(
			<Modal modal={modal} mentions={{ channels: { "1": "general" } }} />,
		);
		expect(html).toContain("general");
		expect(html).not.toContain("Make a selection");
		expect(html).toContain("Pick people");
	});
});
