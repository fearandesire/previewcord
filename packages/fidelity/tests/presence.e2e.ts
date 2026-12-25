/** Proves the presence gate goes red. Needs Chromium: `bun test ./packages/fidelity/tests/presence.e2e.ts`. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Browser, chromium, type Page } from "playwright";
import { checkPresence, compareGaps, expectedNodes, preparePage } from "../src/presence.js";

const PIXEL =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const EMOJI = "https://cdn.discordapp.com/emojis/42.webp";
const nodes = expectedNodes({
	delivery: "message",
	files: ["a.png"],
	payload: {
		flags: 32768,
		components: [
			{
				type: 9,
				components: [{ type: 10, content: "Clay pot" }],
				accessory: { type: 11, media: { url: "attachment://a.png" } },
			},
			{
				type: 1,
				components: [
					{ type: 2, style: 1, custom_id: "a", label: "Buy", emoji: { name: "🪙" } },
					{ type: 2, style: 2, custom_id: "b", emoji: { id: "42", name: "coin" } },
				],
			},
		],
	},
});
const text = `<p data-dp-path="$.components[0].components[0]">Clay pot</p>`;
const thumbnail = `<img data-dp-path="$.components[0].accessory" src="${PIXEL}">`;
const buy = `<button data-dp-path="$.components[1].components[0]">🪙 Buy</button>`;
const custom = `<button data-dp-path="$.components[1].components[1]"><img src="${EMOJI}" alt="coin"></button>`;
const good = `<div data-dp-path="$.components[0]">${text}${thumbnail}</div><div data-dp-path="$.components[1]">${buy}${custom}</div>`;

let browser: Browser;
let page: Page;
beforeAll(async () => {
	const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
	browser = await chromium.launch(executablePath ? { executablePath } : {});
	page = await browser.newPage();
	await preparePage(page);
});
afterAll(() => browser.close());

describe("presence gate", () => {
	test("passes when every node is drawn", async () => {
		expect(nodes).toHaveLength(6);
		expect(await checkPresence(page, good, nodes)).toEqual([]);
	});

	test.each([
		["a dropped node", thumbnail, "", "$.components[0].accessory: missing"],
		["a path used twice", buy, buy + buy, "$.components[1].components[0]: duplicate"],
		[
			"a hidden node",
			text,
			text.replace("<p", `<p style="visibility:hidden"`),
			"$.components[0].components[0]: invisible",
		],
		["a lost label", "🪙 Buy", "🪙", "$.components[1].components[0]: text"],
		["a lost unicode emoji", "🪙 Buy", "Buy", "$.components[1].components[0]: emoji"],
		["a broken image", PIXEL, "https://example.com/a.png", "$.components[0].accessory: media"],
		["the wrong custom emoji", "emojis/42", "emojis/43", "$.components[1].components[1]: emoji"],
	])("fails on %s", async (_, from, to, problem) => {
		expect(good).toContain(from);
		expect(await checkPresence(page, good.replace(from, to), nodes)).toEqual([problem]);
	});

	test("a new gap and a fixed gap both show up against the recorded ones", () => {
		expect(compareGaps({ row: ["content: missing"] }, { row: ["embeds[0]: missing"] })).toEqual({
			added: ["row: content: missing"],
			fixed: ["row: embeds[0]: missing"],
		});
	});
});
