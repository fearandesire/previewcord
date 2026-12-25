import { describe, expect, test } from "bun:test";
import { checkCoverage, requiredKeys } from "../src/coverage.js";
import { loadFixtures, validateFixture } from "../src/fixture.js";

describe("coverage matrix", () => {
	test("every required key has a fixture and no fixture claims an unknown key", async () => {
		const report = checkCoverage(await loadFixtures());
		expect(report.missing).toEqual([]);
		expect(report.unknown).toEqual([]);
	});

	test("required keys include every discord-api-types component type a bot can send", () => {
		const keys = requiredKeys();
		for (const name of [
			"Label",
			"FileUpload",
			"RadioGroup",
			"CheckboxGroup",
			"Checkbox",
			"Container",
		])
			expect(keys).toContain(`component:${name}`);
		expect(keys).not.toContain("component:ContentInventoryEntry");
		expect(keys).not.toContain("component:SelectMenu");
	});

	test("validation names the file and the problem", () => {
		const errors = validateFixture(
			{
				id: "Bad Id",
				title: "",
				area: "embeds",
				covers: ["nope", "component:Button"],
				docs: "http://x",
				delivery: "message",
				files: ["missing.png"],
				payload: { content: "{{NOT_A_VAR}} attachment://other.png" },
			},
			"fixtures/coverage/embeds/bad.json",
			new Set(["landscape.png"]),
		);
		expect(errors).toEqual([
			"fixtures/coverage/embeds/bad.json: id must be kebab-case",
			"fixtures/coverage/embeds/bad.json: title is required",
			'fixtures/coverage/embeds/bad.json: bad coverage key "nope"',
			"fixtures/coverage/embeds/bad.json: docs must be an https URL",
			'fixtures/coverage/embeds/bad.json: asset "missing.png" not in fixtures/coverage/assets',
			"fixtures/coverage/embeds/bad.json: unknown template var {{NOT_A_VAR}}",
			"fixtures/coverage/embeds/bad.json: covers component:Button but the payload has no type 2",
			"fixtures/coverage/embeds/bad.json: attachment://other.png is not listed in files",
		]);
	});
});
