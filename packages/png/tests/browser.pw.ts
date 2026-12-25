import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import { closeBrowser, findSystemBrowser, renderMessageToPng } from "../src/index.js";
import { getBrowser } from "../src/browser.js";

test.afterEach(async () => {
	delete process.env.PREVIEWCORD_CHROME;
	await closeBrowser();
});

test("PREVIEWCORD_CHROME wins over every other browser", async () => {
	process.env.PREVIEWCORD_CHROME = "/nonexistent/chrome";
	expect(findSystemBrowser()).toBe("/nonexistent/chrome");
	await expect(renderMessageToPng({ content: "hi" })).rejects.toThrow(/nonexistent\/chrome/);
});

test("text is drawn the same whatever the host's font settings are", async () => {
	test.skip(process.platform !== "linux", "fontconfig only configures Chromium on Linux");
	const previous = process.env.FONTCONFIG_FILE;
	const dir = await mkdtemp(join(tmpdir(), "previewcord-fontconfig-"));
	const renderWith = async (name: string, settings: Record<string, string>) => {
		const file = join(dir, `${name}.conf`);
		const edits = Object.entries(settings)
			.map(([key, value]) => `<edit name="${key}" mode="assign">${value}</edit>`)
			.join("");
		await writeFile(
			file,
			`<?xml version="1.0"?><fontconfig><include>/etc/fonts/fonts.conf</include>${[
				"pattern",
				"font",
			]
				.map((target) => `<match target="${target}">${edits}</match>`)
				.join("")}</fontconfig>`,
		);
		process.env.FONTCONFIG_FILE = file;
		await closeBrowser();
		return renderMessageToPng({ content: "Text **drawn** the same everywhere" }, { fontCss: "" });
	};
	try {
		const hinted = await renderWith("hinted", {
			hinting: "<bool>true</bool>",
			hintstyle: "<const>hintfull</const>",
			antialias: "<bool>true</bool>",
			rgba: "<const>rgb</const>",
		});
		const plain = await renderWith("plain", {
			hinting: "<bool>false</bool>",
			hintstyle: "<const>hintnone</const>",
			antialias: "<bool>true</bool>",
			rgba: "<const>none</const>",
		});
		expect(hinted.equals(plain)).toBe(true);
	} finally {
		if (previous === undefined) delete process.env.FONTCONFIG_FILE;
		else process.env.FONTCONFIG_FILE = previous;
		await rm(dir, { recursive: true, force: true });
	}
});

test("a web font's text width scales with its size instead of snapping to whole pixels", async () => {
	const font = await readFile(
		createRequire(import.meta.url).resolve(
			"@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2",
		),
	);
	const page = await (await getBrowser()).newPage();
	await page.setContent(
		`<style>@font-face{font-family:Web;src:url(data:font/woff2;base64,${font.toString("base64")})}</style>`,
	);
	const widths = await page.evaluate(async () => {
		await document.fonts.load("16px Web");
		return [13, 130].map((size) => {
			const span = document.createElement("span");
			span.style.cssText = `font: ${size}px Web; white-space: nowrap`;
			span.textContent = "Widths that snap drift along the line";
			document.body.append(span);
			return span.getBoundingClientRect().width / size;
		});
	});
	await page.close();
	expect(widths[0]).toBeCloseTo(widths[1]!, 2);
});
