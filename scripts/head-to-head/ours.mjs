/**
 * Draws the inputs theirs.mts loaded with the built previewcord package.
 *
 *   node ours.mjs all <previewcord dist/index.js> <out> <theme>
 *   node ours.mjs time <previewcord dist/index.js> <out> <theme> <fixture> <warmRuns>
 */
/* eslint-disable no-console -- script output is the interface */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [mode, entry, out, theme, fixture, warmRuns] = process.argv.slice(2);
const { render, closeBrowser } = await import(pathToFileURL(entry).href);

/** discord-ui-mcp's default avatar for an author id, passed in so both draw the same one. */
const avatar = (id) =>
	`https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`;

function payload(input) {
	const { context } = input;
	if (input.kind === "modal") {
		const { name, id } = input.application;
		return { body: { ...input.modal, application: { name, icon: avatar(id) } } };
	}
	const names = (map = {}) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v.name]));
	const person = ({ name, id, bot, color }) => ({
		name,
		avatar: avatar(id),
		...(bot !== undefined && { bot }),
		...(color !== undefined && { color }),
	});
	const files = Object.entries(context.attachments ?? {}).map(([name, url]) => ({
		name,
		data: Buffer.from(url.slice(url.indexOf(",") + 1), "base64"),
	}));
	return {
		files,
		body: {
			...input.message,
			author: person(input.author),
			timestamp: input.timestamp,
			now: input.now,
			timeZone: "UTC",
			mentions: {
				users: names(context.users),
				channels: names(context.channels),
				roles: context.roles,
			},
			...(input.edited && { edited_timestamp: input.timestamp }),
			...(input.interaction && {
				interaction: { name: input.interaction.name, user: person(input.interaction.user) },
			}),
		},
	};
}

/** render() screenshots even when an image never arrived, so load the same page and look. */
async function failedImages(page, html) {
	await page.setContent(html, { waitUntil: "load", timeout: 15_000 }).catch(() => undefined);
	return page.evaluate(() =>
		Array.from(document.images)
			.filter((image) => !image.complete || image.naturalWidth === 0)
			.map((image) => image.src.slice(0, 200)),
	);
}

async function draw(name, format = "png") {
	const input = JSON.parse(await readFile(join(out, "inputs", `${name}.json`), "utf8"));
	const { body, files } = payload(input);
	return render(body, {
		format,
		theme,
		scale: 1,
		width: 1264,
		allowRemote: true,
		...(files && { files }),
	});
}

try {
	await mkdir(join(out, "ours"), { recursive: true });
	if (mode === "time") {
		await writeFile(join(out, "ours", "timing.png"), (await draw(fixture)).data);
		const warm = [];
		for (let i = 0; i < Number(warmRuns); i++) {
			const started = performance.now();
			await draw(fixture);
			warm.push(performance.now() - started);
		}
		console.log(JSON.stringify({ warm }));
	} else {
		const notes = {};
		const broken = {};
		const { chromium } = createRequire(new URL("../../packages/png/package.json", import.meta.url))(
			"playwright-core",
		);
		const browser = await chromium.launch({ executablePath: process.env.PREVIEWCORD_CHROME });
		const page = await browser.newPage();
		for (const file of (await readdir(join(out, "inputs"))).sort()) {
			const name = file.slice(0, -5);
			try {
				const started = performance.now();
				const result = await draw(name);
				// render() gives up on images after 5 s and screenshots anyway.
				const gaveUp = performance.now() - started >= 5000;
				await writeFile(join(out, "ours", `${name}.png`), result.data);
				const all = [
					...result.notes,
					...result.validation.issues.map((i) => `${i.path} ${i.code}`),
				];
				if (all.length) notes[name] = all;
				const failed = await failedImages(page, (await draw(name, "html")).data);
				if (gaveUp) failed.push("render() took over 5 s, so an image may be missing");
				if (failed.length) broken[name] = failed;
			} catch (error) {
				console.error(`ours ${name}: ${error.message}`);
			}
		}
		await browser.close();
		await writeFile(join(out, "ours-notes.json"), JSON.stringify(notes, null, 2));
		await writeFile(join(out, "ours-broken.json"), JSON.stringify(broken, null, 2));
	}
} finally {
	await closeBrowser();
}
