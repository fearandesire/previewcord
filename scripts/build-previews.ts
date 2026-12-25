/**
 * Rebuilds the preview gallery, the README animation and its reduced-motion still from the fixtures. Needs ffmpeg.
 *   bun --conditions=@previewcord/source scripts/build-previews.ts [hero|<group>...]
 * With no names it builds everything; a group is one of the page names in docs/previews.
 */
/* eslint-disable no-console -- prints progress */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { PNG } from "pngjs";
import { closeBrowser } from "@previewcord/png";
import { getBrowser } from "../packages/png/src/browser.js";
import { type LoadedFixture, loadAll, REPO_ROOT } from "../packages/fidelity/src/fixture.js";
import { renderInputToPng } from "../packages/fidelity/src/render.js";
import { fixtureToRenderInput } from "../packages/fidelity/src/toRender.js";

const OUT = join(REPO_ROOT, "docs/previews");
const HERO = join(REPO_ROOT, "docs/gallery/hero.gif");
const HERO_PNG = join(REPO_ROOT, "docs/gallery/hero.png");
/** Wide enough that a single attachment is not cropped. */
const WIDTH = 680;
const SCALE = 1.25;
const PADDING = 16;
/** The README floats the hero beside the intro text, so the canvas is 16:9 and each preview sits on a rounded dark panel. */
const HERO_WIDTH = 850;
const HERO_HEIGHT = 478;
const HERO_MARGIN = 8;
const HERO_PANEL_PADDING = 12;
const HERO_PANEL_RADIUS = 12;
const HERO_PNG_SCALE = 2;
/** Renders differ by a level or two at the edges; treat those as background. */
const BACKGROUND_TOLERANCE = 2;

const GROUPS = [
	{ id: "messages", name: "Messages", areas: ["message-chrome", "attachments", "polls"] },
	{ id: "embeds", name: "Embeds", areas: ["embeds"] },
	{ id: "buttons-and-menus", name: "Buttons and menus", areas: ["components-v1"] },
	{ id: "components-v2", name: "Components V2", areas: ["components-v2"] },
	{ id: "modals", name: "Modals", areas: ["modals"] },
	{ id: "markdown", name: "Markdown", areas: ["markdown"] },
	{ id: "whole-bots", name: "Whole bots", areas: ["corpus"] },
];

/** Rows left out: they need a real server or client, or show nothing worth a picture. */
function skipReason(f: LoadedFixture): string | undefined {
	if (f.capture?.waitForEmbeds) return "Discord builds the link preview";
	if (f.capture?.target) return "Discord posts the result message";
	if (/\{\{(ANIMATED_)?EMOJI_ID\}\}/.test(JSON.stringify([f.payload, f.setup])))
		return "needs a custom emoji from a real server";
	if (f.id === "attachment-video") return "the video has no visible first frame";
	if (f.id === "embed-limits") return "a wall of filler text";
	return undefined;
}

/** The animation has no server to take custom emoji from, so it draws standard ones instead. */
function standardEmoji<T>(value: T): T {
	return JSON.parse(JSON.stringify(value), (key, v) => {
		if (key !== "emoji" || !String(v?.id).startsWith("{{")) return v;
		return { name: v.id === "{{EMOJI_ID}}" ? "🔀" : "🔁" };
	}) as T;
}

/** Screens about several people, which the one capture placeholder would draw as the same one. */
const CAST: Record<string, string[]> = {
	"event-signup": ["mira", "jun", "sol", "ada"],
	"moderation-case": ["jun", "mira"],
	"tic-tac-toe": ["mira", "jun"],
};
const castId = (i: number) => String(900000000000000001n + BigInt(i));

/** The fixtures carry capture placeholders; the pictures show ordinary names instead. */
function presentable(f: LoadedFixture): LoadedFixture {
	let seat = 0;
	let payload = JSON.stringify(f.payload).replaceAll("</fixture:", "</preview:");
	if (CAST[f.id]) payload = payload.replace(/\{\{USER_ID\}\}/g, () => castId(seat++));
	return { ...f, payload: JSON.parse(payload) as LoadedFixture["payload"] };
}

async function renderFixture(f: LoadedFixture, scale: number): Promise<Buffer> {
	const input = await fixtureToRenderInput(presentable(f), { theme: "dark", width: WIDTH });
	if (input.kind === "message") {
		const { message } = input;
		if (message.author) message.author = { ...message.author, name: "Preview Bot" };
		// The corpus draws this member as mira, so mentions and replies use that name too.
		const member = { name: "mira" };
		for (const id of Object.keys(message.mentions?.users ?? {}))
			message.mentions!.users![id] = member.name;
		for (const [i, name] of (CAST[f.id] ?? []).entries())
			message.mentions!.users![castId(i)] = name;
		if (message.referenced_message) message.referenced_message.author = member;
		if (message.interaction) message.interaction = { name: "preview", user: member };
		for (const sku of Object.values(message.preview?.skus ?? {})) sku.name = "Supporter Plus";
	}
	return renderInputToPng(input, { deviceScaleFactor: scale, viewportWidth: WIDTH + 64 });
}

