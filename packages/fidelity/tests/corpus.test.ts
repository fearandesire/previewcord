import { describe, expect, test } from "bun:test";
import { renderableNodes } from "@previewcord/core";
import { validatePayload } from "@previewcord/validate";
import { loadAll, loadCorpus, loadFixtures } from "../src/fixture.js";
import { fillTemplate, RENDER_VARS } from "../src/toRender.js";

const corpus = await loadCorpus();

describe("bot UI corpus", () => {
	test("holds at least 30 UIs whose ids are unique across coverage rows", async () => {
		expect(corpus.length).toBeGreaterThanOrEqual(30);
		expect((await loadAll()).length).toBeGreaterThan(corpus.length);
	});

	test("every corpus UI is a payload Discord accepts", () => {
		const failures: string[] = [];
		for (const entry of corpus) {
			const kind = entry.delivery === "modal" ? "modal" : "message";
			const issues = validatePayload(fillTemplate(entry.payload, RENDER_VARS), kind).issues;
			if (issues.length)
				failures.push(`${entry.id}: ${issues.map((i) => `${i.code} ${i.path}`).join(", ")}`);
		}
		expect(failures).toEqual([]);
	});
});

const rows = await loadFixtures();

test("every coverage row is a payload Discord accepts", () => {
	const failures: string[] = [];
	for (const row of rows) {
		const payload = fillTemplate(row.payload, RENDER_VARS);
		const attachments = (row.files ?? []).map((filename, id) => ({ id, filename }));
		const { issues } =
			row.delivery === "modal"
				? validatePayload(payload, "modal")
				: validatePayload(attachments.length ? { ...payload, attachments } : payload, "message");
		const errors = issues.filter((issue) => issue.severity === "error");
		if (errors.length)
			failures.push(`${row.id}: ${errors.map((i) => `${i.code} ${i.path}`).join(", ")}`);
	}
	expect(failures).toEqual([]);
});

test("a validation issue and the element it is about share one path", () => {
	const button = { type: 2, style: 1, custom_id: "same", label: "Go" };
	const payload = { components: [{ type: 1, components: [button, button] }] };
	const paths = new Set(renderableNodes(payload).map((node) => node.path));
	const [issue] = validatePayload(payload, "message").issues;
	expect(issue?.code).toBe("DUPLICATE_CUSTOM_ID");
	expect(paths).toContain(String(issue?.path).replace(/\.custom_id$/, ""));
});
