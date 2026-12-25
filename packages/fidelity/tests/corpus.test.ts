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

	test.each(corpus.map((entry) => [entry.id, entry] as const))("%s is valid", (_, entry) => {
		const kind = entry.delivery === "modal" ? "modal" : "message";
		expect(validatePayload(fillTemplate(entry.payload, RENDER_VARS), kind).issues).toEqual([]);
	});
});

const rows = await loadFixtures();

test.each(rows.map((row) => [row.id, row] as const))(
	"coverage row %s is a payload Discord accepts",
	(_, row) => {
		const payload = fillTemplate(row.payload, RENDER_VARS);
		const attachments = (row.files ?? []).map((filename, id) => ({ id, filename }));
		const { issues } =
			row.delivery === "modal"
				? validatePayload(payload, "modal")
				: validatePayload(attachments.length ? { ...payload, attachments } : payload, "message");
		expect(issues.filter((issue) => issue.severity === "error")).toEqual([]);
	},
);

test("a validation issue and the element it is about share one path", () => {
	const button = { type: 2, style: 1, custom_id: "same", label: "Go" };
	const payload = { components: [{ type: 1, components: [button, button] }] };
	const paths = new Set(renderableNodes(payload).map((node) => node.path));
	const [issue] = validatePayload(payload, "message").issues;
	expect(issue?.code).toBe("DUPLICATE_CUSTOM_ID");
	expect(paths).toContain(String(issue?.path).replace(/\.custom_id$/, ""));
});