function crop(png: PNG, width: number, height: number, x = 0, y = 0): PNG {
	const out = new PNG({ width, height });
	PNG.bitblt(png, out, x, y, width, height, 0, 0);
	return out;
}

/** Cuts the empty background on the right and bottom, keeping a margin. */
function trim(png: PNG, padding: number): PNG {
	const bg = png.data.subarray(0, 4);
	let right = 0;
	let bottom = 0;
	for (let y = 0; y < png.height; y++)
		for (let x = 0; x < png.width; x++) {
			const i = (y * png.width + x) * 4;
			if (png.data.compare(bg, 0, 4, i, i + 4) === 0) continue;
			right = Math.max(right, x);
			bottom = Math.max(bottom, y);
		}
	return crop(
		png,
		Math.min(png.width, right + 1 + padding),
		Math.min(png.height, bottom + 1 + padding),
	);
}

function matchesBackground(data: Buffer, index: number, background: Buffer): boolean {
	for (let c = 0; c < 4; c++)
		if (Math.abs(data[index + c]! - background[c]!) > BACKGROUND_TOLERANCE) return false;
	return true;
}

/** Crops a render to its content on all four sides, keeping a margin of the page background. */
function trimAll(png: PNG, padding: number, background: Buffer): PNG {
	let left = png.width;
	let top = png.height;
	let right = -1;
	let bottom = -1;
	for (let y = 0; y < png.height; y++)
		for (let x = 0; x < png.width; x++) {
			const i = (y * png.width + x) * 4;
			if (matchesBackground(png.data, i, background)) continue;
			left = Math.min(left, x);
			top = Math.min(top, y);
			right = Math.max(right, x);
			bottom = Math.max(bottom, y);
		}
	if (right < 0) return png;
	const x = Math.max(0, left - padding);
	const y = Math.max(0, top - padding);
	return crop(
		png,
		Math.min(png.width, right + 1 + padding) - x,
		Math.min(png.height, bottom + 1 + padding) - y,
		x,
		y,
	);
}

/** Makes the page background transparent, keeping background-colored pixels inside the preview opaque. */
function keyBackground(png: PNG, background: Buffer): PNG {
	const { width, height, data } = png;
	const seen = new Uint8Array(width * height);
	const queue: number[] = [];
	const visit = (x: number, y: number) => {
		const index = y * width + x;
		if (seen[index] || !matchesBackground(data, index * 4, background)) return;
		seen[index] = 1;
		queue.push(index);
	};
	for (let x = 0; x < width; x++) {
		visit(x, 0);
		visit(x, height - 1);
	}
	for (let y = 0; y < height; y++) {
		visit(0, y);
		visit(width - 1, y);
	}
	for (let head = 0; head < queue.length; head++) {
		const index = queue[head]!;
		const x = index % width;
		const y = (index - x) / width;
		data[index * 4 + 3] = 0;
		if (x > 0) visit(x - 1, y);
		if (x + 1 < width) visit(x + 1, y);
		if (y > 0) visit(x, y - 1);
		if (y + 1 < height) visit(x, y + 1);
	}
	return png;
}

/** Draws each preview centered on a rounded dark panel, scaled to fit the canvas, on transparency. */
async function composeHero(
	shots: PNG[],
	canvasWidth: number,
	canvasHeight: number,
	canvasMargin: number,
	panelPadding: number,
	panelRadius: number,
	panelFill: string,
): Promise<PNG[]> {
	const browser = await getBrowser();
	const page = await browser.newPage();
	try {
		const sources = shots.map(
			(shot) =>
				`data:image/png;base64,${PNG.sync.write(shot, { colorType: 6 }).toString("base64")}`,
		);
		const frames = await page.evaluate(
			async ({ urls, width, height, margin, padding, radius, panelColor }) => {
				const images = await Promise.all(
					urls.map(async (url) => {
						const image = new Image();
						image.src = url;
						await image.decode();
						return image;
					}),
				);
				const canvas = document.createElement("canvas");
				canvas.width = width;
				canvas.height = height;
				const context = canvas.getContext("2d")!;
				context.imageSmoothingQuality = "high";
				const out: string[] = [];
				for (const image of images) {
					context.clearRect(0, 0, width, height);
					const scale = Math.min(
						(width - margin * 2 - padding * 2) / image.naturalWidth,
						(height - margin * 2 - padding * 2) / image.naturalHeight,
					);
					const w = image.naturalWidth * scale;
					const h = image.naturalHeight * scale;
					const x = (width - w) / 2;
					const y = (height - h) / 2;
					context.fillStyle = panelColor;
					context.beginPath();
					context.roundRect(x - padding, y - padding, w + padding * 2, h + padding * 2, radius);
					context.fill();
					context.drawImage(image, x, y, w, h);
					out.push(canvas.toDataURL("image/png"));
				}
				return out;
			},
			{
				urls: sources,
				width: canvasWidth,
				height: canvasHeight,
				margin: canvasMargin,
				padding: panelPadding,
				radius: panelRadius,
				panelColor: panelFill,
			},
		);
		return frames.map((url) =>
			PNG.sync.read(Buffer.from(url.slice(url.indexOf(",") + 1), "base64")),
		);
	} finally {
		await page.close();
	}
}

