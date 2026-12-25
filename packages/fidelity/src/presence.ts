import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
	DP_PATH_ATTRIBUTE,
	type RenderableNode,
	renderableNodes,
	TWEMOJI_BASE,
} from "@previewcord/core";
import type { Page } from "playwright";
import { ASSET_DIR, type LoadedFixture } from "./fixture.js";
import { fillTemplate, RENDER_VARS } from "./toRender.js";

export type PresenceProblem =
	/** No element carries the node's path. */
	| "missing"
	/** More than one element carries it. */
	| "duplicate"
	/** The element has no visible box. */
	| "invisible"
	/** The element does not contain the node's text. */
	| "text"
	/** The element shows no loaded image, video or placeholder. */
	| "media"
	/** The element does not show the node's emoji. */
	| "emoji";

/** The nodes of a fixture that must be drawn, counting files that show as plain attachments. */
export function expectedNodes(
	fixture: Pick<LoadedFixture, "payload" | "files" | "delivery">,
): RenderableNode[] {
	const payload = fillTemplate(fixture.payload, RENDER_VARS);
	if (fixture.delivery === "modal") return renderableNodes(payload);
	return renderableNodes({
		...payload,
		attachments: (fixture.files ?? []).map((filename) => ({ filename })),
	});
}

/** Serves a local stand-in for custom and Twemoji images and blocks every other request. */
export async function preparePage(page: Page): Promise<void> {
	const icon = await readFile(join(ASSET_DIR, "icon.png"));
	await page.route("**/*", (route) => {
		const url = route.request().url();
		if (url.startsWith("data:")) return route.continue();
		if (url.startsWith("https://cdn.discordapp.com/emojis/") || url.startsWith(`${TWEMOJI_BASE}/`))
			return route.fulfill({ contentType: "image/png", body: icon });
		return route.abort();
	});
}

/** Checks rendered markup against the expected nodes. Returns `path: problem` lines, sorted. */
export async function checkPresence(
	page: Page,
	markup: string,
	expected: RenderableNode[],
): Promise<string[]> {
	await page.setContent(`<!DOCTYPE html><html><body><div id="root">${markup}</div></body></html>`);
	const problems = await page.evaluate(
		async ({ nodes, attribute }) => {
			await Promise.all(Array.from(document.images, (i) => i.decode().catch(() => undefined)));
			const squash = (s: string) => s.replace(/[\s\uFE0F]+/g, "");
			const byPath = new Map<string, Element[]>();
			for (const el of document.querySelectorAll(`[${attribute}]`)) {
				const path = el.getAttribute(attribute) ?? "";
				byPath.set(path, [...(byPath.get(path) ?? []), el]);
			}
			return nodes.flatMap((node): [string, PresenceProblem][] => {
				const [el, ...rest] = byPath.get(node.path) ?? [];
				if (!el) return [[node.path, "missing"]];
				if (rest.length) return [[node.path, "duplicate"]];
				const found: [string, PresenceProblem][] = [];
				const box = el.getBoundingClientRect();
				if (
					box.width === 0 ||
					box.height === 0 ||
					!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
				)
					found.push([node.path, "invisible"]);
				const within = <T extends Element>(selector: string): T[] => [
					...(el.matches(selector) ? [el as T] : []),
					...el.querySelectorAll<T>(selector),
				];
				const fields = within<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
				const text = squash(
					[el.textContent ?? "", ...fields.flatMap((f) => [f.value, f.placeholder])].join(" "),
				);
				const images = within<HTMLImageElement>("img").filter((i) => i.naturalWidth > 0);
				if (node.text && !text.includes(squash(node.text))) found.push([node.path, "text"]);
				if (node.media && images.length === 0 && within("video, svg").length === 0)
					found.push([node.path, "media"]);
				if (node.emoji) {
					const { id, name } = node.emoji;
					const drawn = id
						? images.some((i) => i.src.includes(`/${id}.`))
						: text.includes(squash(name ?? "")) ||
							images.some((i) => squash(i.alt) === squash(name ?? ""));
					if (!drawn) found.push([node.path, "emoji"]);
				}
				return found;
			});
		},
		{ nodes: expected, attribute: DP_PATH_ATTRIBUTE },
	);
	return problems.map(([path, problem]) => `${path}: ${problem}`).sort();
}

export type Gaps = Record<string, string[]>;

/** Compares found problems with the recorded gaps: new ones fail, and so do gaps that are fixed. */
export function compareGaps(found: Gaps, known: Gaps): { added: string[]; fixed: string[] } {
	const lines = (gaps: Gaps) =>
		Object.entries(gaps).flatMap(([id, problems]) => problems.map((p) => `${id}: ${p}`));
	const [now, before] = [new Set(lines(found)), new Set(lines(known))];
	return {
		added: [...now].filter((line) => !before.has(line)),
		fixed: [...before].filter((line) => !now.has(line)),
	};
}
