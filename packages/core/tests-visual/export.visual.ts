import { test, expect } from "@playwright/test";
import { setVisualContent } from "./support.js";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, Modal, type RenderMessage } from "../dist/index.js";

const message: RenderMessage = {
	appearance: "refresh",
	width: 780,
	flags: 32768,
	components: [
		{
			type: 17,
			accent_color: 5793266,
			components: [
				{ type: 10, content: "# League export loaded\nSeason 10 · Free Agency · Version 8" },
				{ type: 14, divider: true, spacing: 1 },
				{
					type: 10,
					content:
						"**Next deadline**\nSet a deadline for Free Agency Day 2.\n-# This sets the deadline; it does not advance free agency.",
				},
				{
					type: 1,
					components: [
						{ type: 2, style: 1, label: "Set FA Day 2 Deadline", custom_id: "deadline" },
					],
				},
				{
					type: 1,
					components: [
						{ type: 2, style: 2, label: "View Summary", custom_id: "summary" },
						{ type: 2, style: 2, label: "Post to Exports Channel", custom_id: "post" },
					],
				},
			],
		},
	],
};
for (const width of [800, 390]) {
	test(`refreshed export at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		await setVisualContent(
			page,
			`<style>*{box-sizing:border-box;margin:0;padding:0}</style>${renderToStaticMarkup(React.createElement(Message, { data: message }))}`,
		);
		await expect(page.getByRole("button", { name: "Set FA Day 2 Deadline" })).toHaveCSS(
			"height",
			"40px",
		);
		// A heading followed by one newline must not produce a blank text line.
		expect(await page.locator("h1").evaluate((el) => el.nextSibling?.nodeName)).not.toBe("BR");
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
		await expect(page.locator("body > div")).toHaveScreenshot(`refreshed-export-${width}.png`);
	});
}

test("command mentions display the command chip without its raw ID", async ({ page }) => {
	await setVisualContent(
		page,
		`<style>*{box-sizing:border-box;margin:0;padding:0}</style>${renderToStaticMarkup(React.createElement(Message, { data: { appearance: "refresh", width: 780, flags: 32768, components: [{ type: 17, components: [{ type: 10, content: "Set asking prices with </setaskings:123456789012345678>, then try again." }] }] } }))}`,
	);
	await expect(page.getByText("/setaskings", { exact: true })).toBeVisible();
	await expect(page.locator("body")).not.toContainText("123456789012345678");
	await expect(page.locator("body > div")).toHaveScreenshot("registered-command-mention.png");
});

test("modal supports label-wrapped text inputs and text displays", async ({ page }) => {
	await setVisualContent(
		page,
		`<style>*{box-sizing:border-box;margin:0;padding:0}</style>${renderToStaticMarkup(
			React.createElement(Modal, {
				modal: {
					custom_id: "deadline",
					title: "Set FA Day 2 Deadline",
					components: [
						{ type: 10, content: "Set when the next free agency sim is due." },
						{
							type: 18,
							label: "Deadline",
							description: "Use your league time zone.",
							component: {
								type: 4,
								custom_id: "time",
								style: 1,
								placeholder: "Tomorrow 8pm",
								required: true,
							},
						},
					],
				},
			}),
		)}`,
	);
	await expect(page.getByText("Use your league time zone.")).toBeVisible();
	await expect(page.getByText("Tomorrow 8pm")).toBeVisible();
	await expect(page.locator("body > div")).toHaveScreenshot("deadline-modal.png");
});

test("classic embed long links wrap inside the mobile card", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 900 });
	await setVisualContent(
		page,
		`<style>*{box-sizing:border-box;margin:0;padding:0}</style>${renderToStaticMarkup(React.createElement(Message, { data: { appearance: "refresh", width: 780, embeds: [{ title: "Free Agency Day 2", description: "https://exports.example/league/free-agency-day-2-version-1234567890-long-export-filename.json" }] } }))}`,
	);
	const anchor = page.getByRole("link");
	const overflow = await anchor.evaluate((el) => {
		const card = el.closest("div")!;
		return card.scrollWidth > card.clientWidth;
	});
	expect(overflow).toBe(false);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await expect(page.locator("body > div")).toHaveScreenshot("classic-long-link-mobile.png");
});

test("refreshed light secondary buttons remain readable", async ({ page }) => {
	await setVisualContent(
		page,
		renderToStaticMarkup(React.createElement(Message, { data: { ...message, theme: "light" } })),
	);
	await expect(page.getByRole("button", { name: "View Summary" })).toHaveCSS(
		"color",
		"rgb(6, 6, 7)",
	);
});