/** Blends two transparent frames without darkening the edges. */
function crossfade(a: PNG, b: PNG, t: number): PNG {
	const out = new PNG({ width: a.width, height: a.height });
	for (let i = 0; i < a.data.length; i += 4) {
		const alphaA = a.data[i + 3]! / 255;
		const alphaB = b.data[i + 3]! / 255;
		const alpha = alphaA * (1 - t) + alphaB * t;
		for (let c = 0; c < 3; c++) {
			const premultiplied = a.data[i + c]! * alphaA * (1 - t) + b.data[i + c]! * alphaB * t;
			out.data[i + c] = alpha > 0 ? Math.round(premultiplied / alpha) : 0;
		}
		out.data[i + 3] = Math.round(alpha * 255);
	}
	return out;
}

const encode = (png: PNG) => PNG.sync.write(png, { deflateLevel: 9, colorType: 6 });

/** ffmpeg compresses lossless PNG tighter than pngjs, which keeps the gallery small. */
function writeImage(png: PNG, path: string) {
	execFileSync(
		"ffmpeg",
		[
			"-v",
			"error",
			"-y",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgba",
			"-s",
			`${png.width}x${png.height}`,
			"-i",
			"-",
			"-pix_fmt",
			"rgb24",
			"-pred",
			"mixed",
			"-compression_level",
			"9",
			path,
		],
		{ input: png.data },
	);
}

async function gallery(wanted: string[]) {
	const fixtures = await loadAll();
	const index: string[] = [];
	let total = 0;
	let bytes = 0;
	for (const group of GROUPS) {
		const rows = fixtures
			.filter((f) => group.areas.includes(f.area) && !skipReason(f))
			.sort((a, b) => a.id.localeCompare(b.id));
		if (!wanted.includes(group.id)) continue;
		const dir = join(OUT, "images", group.id);
		await rm(dir, { recursive: true, force: true });
		await mkdir(dir, { recursive: true });
		const sections: string[] = [];
		const seen = new Set<string>();
		for (const f of rows) {
			const image = trim(PNG.sync.read(await renderFixture(f, SCALE)), Math.round(PADDING * SCALE));
			const file = join(dir, `${f.id}.png`);
			const pixels = `${image.width}:${image.data.toString("base64")}`;
			if (seen.has(pixels)) continue;
			seen.add(pixels);
			writeImage(image, file);
			bytes += (await stat(file)).size;
			const width = Math.round(image.width / SCALE);
			const json = relative(OUT, join(REPO_ROOT, f.path));
			sections.push(
				`## ${f.title}\n\n[JSON](${json})\n\n<img src="images/${group.id}/${f.id}.png" width="${width}" alt="${f.title.replaceAll('"', "&quot;")}">\n`,
			);
		}
		await writeFile(
			join(OUT, `${group.id}.md`),
			`# ${group.name}\n\n[All previews](README.md)\n\n${sections.join("\n")}`,
		);
		console.log(group.id, seen.size);
	}
	for (const group of GROUPS) {
		const count = (await readdir(join(OUT, "images", group.id)).catch(() => [])).length;
		index.push(`| [${group.name}](${group.id}.md) | ${count} |`);
		total += count;
	}
	await writeFile(
		join(OUT, "README.md"),
		`<!-- Generated by scripts/build-previews.ts. Do not edit by hand. -->

# Every preview

${total} messages, modals and bot screens, each drawn by previewcord from the JSON beside it. They show what the tool draws, not screenshots of Discord.

| Kind | Previews |
| ---- | -------- |
${index.join("\n")}

[Browse the image files](images)
`,
	);
	console.log("previews", total, "bytes written", bytes);
}

