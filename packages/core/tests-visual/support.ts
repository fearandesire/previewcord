import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, type Page } from "@playwright/test";

/**
 * Visual baselines must not depend on fonts installed on the machine. Every test page gets the
 * same pinned open fonts (Noto Sans, Noto Sans Mono from Fontsource, SIL OFL 1.1), aliased to the
 * family names the renderer asks for, inlined as data URLs with the network blocked. These are
 * test fonts only: the renderer's font stack and gg sans handling are unchanged.
 */
const require = createRequire(import.meta.url);
const sans = [400, 500, 600, 700].flatMap((weight) =>
	(["normal", "italic"] as const).map((style) => ({
		weight,
		style,
		file: `@fontsource/noto-sans/files/noto-sans-latin-${weight}-${style}.woff2`,
	})),
);
const faces = [
	...sans.map((face) => ({ ...face, family: "gg sans" })),
	...sans.map((face) => ({ ...face, family: "Noto Sans" })),
	{
		family: "Consolas",
		weight: 400,
		style: "normal" as const,
		file: "@fontsource/noto-sans-mono/files/noto-sans-mono-latin-400-normal.woff2",
	},
];

const fontCss = faces
	.map(({ family, weight, style, file }) => {
		const bytes = readFileSync(require.resolve(file)).toString("base64");
		return `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};src:url(data:font/woff2;base64,${bytes}) format("woff2")}`;
	})
	.join("\n");

/** Relative timestamps render against this instant in every visual test. */
export const VISUAL_NOW = Date.parse("2026-10-09T18:00:00Z");
const SystemDate = Date;
globalThis.Date = class extends SystemDate {
	constructor(...args: [] | [string | number | Date]) {
		super(...((args.length ? args : [VISUAL_NOW]) as [number]));
	}
	static override now = () => VISUAL_NOW;
} as DateConstructor;

/** Unicode emoji come from the installed package, the same files the CDN serves. */
const TWEMOJI_DIR = join(dirname(require.resolve("@discordapp/twemoji/package.json")), "dist");

/** Stands in for every other remote image, so a baseline never shows a system emoji font or alt text. */
const IMAGE =
	'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#80848e"/></svg>';

/** `page.setContent` with the pinned fonts loaded, unicode emoji and a gray square for remote images, and all other requests blocked. */
export async function setVisualContent(
	page: Page,
	html: string,
	options?: Parameters<Page["setContent"]>[1],
): Promise<void> {
	await page.route("**/*", (route) => {
		const request = route.request();
		if (request.resourceType() !== "image") return route.abort();
		const twemoji = /\/twemoji@[^/]+\/dist\/(svg\/[\da-f-]+\.svg)$/.exec(request.url());
		return route.fulfill({
			contentType: "image/svg+xml",
			body: twemoji ? readFileSync(join(TWEMOJI_DIR, twemoji[1]!)) : IMAGE,
		});
	});
	const fonts = `<style>${fontCss}</style>`;
	// The poll separator U+2219 is not in the pinned fonts, so a system font would draw it.
	html = html.replaceAll("\u2219", "\u00b7");
	const document = html.includes("</head>")
		? html.replace("</head>", `${fonts}</head>`)
		: `<!doctype html><html><head><meta charset="utf-8">${fonts}</head><body>${html}</body></html>`;
	await page.setContent(document, options);
	const loaded = await page.evaluate(
		async (list) =>
			Promise.all(
				list.map(
					async ({ family, weight, style }) =>
						(await window.document.fonts.load(`${style} ${weight} 16px "${family}"`)).length,
				),
			),
		faces.map(({ family, weight, style }) => ({ family, weight, style })),
	);
	expect(loaded, "every pinned test font loads, with no system-font fallback").toEqual(
		faces.map(() => 1),
	);
}
