/**
 * Compares ways to draw unicode emoji against the files Discord's web client serves right now:
 * fidelity (pixel mismatch), package weight, and cold start.
 *
 *   bun run emoji:measure                # 400 emoji, 10 cold starts per option
 *   bun run emoji:measure --sample 50 --runs 3
 */
import { brotliDecompressSync } from "node:zlib";
import { parseArgs } from "node:util";
import { TWEMOJI_BASE } from "@previewcord/core";
import { diffPngs } from "../packages/fidelity/src/diff.js";
import { closeBrowser, getBrowser } from "../packages/png/src/browser.js";

const { values: args } = parseArgs({
	options: {
		sample: { type: "string", default: "400" },
		runs: { type: "string", default: "10" },
		cold: { type: "string" },
	},
});

const PACK = new URL("../packages/png/assets/twemoji.json.br", import.meta.url);
const loadPack = async (): Promise<Record<string, string>> =>
	JSON.parse(brotliDecompressSync(await Bun.file(PACK).bytes()).toString("utf8"));
const print = (line: string) => process.stdout.write(`${line}\n`);

const toText = (name: string) =>
	String.fromCodePoint(...name.split("-").map((hex) => Number.parseInt(hex, 16)));
const img = (src: string) => `<img src="${src}">`;
const inline = (svg: string) =>
	img(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`);
/** Emoji presentation, sized so the glyph fills the same 22px box. */
const native = (name: string) => `<b>${toText(name)}${name.includes("-") ? "" : "\ufe0f"}</b>`;

/** 22px emoji at 2x, 20 per row, with no gaps: every pixel compared belongs to an emoji box. */
const page = (cells: string[]) => `<style>
	body { margin: 0; background: #1a1a1e; }
	#g { display: grid; grid-template-columns: repeat(20, 22px); grid-auto-rows: 22px; width: 440px; }
	img { width: 22px; height: 22px; display: block; }
	b { font: 18px/22px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji"; text-align: center; overflow: hidden; }
</style><div id="g">${cells.join("")}</div>`;

async function screenshot(cells: string[]): Promise<Buffer> {
	const browser = await getBrowser({});
	const tab = await browser.newPage({ deviceScaleFactor: 2 });
	await tab.setContent(page(cells));
	await tab.evaluate(() =>
		Promise.all(Array.from(document.images, (i) => i.decode().catch(() => undefined))),
	);
	const png = await tab.locator("#g").screenshot();
	await tab.close();
	return png;
}

const COLD_SET = [
	"1f389",
	"1f680",
	"1f44d",
	"1f525",
	"2705",
	"26a0",
	"1f3c6",
	"1f4c8",
	"2764",
	"1f6e0",
];

/** Child process: time from start to a finished PNG of ten emoji drawn one way. */
if (args.cold) {
	const start = performance.now();
	const cells =
		args.cold === "bundled"
			? await loadPack().then((pack) => COLD_SET.map((n) => inline(pack[n]!)))
			: COLD_SET.map((n) => (args.cold === "cdn" ? img(`${TWEMOJI_BASE}/${n}.svg`) : native(n)));
	await screenshot(cells);
	print(String(performance.now() - start));
	await closeBrowser();
	process.exit(0);
}

/** `1f600` → the client's current asset URL, read from its JavaScript. */
async function clientAssets(): Promise<Map<string, string>> {
	const get = async (path: string) => (await fetch(`https://discord.com${path}`)).text();
	const app = await get("/app");
	const chunk = async (name: string) => {
		const path = new RegExp(`/assets/${name}\\.[^"]+\\.js`).exec(app)?.[0];
		if (!path) throw new Error(`Discord's app page no longer lists a ${name} chunk`);
		return get(path);
	};
	const [web, emoji] = await Promise.all([chunk("web"), chunk("vnd-emoji")]);
	const urls = new Map(
		Array.from(emoji.matchAll(/(\d+)\(e\)\{e\.exports="(\/assets\/[^"]+\.svg)"/g), (m) => [
			m[1],
			m[2],
		]),
	);
	const assets = new Map<string, string>();
	for (const [, name = "", id] of web.matchAll(/"\.\/([0-9a-f]+(?:-[0-9a-f]+)*)\.svg":"(\d+)"/g)) {
		const url = urls.get(id);
		if (url) assets.set(name, `https://discord.com${url}`);
	}
	return assets;
}

const pack = await loadPack();
const assets = await clientAssets();
const names = [...assets.keys()].sort();
const step = Math.max(1, Math.floor(names.length / Number(args.sample)));
const sample = names.filter((_, i) => i % step === 0).slice(0, Number(args.sample));
const client: string[] = [];
for (let i = 0; i < sample.length; i += 8) {
	client.push(
		...(await Promise.all(
			sample.slice(i, i + 8).map(async (n) => (await fetch(assets.get(n)!)).text()),
		)),
	);
}

const identical = sample.filter((n, i) => pack[n]?.trim() === client[i]!.trim()).length;
const missing = names.filter((n) => !pack[n]).length;
print(`client emoji: ${names.length}, missing from the bundle: ${missing}`);
print(`sampled files identical to the client: ${identical}/${sample.length}`);

const reference = await screenshot(client.map(inline));
for (const [label, cells] of [
	["bundled Twemoji", sample.map((n) => inline(pack[n] ?? ""))],
	["native font", sample.map(native)],
] as const) {
	print(
		`${label}: ${(diffPngs(await screenshot(cells), reference).mismatch * 100).toFixed(1)}% of pixels differ`,
	);
}
await closeBrowser();
print(`bundle: ${Bun.file(PACK).size} bytes`);

const options = ["native", "bundled", "cdn"];
const times = new Map<string, number[]>(options.map((o) => [o, []]));
for (let run = 0; run < Number(args.runs); run++) {
	for (const option of options) {
		const out = await Bun.$`bun ${import.meta.path} --cold ${option}`.text();
		times.get(option)!.push(Number(out));
	}
}
for (const [option, ms] of times) {
	const sorted = ms.sort((a, b) => a - b);
	const median = sorted[Math.floor(sorted.length / 2)]!;
	print(
		`cold start, ${option}: median ${median.toFixed(0)} ms (${sorted[0]!.toFixed(0)}-${sorted.at(-1)!.toFixed(0)})`,
	);
}
