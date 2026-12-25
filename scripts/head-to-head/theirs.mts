/**
 * Runs under discord-ui-mcp's own tsx, with its fixture loader and renderer.
 * discord-ui-mcp is MIT licensed, Copyright (c) 2026 deluxejamie:
 * https://github.com/jamie5w/discord-ui-mcp
 *
 *   tsx theirs.mts all <checkout> <out> <theme>
 *   tsx theirs.mts time <checkout> <out> <theme> <fixture> <warmRuns>
 */
/* eslint-disable no-console -- script output is the interface */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [mode, checkout, out, theme, fixture, warmRuns] = process.argv.slice(2) as string[];
const load = (path: string) => import(pathToFileURL(join(checkout!, path)).href);
const { loadFixture, loadModalFixture, IDS } = await load("test/load-fixture.ts");
const { renderMessages, renderModal } = await load("dist/render/index.js");
const { closeBrowser } = await load("dist/render/browser.js");

/** The same clock and locale previewcord draws with. */
const CLOCK = { locale: "en-US", time_zone: "UTC", now: "2026-12-17T12:00:00Z" };

async function render(name: string) {
	if (name.startsWith("modal-")) {
		const { modal, options, context } = await loadModalFixture(name.slice("modal-".length));
		const result = await renderModal(modal, { ...options, context, theme, backdrop: false });
		return { result, input: { kind: "modal", modal, application: options.application, context } };
	}
	const { input, context } = await loadFixture(name);
	const result = await renderMessages([input], {
		...CLOCK,
		theme,
		width: 1264,
		padding: 0,
		context,
	});
	return { result, input: { kind: "message", ...input, context, now: CLOCK.now } };
}

try {
	await mkdir(join(out!, "theirs"), { recursive: true });
	if (mode === "time") {
		await writeFile(join(out!, "theirs", "timing.png"), (await render(fixture!)).result.png);
		const warm: number[] = [];
		for (let i = 0; i < Number(warmRuns); i++) {
			const started = performance.now();
			await render(fixture!);
			warm.push(performance.now() - started);
		}
		console.log(JSON.stringify({ warm }));
	} else {
		await mkdir(join(out!, "inputs"), { recursive: true });
		const list = async (dir: string) =>
			(await readdir(join(checkout!, dir))).filter((f) => f.endsWith(".json")).sort();
		const names = [
			...(await list("test/fixtures")).map((f) => f.slice(0, -5)),
			...(await list("test/fixtures/modals")).map((f) => `modal-${f.slice(0, -5)}`),
		];
		const warnings: Record<string, string[]> = {};
		for (const name of names) {
			try {
				const { result, input } = await render(name);
				await writeFile(join(out!, "theirs", `${name}.png`), result.png);
				await writeFile(
					join(out!, "inputs", `${name}.json`),
					JSON.stringify({ ...input, ids: IDS }),
				);
				if (result.warnings.length) warnings[name] = result.warnings;
			} catch (error) {
				console.error(`theirs ${name}: ${(error as Error).message}`);
			}
		}
		await writeFile(join(out!, "theirs-warnings.json"), JSON.stringify(warnings, null, 2));
	}
} finally {
	await closeBrowser();
}
