/**
 * Runs the capture pipeline end to end against the stub Discord in ./stub-discord.ts.
 * Needs Playwright Chromium: bun test ./packages/fidelity/tests/capture.e2e.ts
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureReferences } from "../src/capture/capture.js";
import { readCaptureEnv } from "../src/capture/env.js";
import { loadFixtures } from "../src/fixture.js";
import { startStubDiscord, type StubDiscord } from "./stub-discord.js";

const IDS = [
	"chrome-basic",
	"chrome-reply",
	"chrome-edited",
	"chrome-interaction-header",
	"chrome-ephemeral",
	"chrome-reactions",
	"embed-unfurl-link",
	"select-string-open",
	"v2-overflow-menu-open",
	"modal-text-input-short",
	"poll-result",
	"button-premium",
];

let stub: StubDiscord;
let dir: string;
let results: Awaited<ReturnType<typeof captureReferences>>;

beforeAll(async () => {
	stub = startStubDiscord({ theme: "dark" });
	dir = await mkdtemp(join(tmpdir(), "fidelity-capture-"));
	const state = join(dir, "state.json");
	await writeFile(state, JSON.stringify({ cookies: [], origins: [] }));
	const env = readCaptureEnv({
		DISCORD_BOT_TOKEN: "stub-token",
		DISCORD_APPLICATION_ID: "700",
		DISCORD_GUILD_ID: stub.guildId,
		DISCORD_CHANNEL_ID: stub.channelId,
		FIDELITY_CLIENT_STATE: state,
		FIDELITY_EMOJI_ID: "555",
		DISCORD_API_BASE: `${stub.url}/api/v10`,
		DISCORD_WEB_BASE: stub.url,
	});
	const fixtures = (await loadFixtures()).filter((f) => IDS.includes(f.id));
	results = await captureReferences({ env, fixtures, theme: "dark", refsDir: dir });
}, 120_000);

afterAll(() => stub.stop());

describe("capture pipeline against a stub Discord", () => {
	test("captures every delivery kind and skips rows whose guild objects are not configured", () => {
		const byId = Object.fromEntries(results.map((r) => [r.id, r]));
		for (const id of IDS.filter((i) => i !== "button-premium"))
			expect(byId[id]).toEqual({ id, status: "captured" });
		expect(byId["button-premium"]).toEqual({
			id: "button-premium",
			status: "skipped",
			reason: "needs FIDELITY_SKU_ID",
		});
	});

	test("writes a PNG and a sidecar with the element width and the message Discord returned", async () => {
		const png = await readFile(join(dir, "dark/chrome-basic.png"));
		expect(png.subarray(1, 4).toString()).toBe("PNG");
		const meta = JSON.parse(await readFile(join(dir, "dark/embed-unfurl-link.json"), "utf8"));
		expect(meta).toMatchObject({
			id: "embed-unfurl-link",
			theme: "dark",
			width: 632,
			source: "discord-web",
			clientBuild: "web.stubbuild",
			message: { embeds: [{ type: "link", title: "Unfurled" }] },
		});
	});

	test("cleans up posted messages, including reply parents and poll results", () => {
		expect([...stub.messages.values()].filter((m) => m.type === 0 || m.type === 46)).toEqual([]);
		expect(stub.deleted.length).toBeGreaterThanOrEqual(8);
	});

	test.each(["light", "ash"] as const)(
		"refuses a %s client when capturing dark",
		async (other) => {
			const light = startStubDiscord({ theme: other });
			try {
				const state = join(dir, "state.json");
				const env = readCaptureEnv({
					DISCORD_BOT_TOKEN: "stub-token",
					DISCORD_APPLICATION_ID: "700",
					DISCORD_GUILD_ID: light.guildId,
					DISCORD_CHANNEL_ID: light.channelId,
					FIDELITY_CLIENT_STATE: state,
					DISCORD_API_BASE: `${light.url}/api/v10`,
					DISCORD_WEB_BASE: light.url,
				});
				const fixtures = (await loadFixtures()).filter((f) => f.id === "chrome-basic");
				await expect(
					captureReferences({ env, fixtures, theme: "dark", refsDir: dir }),
				).rejects.toThrow(`uses the ${other} theme`);
			} finally {
				light.stop();
			}
		},
		60_000,
	);
});

test("missing credentials name every variable", () => {
	expect(() => readCaptureEnv({})).toThrow(
		/DISCORD_BOT_TOKEN[\s\S]*DISCORD_APPLICATION_ID[\s\S]*DISCORD_GUILD_ID[\s\S]*DISCORD_CHANNEL_ID[\s\S]*FIDELITY_CLIENT_STATE/,
	);
});
