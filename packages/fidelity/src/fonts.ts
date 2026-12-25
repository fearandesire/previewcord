import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const WEIGHTS: [RegExp, number][] = [
	[/extra-?bold|heavy|black/i, 800],
	[/semi-?bold|demi/i, 600],
	[/bold/i, 700],
	[/medium/i, 500],
	[/light/i, 300],
];
const FORMATS: Record<string, string> = {
	".ttf": "truetype",
	".otf": "opentype",
	".woff": "woff",
	".woff2": "woff2",
};

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * @font-face CSS for the font files in `dir`, registered under `family`: those whose name starts
 * with the family (`ggsans-*` for "gg sans"), or every font when none does. Weight and style are
 * read from the file name (e.g. `ggsans-SemiboldItalic.ttf` → 600 italic). Scoring against the real
 * client should render with the client's font; it stays on the caller's machine and is never
 * committed (gg sans is proprietary).
 */
export async function fontCssFromDir(dir: string, family = "gg sans"): Promise<string> {
	const fonts = (await readdir(dir)).filter((f) => extname(f).toLowerCase() in FORMATS).sort();
	const named = fonts.filter((f) => plain(f).startsWith(plain(family)));
	const files = named.length ? named : fonts;
	if (files.length === 0) throw new Error(`no .ttf/.otf/.woff/.woff2 files in ${dir}`);
	const faces = await Promise.all(
		files.map(async (file) => {
			const weight = WEIGHTS.find(([re]) => re.test(file))?.[1] ?? 400;
			const style = /italic/i.test(file) ? "italic" : "normal";
			const format = FORMATS[extname(file).toLowerCase()] ?? "truetype";
			const data = (await readFile(join(dir, file))).toString("base64");
			return `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};src:url(data:font/${format === "truetype" ? "ttf" : format};base64,${data}) format("${format}")}`;
		}),
	);
	return faces.join("\n");
}
