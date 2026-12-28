import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { ComponentType } from "discord-api-types/v10";

export const REPO_ROOT = resolve(import.meta.dir, "../../..");
export const FIXTURE_DIR = join(REPO_ROOT, "fixtures/coverage");
export const CORPUS_DIR = join(REPO_ROOT, "fixtures/corpus");
export const ASSET_DIR = join(FIXTURE_DIR, "assets");

export const AREAS = [
	"message-chrome",
	"markdown",
	"embeds",
	"attachments",
	"polls",
	"components-v1",
	"components-v2",
	"modals",
] as const;
export type Area = (typeof AREAS)[number];

/**
 * How the capture pipeline makes Discord show the payload.
 * - message: the bot posts `payload` to the test channel.
 * - interaction: the signed-in client runs `/fixture id:<id>` and the bot replies with `payload`.
 * - modal: the signed-in client runs `/fixture id:<id>` and the bot opens `payload` as a modal.
 */
export const DELIVERIES = ["message", "interaction", "modal"] as const;
export type Delivery = (typeof DELIVERIES)[number];

/** Placeholders a fixture may use; the capture pipeline fills them from env (see docs/fidelity.md). */
export const TEMPLATE_VARS = [
	"USER_ID",
	"ROLE_ID",
	"CHANNEL_ID",
	"EMOJI_ID",
	"ANIMATED_EMOJI_ID",
	"COMMAND_ID",
	"SKU_ID",
] as const;
export type TemplateVar = (typeof TEMPLATE_VARS)[number];

export interface Fixture {
	id: string;
	title: string;
	area: Area;
	/** Coverage keys this row proves, e.g. `component:Button`, `markdown:spoiler`. */
	covers: string[];
	/** The discord-api-docs (or Discord support) page the row is derived from. */
	docs: string;
	delivery: Delivery;
	/** Files under fixtures/coverage/assets/ uploaded with the payload (referenced as attachment://name). */
	files?: string[];
	/** Template vars whose absence makes the row uncapturable (instead of rendering a placeholder). */
	requires?: TemplateVar[];
	/** Message state built around the payload before capture. */
	setup?: {
		replyTo?: Record<string, unknown>;
		reactions?: string[];
		initial?: Record<string, unknown>;
		edit?: Record<string, unknown>;
		expirePoll?: boolean;
	};
	/** Client-side step before the screenshot. */
	client?: { action: "open-select" | "open-overflow" };
	capture?: { waitForEmbeds?: boolean; target?: "poll-result" };
	/** Message create body (message/interaction) or modal callback data (modal). */
	payload: Record<string, unknown>;
}

/**
 * One whole bot UI under fixtures/corpus/<id>.json: a real-world combination of features, where a
 * coverage row isolates one. Same file format without `area` and `covers`.
 */
export type CorpusEntry = Omit<Fixture, "area" | "covers">;

export interface LoadedFixture extends Omit<Fixture, "area"> {
	area: Area | "corpus";
	/** Path relative to the repo root. */
	path: string;
}

const KEY_RE = /^[a-z-]+:[A-Za-z0-9_-]+$/;
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TOP_KEYS = new Set([
	"id",
	"title",
	"area",
	"covers",
	"docs",
	"delivery",
	"files",
	"requires",
	"setup",
	"client",
	"capture",
	"payload",
]);

