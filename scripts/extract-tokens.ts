/**
 * Re-extracts Discord's design tokens from the public web client CSS.
 *
 *   bun run tokens:extract                 # fetch discord.com/app, write outputs
 *   bun run tokens:extract --css-dir DIR   # use previously downloaded *.css files
 *   bun run tokens:extract --check         # exit 1 if outputs would change
 *
 * Chromium resolves every value (var() chains, hsl(), color-mix()) with the
 * client's own theme classes on <html>, so the output is what the client paints.
 *
 * Discord's CSS is never committed. To keep a copy, download the files into the
 * git-ignored .discord-css/ folder and pass it with --css-dir. Each run also leaves
 * the client's component rules in .discord-css/reference/ for reading.
 */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { chromium } from "playwright";

const ROOT = resolve(import.meta.dir, "..");
const TOKENS_OUT = join(ROOT, "packages/core/src/tokens/discord.generated.ts");
const COMPONENT_CSS_OUT = join(ROOT, ".discord-css/reference/components.css");
const THEMES = ["dark", "light", "ash", "onyx"] as const;
/**
 * <html> classes the client sets for each theme. The web client maps its four themes to CSS
 * suffixes {ASH: "dark", DARK: "darker", ONYX: "midnight", LIGHT: "light"}: Dark layers
 * `.theme-darker` over `.theme-dark`, Onyx layers `.theme-midnight` over `.theme-dark`, Ash is
 * `.theme-dark` alone, and Light is `.theme-light`.
 */
const THEME_CLASSES: Record<(typeof THEMES)[number], string> = {
	dark: "theme-dark theme-darker visual-refresh",
	light: "theme-light visual-refresh",
	ash: "theme-dark visual-refresh",
	onyx: "theme-dark theme-midnight visual-refresh",
};

/** Token families a message, embed, component or modal can paint with. */
const TOKEN_FAMILIES = [
	"ansi-",
	"background-",
	"border-",
	"button-",
	"card-",
	"chat-",
	"checkbox-",
	"control-",
	"embed-",
	"font-",
	"icon-",
	"input-",
	"interactive-",
	"link-",
	"mention-",
	"message-",
	"modal-",
	"polls-",
	"radio-",
	"radius-",
	"reaction-",
	"redesign-button-",
	"shadow-",
	"space-",
	"spoiler-",
	"status-",
	"switch-",
	"text-",
	"textbox-",
];
const TOKEN_EXCLUDE =
	/(-hsl$|-filter$|^background-tile-|^background-voice-|^border-voice-|^text-voice-|^icon-voice-|^font-(clan|nitro|display-marketing)|^chat-resize-)/;

/**
 * Discord ships CSS modules as `.<name>_<6-char module hash>`. A module whose
 * classes include one of these signatures describes something previewcord
 * renders; all of its rules are copied for reference. Names are stable across
 * builds, hashes are not.
 */
const COMPONENT_SIGNATURES = [
	"embedFull", // embeds
	"executedCommand", // message chrome: header, reply, interaction header, edited
	"botTagRegular", // APP / BOT tag
	"lookFilled", // buttons
	"blockquoteContainer", // markdown blocks
	"codeBlockText", // code blocks, inline code, spoilers
	"spoilerContent", // spoilered media
	"mosaicItem", // attachment mosaics
	"filenameLinkWrapper", // file attachments
	"pollContainer", // polls
	"reactionCount", // reactions
	"textInputWrapper", // modal text inputs
	"checkboxIndicator", // checkboxes
	"outerRadioBase", // radio groups
];

