import { expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fontCssFromDir } from "../src/fonts.js";

test("reads weight and style from font file names", async () => {
	const dir = await mkdtemp(join(tmpdir(), "fonts-"));
	for (const name of ["x-Regular.ttf", "x-SemiboldItalic.ttf", "x-Bold.woff2", "notes.txt"])
		await writeFile(join(dir, name), "x");
	const css = await fontCssFromDir(dir);
	expect(css.match(/font-weight:\d+;font-style:\w+/g)).toEqual([
		"font-weight:700;font-style:normal",
		"font-weight:400;font-style:normal",
		"font-weight:600;font-style:italic",
	]);
	expect(css).toContain('format("woff2")');
});

test("ignores other families when the folder has files named for the family", async () => {
	const dir = await mkdtemp(join(tmpdir(), "fonts-"));
	for (const name of ["arial.ttf", "ggsans-Bold.ttf", "GG_Sans-Medium.ttf", "Sissy.ttf"])
		await writeFile(join(dir, name), "x");
	const css = await fontCssFromDir(dir);
	expect(css.match(/font-weight:\d+/g)).toEqual(["font-weight:500", "font-weight:700"]);
});
