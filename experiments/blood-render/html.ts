import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import {
	loadCachedFontCss,
	renderMessageToHtml,
	renderModalToHtml,
	type RenderModal,
} from "../../packages/png/src/index.ts";
import type { Fixture } from "../../packages/fidelity/src/fixture.ts";
import { fixtureToRenderInput } from "../../packages/fidelity/src/toRender.ts";
import type { RenderMessage } from "../../packages/core/src/index.ts";

const ROOT = join(import.meta.dirname, "../..");
const ASSETS = join(ROOT, "fixtures/coverage/assets");
const NOTO = join(ROOT, "node_modules/@fontsource");

export type FontSet = "noto" | "cached";

/** Drawn in place of every image the engines would have to download or cannot both decode. */
const STAND_IN = "greenhouse.png";

const dataUrl = (bytes: Buffer, mime: string) => `data:${mime};base64,${bytes.toString("base64")}`;

function asset(name: string): string {
	const wanted = join(ASSETS, name);
	const path = extname(name) === ".png" && existsSync(wanted) ? wanted : join(ASSETS, STAND_IN);
	return dataUrl(readFileSync(path), "image/png");
}

/** The open fonts the visual baselines use, under the family names the markup asks for. */
export function notoFontCss(): string {
	const faces = [400, 500, 600, 700].flatMap((weight) =>
		["normal", "italic"].map((style) => ({
			family: "gg sans",
			weight,
			style,
			file: `noto-sans/files/noto-sans-latin-${weight}-${style}.woff2`,
		})),
	);
	faces.push({
		family: "gg mono",
		weight: 400,
		style: "normal",
		file: "noto-sans-mono/files/noto-sans-mono-latin-400-normal.woff2",
	});
	return faces
		.map(
			({ family, weight, style, file }) =>
				`@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};src:url(${dataUrl(readFileSync(join(NOTO, file)), "font/woff2")}) format("woff2")}`,
		)
		.join("\n");
}

/** Reads a modal, a single message, the first message of a group, or a wrapped fixture. */
async function readInput(path: string): Promise<RenderMessage | RenderModal> {
	const text = readFileSync(path, "utf8").replace(/"asset:([^"]+)"/g, (_, name: string) =>
		JSON.stringify(asset(name)),
	);
	const parsed = JSON.parse(text) as RenderMessage | RenderMessage[] | RenderModal | Fixture;
	if (Array.isArray(parsed)) return parsed[0]!;
	if (!("payload" in parsed)) return parsed;
	const input = await fixtureToRenderInput(parsed, { theme: "dark" });
	return input.kind === "modal" ? { modal: input.modal, theme: input.theme } : input.message;
}

/**
 * The document both engines draw: `core`'s own markup, with `asset:<file>` and remote image URLs
 * replaced by files from fixtures/coverage/assets, so neither engine touches the network.
 */
export async function payloadToHtml(payloadPath: string, fonts: FontSet): Promise<string> {
	const fontCss = fonts === "noto" ? notoFontCss() : await loadCachedFontCss();
	if (!fontCss) throw new Error("no cached fonts: run `previewcord fonts` or use --fonts noto");
	const fallback = process.env.BLOOD_SYMBOL_FONT;
	const symbols = fallback
		? `@font-face{font-family:"Preview symbols";font-style:normal;font-weight:400;src:url(${dataUrl(readFileSync(fallback), "font/woff2")}) format("woff2")}`
		: "";
	const input = await readInput(payloadPath);
	const html =
		"modal" in input
			? await renderModalToHtml(input, { fontCss: fontCss + symbols })
			: await renderMessageToHtml(input, { fontCss: fontCss + symbols });
	const page = fallback
		? html.replace(/ style="[^"]*"/g, (style) =>
				style.replace(
					/font-family:&quot;gg (?:sans|mono)&quot;,/g,
					"$& &quot;Preview symbols&quot;,",
				),
			)
		: html;
	return page.replace(/src="https?:\/\/[^"]*"/g, () => `src="${asset(STAND_IN)}"`);
}