async function loadCss(cssDir: string | undefined): Promise<{ css: string; source: string }> {
	if (cssDir) {
		const files = (await readdir(cssDir)).filter((f) => f.endsWith(".css")).sort();
		const parts = await Promise.all(files.map((f) => readFile(join(cssDir, f), "utf8")));
		return { css: parts.join("\n"), source: `${files.length} files from ${cssDir}` };
	}
	const base = process.env.DISCORD_WEB_ORIGIN ?? "https://discord.com";
	const headers = {
		"user-agent":
			"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
	};
	const html = await (await fetch(`${base}/app`, { headers })).text();
	const linked = html.match(/\/assets\/[\w.-]+\.css/g) ?? [];
	// Most component CSS is lazy-loaded: read the webpack runtime's chunk -> CSS map.
	const runtime = html.match(/\/assets\/web\.[\w]+\.js/)?.[0];
	const lazy: string[] = [];
	if (runtime) {
		const js = await (await fetch(`${base}${runtime}`, { headers })).text();
		for (const m of js.matchAll(/(\d+)===e\)return""\+e\+"\.([0-9a-f]{16})\.css"/g))
			lazy.push(`/assets/${m[1]}.${m[2]}.css`);
	}
	const hrefs = [...new Set([...linked, ...lazy])].sort();
	if (hrefs.length === 0) throw new Error(`No stylesheet links found in ${base}/app`);
	const parts: string[] = [];
	for (let i = 0; i < hrefs.length; i += 32) {
		const batch = hrefs.slice(i, i + 32);
		parts.push(
			...(await Promise.all(
				batch.map(async (href) => {
					const res = await fetch(`${base}${href}`, { headers });
					if (!res.ok) throw new Error(`${res.status} fetching ${href}`);
					return res.text();
				}),
			)),
		);
	}
	const build = runtime ? ` (runtime ${runtime.slice("/assets/".length)})` : "";
	return { css: parts.join("\n"), source: `${hrefs.length} stylesheets from ${base}/app${build}` };
}

type Extracted = {
	tokens: Record<(typeof THEMES)[number], Record<string, string>>;
	componentCss: string;
};

