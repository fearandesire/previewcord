import { describe, expect, test } from "bun:test";
import manifest from "../package.json" with { type: "json" };
import server from "../../../server.json" with { type: "json" };
import plugin from "../../../skills/.claude-plugin/plugin.json" with { type: "json" };

describe("MCP Registry and Claude Code plugin manifests", () => {
	test("server.json names and versions the published package", () => {
		expect(server.name).toBe(manifest.mcpName);
		expect(server.version).toBe(manifest.version);
		expect(server.packages[0]).toMatchObject({
			identifier: manifest.name,
			version: manifest.version,
		});
	});

	test("the plugin pins the same release", () => {
		expect(plugin.version).toBe(manifest.version);
		expect(plugin.mcpServers.previewcord.args).toEqual([
			"-y",
			`${manifest.name}@${manifest.version}`,
			"mcp",
		]);
	});
});