/** Shape problems in one fixture, as `path: message` strings. Empty when valid. */
export function validateFixture(
	value: unknown,
	path: string,
	assets: Set<string>,
	kind: "coverage" | "corpus" = "coverage",
): string[] {
	const errors: string[] = [];
	const fail = (msg: string) => errors.push(`${path}: ${msg}`);
	if (!value || typeof value !== "object" || Array.isArray(value))
		return [`${path}: not an object`];
	const f = value as Partial<Fixture> & Record<string, unknown>;
	for (const key of Object.keys(f)) if (!TOP_KEYS.has(key)) fail(`unknown key "${key}"`);
	if (typeof f.id !== "string" || !ID_RE.test(f.id)) fail("id must be kebab-case");
	else {
		const file = kind === "corpus" ? `corpus/${f.id}.json` : `coverage/${f.area}/${f.id}.json`;
		if (!path.endsWith(`fixtures/${file}`)) fail(`file must be fixtures/${file}`);
	}
	if (typeof f.title !== "string" || f.title.length === 0) fail("title is required");
	if (kind === "corpus") {
		for (const key of ["area", "covers"]) if (key in f) fail(`corpus entries have no "${key}"`);
	} else {
		if (!AREAS.includes(f.area as Area)) fail(`area must be one of ${AREAS.join(", ")}`);
		if (!Array.isArray(f.covers) || f.covers.length === 0)
			fail("covers must list at least one key");
		else for (const key of f.covers) if (!KEY_RE.test(key)) fail(`bad coverage key "${key}"`);
	}
	if (typeof f.docs !== "string" || !f.docs.startsWith("https://"))
		fail("docs must be an https URL");
	if (!DELIVERIES.includes(f.delivery as Delivery))
		fail(`delivery must be one of ${DELIVERIES.join(", ")}`);
	if (!f.payload || typeof f.payload !== "object") fail("payload is required");
	for (const file of f.files ?? [])
		if (!assets.has(file)) fail(`asset "${file}" not in fixtures/coverage/assets`);
	const text = JSON.stringify(f.payload ?? {}) + JSON.stringify(f.setup ?? {});
	for (const m of text.matchAll(/\{\{(\w+)\}\}/g))
		if (!TEMPLATE_VARS.includes(m[1] as TemplateVar)) fail(`unknown template var {{${m[1]}}}`);
	const types = new Set(
		Array.from(JSON.stringify(f.payload ?? {}).matchAll(/"type":(\d+)/g), (m) => Number(m[1])),
	);
	for (const key of f.covers ?? []) {
		const name = key.startsWith("component:") ? key.slice("component:".length) : undefined;
		const type =
			name === undefined ? undefined : (ComponentType as Record<string, string | number>)[name];
		if (typeof type === "number" && !types.has(type))
			fail(`covers ${key} but the payload has no type ${type}`);
	}
	for (const m of text.matchAll(/attachment:\/\/([\w.-]+)/g))
		if (!(f.files ?? []).includes(m[1] ?? "")) fail(`attachment://${m[1]} is not listed in files`);
	return errors;
}

async function loadDir(
	dir: string,
	assets: Set<string>,
	kind: "coverage" | "corpus",
	errors: string[],
): Promise<LoadedFixture[]> {
	const loaded: LoadedFixture[] = [];
	for (const name of (await readdir(dir)).filter((n) => n.endsWith(".json"))) {
		const abs = join(dir, name);
		const path = relative(REPO_ROOT, abs).replaceAll("\\", "/");
		let value: unknown;
		try {
			value = JSON.parse(await readFile(abs, "utf8"));
		} catch (err) {
			errors.push(`${path}: ${(err as Error).message}`);
			continue;
		}
		const problems = validateFixture(value, path, assets, kind);
		if (problems.length) errors.push(...problems);
		else if (kind === "corpus")
			loaded.push({ ...(value as CorpusEntry), area: "corpus", covers: [], path });
		else loaded.push({ ...(value as Fixture), path });
	}
	return loaded;
}

function finish(fixtures: LoadedFixture[], errors: string[]): LoadedFixture[] {
	const seen = new Set<string>();
	for (const f of fixtures) {
		if (seen.has(f.id)) errors.push(`${f.path}: duplicate id "${f.id}"`);
		seen.add(f.id);
	}
	if (errors.length) throw new Error(`Invalid fixtures:\n${errors.join("\n")}`);
	return fixtures;
}

/** Loads every coverage row, sorted by area order then id. Throws on any invalid fixture. */
export async function loadFixtures(dir = FIXTURE_DIR): Promise<LoadedFixture[]> {
	const assets = new Set(await readdir(join(dir, "assets")));
	const fixtures: LoadedFixture[] = [];
	const errors: string[] = [];
	for (const area of await readdir(dir, { withFileTypes: true }))
		if (area.isDirectory() && area.name !== "assets" && area.name !== "references")
			fixtures.push(...(await loadDir(join(dir, area.name), assets, "coverage", errors)));
	return finish(fixtures, errors).sort(
		(a, b) =>
			AREAS.indexOf(a.area as Area) - AREAS.indexOf(b.area as Area) || a.id.localeCompare(b.id),
	);
}

/** Loads every corpus UI, sorted by id. Throws on any invalid entry. */
export async function loadCorpus(): Promise<LoadedFixture[]> {
	const errors: string[] = [];
	const entries = await loadDir(CORPUS_DIR, new Set(await readdir(ASSET_DIR)), "corpus", errors);
	return finish(entries, errors).sort((a, b) => a.id.localeCompare(b.id));
}

/** Coverage rows, then corpus UIs. Ids are unique across both. */
export async function loadAll(): Promise<LoadedFixture[]> {
	return finish([...(await loadFixtures()), ...(await loadCorpus())], []);
}

/** Template vars a fixture references anywhere. */
export function templateVarsOf(fixture: Pick<Fixture, "payload" | "setup">): TemplateVar[] {
	const text = JSON.stringify(fixture.payload) + JSON.stringify(fixture.setup ?? {});
	return [...new Set(Array.from(text.matchAll(/\{\{(\w+)\}\}/g), (m) => m[1] as TemplateVar))];
}