async function extract(css: string): Promise<Extracted> {
	const browser = await chromium.launch(
		process.env.PLAYWRIGHT_EXECUTABLE_PATH
			? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
			: {},
	);
	try {
		const page = await browser.newPage();
		await page.route("**/*", (route) => route.abort());
		await page.setContent("<!doctype html><html><head></head><body></body></html>");
		await page.addStyleTag({ content: css });
		return await page.evaluate(
			({ themes, themeClasses, families, exclude, signatures }) => {
				const excludeRe = new RegExp(exclude);
				const names = new Set<string>();
				const componentRules: { sel: string; text: string }[] = [];
				const classRe = /\.([A-Za-z][\w-]*?)_([\w-]{6})(?![\w-])/g;
				const signatureModules = new Set<string>();
				const visit = (rules: CSSRuleList) => {
					for (const rule of Array.from(rules)) {
						if (rule instanceof CSSStyleRule) {
							const sel = rule.selectorText;
							if (/^(:root|\.theme-(dark|darker|light|midnight))$/.test(sel)) {
								for (const prop of Array.from(rule.style)) {
									const name = prop.slice(2);
									if (
										prop.startsWith("--") &&
										families.some((f) => name.startsWith(f)) &&
										!excludeRe.test(name)
									)
										names.add(name);
								}
							}
							for (const m of sel.matchAll(classRe))
								if (signatures.includes(m[1] ?? "")) signatureModules.add(m[2] ?? "");
							if (!/high-contrast|custom-theme|forced-colors|a11y-/.test(sel))
								componentRules.push({ sel, text: rule.cssText });
						}
						if ("cssRules" in rule && !(rule instanceof CSSStyleRule))
							visit((rule as CSSGroupingRule).cssRules);
						else if (rule instanceof CSSStyleRule && rule.cssRules.length) visit(rule.cssRules);
					}
				};
				for (const sheet of Array.from(document.styleSheets)) visit(sheet.cssRules);
				const componentCss = componentRules
					.filter(({ sel }) => {
						const hashes = Array.from(sel.matchAll(classRe), (m) => m[2] ?? "");
						return hashes.length > 0 && hashes.every((h) => signatureModules.has(h));
					})
					.map(({ text }) => text);

				const probe = document.createElement("div");
				document.body.append(probe);
				// Chromium serializes color-mix(in oklab, ...) results as oklab(); convert to sRGB.
				const oklabToSrgb = (L: number, a: number, b: number) => {
					const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
					const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
					const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
					const lin = [
						4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
						-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
						-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
					];
					return lin.map((c) => {
						const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
						return Math.round(Math.min(1, Math.max(0, v)) * 255);
					});
				};
				const toHex = (color: string) => {
					let rgb: number[];
					let alpha: number;
					const srgb = color.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
					const oklab = color.match(/^oklab\(([-\d.e]+) ([-\d.e]+) ([-\d.e]+)(?: \/ ([\d.]+))?\)$/);
					if (srgb) {
						rgb = [Number(srgb[1]), Number(srgb[2]), Number(srgb[3])];
						alpha = srgb[4] === undefined ? 1 : Number(srgb[4]);
					} else if (oklab) {
						rgb = oklabToSrgb(Number(oklab[1]), Number(oklab[2]), Number(oklab[3]));
						alpha = oklab[4] === undefined ? 1 : Number(oklab[4]);
					} else return color;
					alpha = Math.round(alpha * 1000) / 1000;
					if (alpha === 1) return `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
					return `rgb(${rgb.join(" ")} / ${alpha})`;
				};
				const tokens: Record<string, Record<string, string>> = {};
				for (const theme of themes) {
					document.documentElement.className = themeClasses[theme] ?? "";
					const root = getComputedStyle(document.documentElement);
					const out: Record<string, string> = {};
					for (const name of [...names].sort()) {
						const raw = root.getPropertyValue(`--${name}`).trim();
						if (!raw) continue;
						if (
							CSS.supports("color", raw) &&
							!/^(inherit|initial|unset|currentcolor)$/i.test(raw)
						) {
							probe.style.color = "";
							probe.style.color = raw;
							out[name] = toHex(getComputedStyle(probe).color);
						} else {
							out[name] = raw.replace(/\s+/g, " ");
						}
					}
					tokens[theme] = out;
				}
				return {
					tokens: tokens as Extracted["tokens"],
					componentCss: [...new Set(componentCss)].join("\n"),
				};
			},
			{
				themes: [...THEMES],
				themeClasses: THEME_CLASSES,
				families: TOKEN_FAMILIES,
				exclude: TOKEN_EXCLUDE.source,
				signatures: COMPONENT_SIGNATURES,
			},
		);
	} finally {
		await browser.close();
	}
}

function renderTokensModule(tokens: Extracted["tokens"], source: string): string {
	const names = [...new Set(THEMES.flatMap((t) => Object.keys(tokens[t])))].sort();
	const record = (theme: (typeof THEMES)[number]) =>
		names
			.map((n) => `\t\t${JSON.stringify(n)}: ${JSON.stringify(tokens[theme][n] ?? "")},`)
			.join("\n");
	return `// Generated by scripts/extract-tokens.ts from Discord's public web client CSS.
// Do not edit by hand: run \`bun run tokens:extract\`.
// Source: ${source}

export type DiscordTokenName =
${names.map((n) => `\t| ${JSON.stringify(n)}`).join("\n")};

export const discordThemes = [${THEMES.map((t) => JSON.stringify(t)).join(", ")}] as const;

export type DiscordThemeName = (typeof discordThemes)[number];

export type DiscordTokenSet = Readonly<Record<DiscordTokenName, string>>;

export const discordTokens: Readonly<Record<DiscordThemeName, DiscordTokenSet>> = {
${THEMES.map((theme) => `\t${theme}: {\n${record(theme)}\n\t},`).join("\n")}
};

export function getDiscordTokens(theme: DiscordThemeName): DiscordTokenSet {
	return discordTokens[theme];
}
`;
}

async function main() {
	const args = process.argv.slice(2);
	const cssDirIndex = args.indexOf("--css-dir");
	const cssDir = cssDirIndex >= 0 ? args[cssDirIndex + 1] : undefined;
	const check = args.includes("--check");

	const { css, source } = await loadCss(cssDir);
	const { tokens, componentCss } = await extract(css);
	await mkdir(dirname(COMPONENT_CSS_OUT), { recursive: true });
	await writeFile(COMPONENT_CSS_OUT, componentCss.replace(/\}\s*/g, "}\n"));
	const outputs: [string, string][] = [
		[TOKENS_OUT, renderTokensModule(tokens, source.replace(/ from \/.*$/, " (local)"))],
	];
	// Format through oxfmt so the committed files are byte-stable under `--check`.
	const scratch = await mkdtemp(join(tmpdir(), "discord-tokens-"));
	let changed = false;
	for (const [i, [path, content]] of outputs.entries()) {
		const tmp = join(scratch, `${i}-${basename(path)}`);
		await writeFile(tmp, content);
		const fmt = Bun.spawnSync(["bunx", "oxfmt", tmp], { cwd: ROOT });
		if (fmt.exitCode !== 0) throw new Error(`oxfmt failed: ${fmt.stderr.toString()}`);
		const formatted = await readFile(tmp, "utf8");
		const previous = await readFile(path, "utf8").catch(() => "");
		if (previous === formatted) continue;
		changed = true;
		if (!check) {
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, formatted);
		}
		process.stdout.write(`${check ? "would update" : "wrote"} ${relative(ROOT, path)}\n`);
	}
	await rm(scratch, { recursive: true, force: true });
	process.stdout.write(
		`${Object.keys(tokens.dark).length} tokens per theme across ${THEMES.length} themes, ${componentCss.split("\n").length} component rules\n`,
	);
	if (check && changed) process.exit(1);
}

await main();