const HERO_FRAMES = [
	"docs/gallery/hero.json",
	"v2-shop",
	"docs/gallery/overflow-menu.json",
	"docs/gallery/collapsible.json",
	"docs/gallery/bug-modal.json",
	"native-poll",
	"v2-music-player",
	"ticket-opened",
];
const HOLD = 2.2;
const FADE_STEPS = 4;
const FADE_STEP = 0.07;

async function hero() {
	const fixtures = await loadAll();
	const tmp = await mkdtemp(join(tmpdir(), "previews-"));
	const raw: PNG[] = [];
	for (const source of HERO_FRAMES) {
		if (source.endsWith(".json")) {
			const out = join(tmp, `${basename(source, ".json")}.png`);
			execFileSync(process.execPath, [
				"--conditions=@previewcord/source",
				join(REPO_ROOT, "packages/cli/src/cli.ts"),
				"render",
				join(REPO_ROOT, source),
				"--scale",
				String(SCALE),
				"-o",
				out,
			]);
			raw.push(PNG.sync.read(await readFile(out)));
		} else {
			const fixture = fixtures.find((f) => f.id === source);
			if (!fixture) throw new Error(`no fixture ${source}`);
			const png = await renderFixture(standardEmoji(fixture), SCALE);
			raw.push(PNG.sync.read(png));
		}
	}
	const background = Buffer.from(raw[0]!.data.subarray(0, 4));
	const panelColor = `rgb(${background[0]}, ${background[1]}, ${background[2]})`;
	const shots = raw.map((png) => keyBackground(trimAll(png, 0, background), background));
	const frames = await composeHero(
		shots,
		HERO_WIDTH,
		HERO_HEIGHT,
		HERO_MARGIN,
		HERO_PANEL_PADDING,
		HERO_PANEL_RADIUS,
		panelColor,
	);
	const list: string[] = [];
	let n = 0;
	const add = async (png: PNG, seconds: number) => {
		const name = `${String(n++).padStart(3, "0")}.png`;
		await writeFile(join(tmp, name), encode(png));
		list.push(`file '${name}'\nduration ${seconds}`);
	};
	for (const [i, frame] of frames.entries()) {
		await add(frame, HOLD);
		const next = frames[(i + 1) % frames.length]!;
		for (let step = 1; step <= FADE_STEPS; step++)
			await add(crossfade(frame, next, step / (FADE_STEPS + 1)), FADE_STEP);
	}
	await writeFile(join(tmp, "list.txt"), `${list.join("\n")}\n`);
	execFileSync("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-f",
		"concat",
		"-i",
		join(tmp, "list.txt"),
		"-filter_complex",
		"split[a][b];[a]palettegen=stats_mode=single[p];[b][p]paletteuse=new=1:dither=none",
		"-fps_mode",
		"passthrough",
		"-loop",
		"0",
		HERO,
	]);
	const stillOut = join(tmp, "hero-still.png");
	execFileSync(process.execPath, [
		"--conditions=@previewcord/source",
		join(REPO_ROOT, "packages/cli/src/cli.ts"),
		"render",
		join(REPO_ROOT, HERO_FRAMES[0]!),
		"--scale",
		String(SCALE * HERO_PNG_SCALE),
		"-o",
		stillOut,
	]);
	const stillShot = keyBackground(
		trimAll(PNG.sync.read(await readFile(stillOut)), 0, background),
		background,
	);
	const [still] = await composeHero(
		[stillShot],
		HERO_WIDTH * HERO_PNG_SCALE,
		HERO_HEIGHT * HERO_PNG_SCALE,
		HERO_MARGIN * HERO_PNG_SCALE,
		HERO_PANEL_PADDING * HERO_PNG_SCALE,
		HERO_PANEL_RADIUS * HERO_PNG_SCALE,
		panelColor,
	);
	await writeFile(HERO_PNG, encode(still!));
	await rm(tmp, { recursive: true, force: true });
	console.log(
		"hero",
		HERO_WIDTH,
		HERO_HEIGHT,
		(await stat(HERO)).size,
		"still",
		still!.width,
		still!.height,
		(await stat(HERO_PNG)).size,
	);
}

const names = process.argv.slice(2);
const all = ["hero", ...GROUPS.map((g) => g.id)];
for (const name of names) if (!all.includes(name)) throw new Error(`Unknown name ${name}`);
const wanted = names.length ? names : all;
if (wanted.some((n) => n !== "hero")) {
	await gallery(wanted);
	execFileSync("bunx", ["oxfmt", OUT], { cwd: REPO_ROOT });
}
if (wanted.includes("hero")) await hero();
await closeBrowser();
