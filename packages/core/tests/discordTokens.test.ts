import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getDiscordTokens, type DiscordTokenName } from "../src/tokens/discord.generated.js";

const THEMES = ["dark", "light", "ash", "onyx"] as const;

/** Every token name the core components read, gathered from their source. */
function tokensReadByComponents(): string[] {
	const sourceDir = join(import.meta.dir, "../src");
	const files = readdirSync(sourceDir, { recursive: true, encoding: "utf8" }).filter(
		(file) => /\.(ts|tsx)$/.test(file) && !file.endsWith("discord.generated.ts"),
	);
	const names = new Set<string>();
	for (const file of files) {
		const source = readFileSync(join(sourceDir, file), "utf8");
		for (const match of source.matchAll(/\b(?:t|tokens|ctx\.t)\[\s*"([a-z][a-z0-9-]*)"\s*\]/g))
			names.add(match[1]!);
		for (const match of source.matchAll(/getDiscordTokens\([^)]*\)\[\s*"([a-z][a-z0-9-]*)"\s*\]/g))
			names.add(match[1]!);
		for (const match of source.matchAll(/["']((?:text-code-|ansi-)[a-z-]+)["']/g))
			names.add(match[1]!);
	}
	return [...names].sort();
}

describe("extracted Discord tokens", () => {
	test("all four themes define the same resolved token names, including the load-bearing ones", () => {
		const dark = getDiscordTokens("dark");
		for (const theme of THEMES) {
			expect(Object.keys(getDiscordTokens(theme))).toEqual(Object.keys(dark));
			for (const [name, value] of Object.entries(getDiscordTokens(theme))) {
				expect({ theme, name, value }).toEqual({
					theme,
					name,
					value: expect.not.stringMatching(/var\(|color-mix|oklab/),
				});
			}
		}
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
			for (const theme of THEMES) expect(getDiscordTokens(theme)[name]).toBeTruthy();
		}
	});

	test("every theme resolves every token the components read", () => {
		const read = tokensReadByComponents();
		expect(read.length).toBeGreaterThan(100);
		for (const theme of THEMES) {
			const tokens = getDiscordTokens(theme) as Readonly<Record<string, string>>;
			const unresolved = read.filter((name) => !tokens[name]);
			expect({ theme, unresolved }).toEqual({ theme, unresolved: [] });
		}
	});

	test("the themes do not share one palette", () => {
		for (let i = 0; i < THEMES.length; i++) {
			for (let j = i + 1; j < THEMES.length; j++) {
				const a = getDiscordTokens(THEMES[i]!) as Readonly<Record<string, string>>;
				const b = getDiscordTokens(THEMES[j]!) as Readonly<Record<string, string>>;
				const names = Object.keys(a) as DiscordTokenName[];
				expect(
					names.filter((name) => a[name] !== b[name]),
					`${THEMES[i]} vs ${THEMES[j]}`,
				).not.toHaveLength(0);
			}
		}
	});
});
