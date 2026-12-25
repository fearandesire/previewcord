import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const bundlePath = join(import.meta.dir, "../dist/src.js");

describe("CLI bundle", () => {
	it("ships only the production React server renderer", () => {
		const bundle = readFileSync(bundlePath, "utf8");
		expect(
			bundle.includes("react-dom-server-legacy.node.development.js"),
			"legacy development server renderer bundled",
		).toBe(false);
		expect(
			bundle.includes("react-dom-server.node.development.js"),
			"streaming development server renderer bundled",
		).toBe(false);
		expect(bundle.includes("process.env.NODE_ENV"), "process.env.NODE_ENV survived").toBe(false);
	});
});
