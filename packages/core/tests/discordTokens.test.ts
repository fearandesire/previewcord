import { describe, expect, test } from "bun:test";
import { discordTokens, getDiscordTokens } from "../src/tokens/discord.generated.js";

describe("extracted Discord tokens", () => {
	test("dark and light define the same token names", () => {
		expect(Object.keys(discordTokens.light)).toEqual(Object.keys(discordTokens.dark));
	});

	test("every value is resolved, with no var() or color-mix() left for the renderer", () => {
		for (const theme of ["dark", "light"] as const) {
			for (const [name, value] of Object.entries(getDiscordTokens(theme))) {
				expect({ name, value }).toEqual({
					name,
					value: expect.not.stringMatching(/var\(|color-mix|oklab/),
				});
			}
		}
	});

	test("load-bearing message tokens are present", () => {
		for (const name of [
			"chat-background-default",
			"background-surface-high",
			"text-default",
			"text-muted",
			"text-link",
			"border-subtle",
			"control-primary-background-default",
			"mention-background",
			"font-primary",
		] as const) {
			expect(getDiscordTokens("dark")[name]).toBeTruthy();
		}
	});
});
