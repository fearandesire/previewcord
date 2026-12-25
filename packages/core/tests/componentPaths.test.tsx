import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, Modal, renderableNodes } from "../src/index.js";

const FIXTURES = join(import.meta.dir, "../../../fixtures");

function checkFixtures(dir: string, check: (fixture: ReturnType<typeof JSON.parse>) => void) {
	const failures: string[] = [];
	for (const file of readdirSync(join(FIXTURES, dir)).filter((f) => f.endsWith(".json"))) {
		try {
			check(JSON.parse(readFileSync(join(FIXTURES, dir, file), "utf8")));
		} catch (error) {
			failures.push(`${dir}/${file}: ${(error as Error).message}`);
		}
	}
	expect(failures).toEqual([]);
}

function drawnPaths(html: string): string[] {
	return [...html.matchAll(/data-dp-path="([^"]+)"/g)].map((match) => match[1]!);
}

function expectEveryNodeOnce(payload: unknown, html: string) {
	const drawn = drawnPaths(html);
	expect(drawn.filter((path, i) => drawn.indexOf(path) !== i)).toEqual([]);
	const expected = renderableNodes(payload).map((node) => node.path);
	expect(expected.filter((path) => !drawn.includes(path))).toEqual([]);
}

describe("every payload node is drawn by exactly one element", () => {
	test("components-v2 fixtures", () =>
		checkFixtures("components-v2", (data) =>
			expectEveryNodeOnce(
				{ flags: data.flags, components: data.components },
				renderToStaticMarkup(<Message data={data} />),
			),
		));
	test("coverage components-v2 fixtures", () =>
		checkFixtures("coverage/components-v2", ({ payload }) => {
			if (((payload.flags ?? 0) & (1 << 15)) === 0) return;
			expectEveryNodeOnce(payload, renderToStaticMarkup(<Message data={payload} />));
		}));
	test("modal fixtures", () =>
		checkFixtures("modals", ({ modal, state = {} }) =>
			expectEveryNodeOnce(modal, renderToStaticMarkup(<Modal modal={modal} state={state} />)),
		));
	test("coverage modal fixtures", () =>
		checkFixtures("coverage/modals", ({ payload }) =>
			expectEveryNodeOnce(payload, renderToStaticMarkup(<Modal modal={payload} />)),
		));
});

test("an open overflow menu draws its items at their own paths", () => {
	const menu = {
		type: 25,
		groups: [{ components: [{ type: 26, custom_id: "kick", label: "Kick" }] }],
	};
	const data = { flags: 1 << 15, components: [{ type: 1, components: [menu, menu] }] };
	const render = (openOverflow?: string) =>
		drawnPaths(
			renderToStaticMarkup(<Message data={{ ...data, preview: { openOverflow } } as never} />),
		).filter((path) => path.includes("groups"));
	expect(render()).toEqual([]);
	expect(render("$.components[0].components[1]")).toEqual([
		"$.components[0].components[1].groups[0].components[0]",
	]);
});
