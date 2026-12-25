/**
 * Rebuilds the preview gallery and the README animation from the fixtures. Needs ffmpeg.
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
import { type LoadedFixture, loadAll, REPO_ROOT } from "../packages/fidelity/src/fixture.js";
import { renderInputToPng } from "../packages/fidelity/src/render.js";
import { fixtureToRenderInput } from "../packages/fidelity/src/toRender.js";

const OUT = join(REPO_ROOT, "docs/previews");
const HERO = join(REPO_ROOT, "docs/gallery/hero.gif");
/** Wide enough that a single attachment is not cropped. */
const WIDTH = 680;
const SCALE = 1.25;
const PADDING = 16;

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

const encode = (png: PNG) => PNG.sync.write(png, { deflateLevel: 9, colorType: 2 });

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
	const shots: PNG[] = [];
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
			shots.push(PNG.sync.read(await readFile(out)));
		} else {
			const fixture = fixtures.find((f) => f.id === source);
			if (!fixture) throw new Error(`no fixture ${source}`);
			const png = await renderFixture(standardEmoji(fixture), SCALE);
			shots.push(trim(PNG.sync.read(png), PADDING));
		}
	}
	const margin = 24;
	const width = Math.max(...shots.map((s) => s.width)) + margin * 2;
	const height = Math.max(...shots.map((s) => s.height)) + margin * 2;
	const background = shots[0]!.data.subarray(0, 4);
	const frames = shots.map((shot) => {
		const canvas = new PNG({ width, height });
		canvas.data.fill(background);
		PNG.bitblt(
			shot,
			canvas,
			0,
			0,
			shot.width,
			shot.height,
			Math.floor((width - shot.width) / 2),
			Math.floor((height - shot.height) / 2),
		);
		return canvas;
	});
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
		for (let step = 1; step <= FADE_STEPS; step++) {
			const t = step / (FADE_STEPS + 1);
			const mix = new PNG({ width, height });
			for (let p = 0; p < mix.data.length; p++)
				mix.data[p] = Math.round(frame.data[p]! * (1 - t) + next.data[p]! * t);
			await add(mix, FADE_STEP);
		}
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
	await rm(tmp, { recursive: true, force: true });
	console.log("hero", width, height, (await stat(HERO)).size);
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
