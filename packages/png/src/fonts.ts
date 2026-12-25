import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, posix, resolve, win32 } from "node:path";

/** Discord's web client origin. Font files are content-hashed assets under it. */
export const FONT_ORIGIN = "https://discord.com";
/** Overrides the per-user font cache directory. */
export const FONT_DIR_ENV = "PREVIEWCORD_FONT_DIR";
/** Overrides the origin fonts are discovered from (mirrors and tests). */
export const FONT_ORIGIN_ENV = "PREVIEWCORD_FONT_ORIGIN";
export const FONT_FAMILIES = ["gg sans", "gg mono"] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

const WANTED = new Set<string>(FONT_FAMILIES);
const USER_AGENT =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const TIMEOUT_MS = 15_000;
const CSS_CONCURRENCY = 8;
const MANIFEST = "manifest.json";
const WOFF2_MAGIC = "wOF2";

export type FontErrorCode =
	| "FONT_OFFLINE"
	| "FONT_HTTP_ERROR"
	| "FONT_BAD_CONTENT_TYPE"
	| "FONT_BAD_CONTENT"
	| "FONT_NOT_FOUND"
	| "FONT_WRITE_FAILED";

/** A font download or cache failure with a stable code for the CLI and callers. */
export class FontDownloadError extends Error {
	constructor(
		readonly code: FontErrorCode,
		message: string,
		readonly url?: string,
	) {
		super(message);
		this.name = "FontDownloadError";
	}
}

export interface FontCachePathOptions {
	platform?: NodeJS.Platform;
	env?: NodeJS.ProcessEnv;
	home?: string;
}

/**
 * Where Discord's fonts are cached for the current user:
 * `%LOCALAPPDATA%\previewcord\fonts` on Windows, `~/Library/Caches/previewcord/fonts` on macOS,
 * `$XDG_CACHE_HOME/previewcord/fonts` (or `~/.cache/previewcord/fonts`) on Linux.
 * `PREVIEWCORD_FONT_DIR` overrides all of them.
 */
export function fontCacheDir(options: FontCachePathOptions = {}): string {
	const platform = options.platform ?? process.platform;
	const env = options.env ?? process.env;
	const home = options.home ?? homedir();
	const path = platform === "win32" ? win32 : posix;
	const override = env[FONT_DIR_ENV];
	if (override) return path.resolve(override);
	if (platform === "win32") {
		const local = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
		return path.join(local, "previewcord", "fonts");
	}
	if (platform === "darwin") return path.join(home, "Library", "Caches", "previewcord", "fonts");
	const cache = env.XDG_CACHE_HOME || path.join(home, ".cache");
	return path.join(cache, "previewcord", "fonts");
}

/** The command that removes the cache directory on this platform. */
export function fontRemoveHint(dir: string, platform: NodeJS.Platform = process.platform): string {
	return platform === "win32" ? `Remove-Item -Recurse -Force "${dir}"` : `rm -rf "${dir}"`;
}

export interface FontFace {
	family: FontFamily;
	weight: number;
	style: "normal" | "italic";
	url: string;
}

export interface CachedFontFace extends FontFace {
	file: string;
	bytes: number;
}

export interface FontManifest {
	source: string;
	fetchedAt: string;
	faces: CachedFontFace[];
}

export interface DownloadFontsOptions {
	/** Cache directory. Default: fontCacheDir(). */
	dir?: string;
	/** Discord origin. Default: PREVIEWCORD_FONT_ORIGIN or https://discord.com. */
	origin?: string;
	/** Download every face again even when it is already cached. */
	force?: boolean;
	/** Progress lines. Default: none. */
	onProgress?: (message: string) => void;
}

export interface DownloadFontsResult {
	dir: string;
	manifest: string;
	source: string;
	faces: CachedFontFace[];
	downloaded: number;
	cached: number;
	bytes: number;
	remove: string;
}

type Expected = "html" | "css" | "font";

const CONTENT_TYPES: Record<Expected, string[]> = {
	html: ["text/html", "application/xhtml+xml"],
	css: ["text/css"],
	font: ["font/woff2", "application/font-woff2"],
};

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

async function request(url: string, expected: Expected): Promise<Response> {
	let response: Response;
	try {
		response = await fetch(url, {
			headers: {
				"User-Agent": USER_AGENT,
				Accept:
					expected === "html"
						? "text/html"
						: expected === "css"
							? "text/css"
							: "font/woff2,*/*;q=0.1",
			},
			redirect: "follow",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
	} catch (error) {
		throw new FontDownloadError("FONT_OFFLINE", `Could not reach ${url}: ${messageOf(error)}`, url);
	}
	if (!response.ok) {
		throw new FontDownloadError(
			"FONT_HTTP_ERROR",
			`GET ${url} returned ${response.status} ${response.statusText || "error"}.`,
			url,
		);
	}
	const type = (response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
	if (!CONTENT_TYPES[expected].includes(type)) {
		throw new FontDownloadError(
			"FONT_BAD_CONTENT_TYPE",
			`GET ${url} returned content type "${type || "(none)"}"; expected ${CONTENT_TYPES[expected].join(" or ")}.`,
			url,
		);
	}
	return response;
}

async function mapLimit<T, R>(
	items: T[],
	limit: number,
	fn: (item: T) => Promise<R>,
): Promise<R[]> {
	const results = new Array<R>(items.length);
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(limit, items.length) }, async () => {
			while (next < items.length) {
				const index = next++;
				results[index] = await fn(items[index]!);
			}
		}),
	);
	return results;
}

/** Every stylesheet URL linked from Discord's web client HTML. */
export function stylesheetUrls(html: string, baseUrl: string): string[] {
	const urls = new Set<string>();
	for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
		const tag = match[0];
		if (!/\brel\s*=\s*["']?stylesheet/i.test(tag)) continue;
		const href = tag.match(/\bhref\s*=\s*["']([^"']+\.css[^"']*)["']/i)?.[1];
		if (href) urls.add(new URL(href, baseUrl).href);
	}
	for (const match of html.matchAll(/\/assets\/[\w.-]+\.css/g)) {
		urls.add(new URL(match[0], baseUrl).href);
	}
	return [...urls];
}

/** The gg sans and gg mono @font-face rules in a stylesheet, with absolute font URLs. */
export function extractFontFaces(css: string, baseUrl: string): FontFace[] {
	const faces: FontFace[] = [];
	for (const match of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
		const body = match[1] ?? "";
		const prop = (name: string) =>
			body.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, "i"))?.[1]?.trim();
		const family = prop("font-family")
			?.replace(/^["']|["']$/g, "")
			.trim();
		if (!family || !WANTED.has(family)) continue;
		const url = body.match(/url\(\s*["']?([^"')]+\.woff2)["']?\s*\)/i)?.[1];
		if (!url) continue;
		const weight = Number.parseInt(prop("font-weight") ?? "400", 10);
		const style = /italic/i.test(prop("font-style") ?? "") ? "italic" : "normal";
		faces.push({
			family: family as FontFamily,
			weight: Number.isFinite(weight) ? weight : 400,
			style,
			url: new URL(url, baseUrl).href,
		});
	}
	return faces;
}

/**
 * Find Discord's current gg sans and gg mono font URLs. Discord serves the fonts from
 * content-hashed `/assets/*.woff2` files referenced by @font-face rules in its web client's
 * stylesheets, so the URLs are discovered from the client HTML at run time.
 */
export async function discoverFontFaces(origin = FONT_ORIGIN): Promise<FontFace[]> {
	const base = origin.replace(/\/+$/, "");
	const appUrl = `${base}/app`;
	const html = await (await request(appUrl, "html")).text();
	const stylesheets = stylesheetUrls(html, appUrl);
	if (stylesheets.length === 0) {
		throw new FontDownloadError(
			"FONT_NOT_FOUND",
			`No stylesheets found at ${appUrl}; Discord's web client may have changed.`,
			appUrl,
		);
	}
	const found: FontFace[] = [];
	await mapLimit(stylesheets, CSS_CONCURRENCY, async (url) => {
		try {
			const css = await (await request(url, "css")).text();
			found.push(...extractFontFaces(css, appUrl));
		} catch (error) {
			if (error instanceof FontDownloadError && error.code === "FONT_OFFLINE") throw error;
		}
	});
	const unique = new Map<string, FontFace>();
	for (const face of found) unique.set(`${face.family}|${face.weight}|${face.style}`, face);
	const faces = [...unique.values()].sort(
		(a, b) =>
			a.family.localeCompare(b.family) || a.weight - b.weight || a.style.localeCompare(b.style),
	);
	if (!faces.some((face) => face.family === "gg sans")) {
		throw new FontDownloadError(
			"FONT_NOT_FOUND",
			`No gg sans @font-face found in Discord's stylesheets at ${appUrl}.`,
			appUrl,
		);
	}
	return faces;
}

async function isWoff2File(path: string): Promise<boolean> {
	try {
		const bytes = await readFile(path);
		return bytes.length >= 4 && bytes.subarray(0, 4).toString("latin1") === WOFF2_MAGIC;
	} catch {
		return false;
	}
}

async function readManifest(dir: string): Promise<FontManifest | undefined> {
	try {
		const parsed = JSON.parse(await readFile(join(dir, MANIFEST), "utf8")) as Partial<FontManifest>;
		if (!Array.isArray(parsed.faces)) return undefined;
		return parsed as FontManifest;
	} catch {
		return undefined;
	}
}

function faceFile(face: FontFace): string {
	return `${face.family.replace(/\s+/g, "-")}-${face.weight}-${face.style}.woff2`;
}

async function fetchFont(face: FontFace): Promise<Buffer> {
	const response = await request(face.url, "font");
	const encoding = response.headers.get("content-encoding");
	const declared =
		encoding && encoding !== "identity" ? null : response.headers.get("content-length");
	let bytes: Buffer;
	try {
		bytes = Buffer.from(await response.arrayBuffer());
	} catch (error) {
		throw new FontDownloadError(
			"FONT_OFFLINE",
			`Download of ${face.url} was interrupted: ${messageOf(error)}`,
			face.url,
		);
	}
	if (declared !== null && Number(declared) !== bytes.length) {
		throw new FontDownloadError(
			"FONT_BAD_CONTENT",
			`${face.url} sent ${bytes.length} bytes but declared ${declared}; the download was incomplete.`,
			face.url,
		);
	}
	if (bytes.length < 4 || bytes.subarray(0, 4).toString("latin1") !== WOFF2_MAGIC) {
		throw new FontDownloadError(
			"FONT_BAD_CONTENT",
			`${face.url} is not a WOFF2 font file.`,
			face.url,
		);
	}
	return bytes;
}

/**
 * Download Discord's gg sans and gg mono fonts into the per-user cache. Files are written to
 * temporary names and renamed into place; the manifest is written last, so a failed or partial
 * download leaves the previous cache untouched.
 */
export async function downloadFonts(
	options: DownloadFontsOptions = {},
): Promise<DownloadFontsResult> {
	const dir = resolve(options.dir ?? fontCacheDir());
	const origin = (options.origin ?? process.env[FONT_ORIGIN_ENV] ?? FONT_ORIGIN).replace(
		/\/+$/,
		"",
	);
	const source = `${origin}/app`;
	const log = options.onProgress ?? (() => {});
	log(`Reading Discord's web client at ${source}...`);
	const faces = await discoverFontFaces(origin);
	const existing = options.force ? undefined : await readManifest(dir);
	const existingByKey = new Map(
		(existing?.faces ?? []).map((face) => [`${face.family}|${face.weight}|${face.style}`, face]),
	);
	const plan = faces.map((face) => {
		const file = faceFile(face);
		const previous = existingByKey.get(`${face.family}|${face.weight}|${face.style}`);
		return { face, file, reuse: previous?.url === face.url && previous.file === file };
	});
	const downloads = new Map<string, Buffer>();
	for (const { face, file, reuse } of plan) {
		if (reuse && (await isWoff2File(join(dir, file)))) continue;
		log(`Downloading ${file}...`);
		downloads.set(file, await fetchFont(face));
	}
	if (downloads.size === 0) {
		const manifestFaces: CachedFontFace[] = [];
		for (const { face, file } of plan) {
			manifestFaces.push({ ...face, file, bytes: (await stat(join(dir, file))).size });
		}
		return {
			dir,
			manifest: join(dir, MANIFEST),
			source,
			faces: manifestFaces,
			downloaded: 0,
			cached: plan.length,
			bytes: manifestFaces.reduce((sum, face) => sum + face.bytes, 0),
			remove: fontRemoveHint(dir),
		};
	}
	const temps: Array<{ temp: string; dest: string }> = [];
	const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
	try {
		await mkdir(dir, { recursive: true });
		for (const [file, bytes] of downloads) {
			const dest = join(dir, file);
			const temp = join(dir, `.${file}.${token}.tmp`);
			temps.push({ temp, dest });
			await writeFile(temp, bytes);
		}
		for (const { temp, dest } of temps) await rename(temp, dest);
		const manifestFaces: CachedFontFace[] = [];
		for (const { face, file } of plan) {
			const downloaded = downloads.get(file);
			manifestFaces.push({
				...face,
				file,
				bytes: downloaded?.length ?? (await stat(join(dir, file))).size,
			});
		}
		const manifest: FontManifest = {
			source,
			fetchedAt: new Date().toISOString(),
			faces: manifestFaces,
		};
		const manifestPath = join(dir, MANIFEST);
		const tempManifest = join(dir, `.${MANIFEST}.${token}.tmp`);
		temps.push({ temp: tempManifest, dest: manifestPath });
		await writeFile(tempManifest, `${JSON.stringify(manifest, null, 2)}\n`);
		await rename(tempManifest, manifestPath);
		return {
			dir,
			manifest: manifestPath,
			source,
			faces: manifestFaces,
			downloaded: downloads.size,
			cached: plan.length - downloads.size,
			bytes: manifestFaces.reduce((sum, face) => sum + face.bytes, 0),
			remove: fontRemoveHint(dir),
		};
	} catch (error) {
		await Promise.all(temps.map(({ temp }) => rm(temp, { force: true }).catch(() => undefined)));
		if (error instanceof FontDownloadError) throw error;
		throw new FontDownloadError(
			"FONT_WRITE_FAILED",
			`Could not write fonts to ${dir}: ${messageOf(error)}`,
		);
	}
}

export interface FontCacheStatus {
	dir: string;
	manifest: string;
	cached: boolean;
	faces: number;
	bytes: number;
	families: FontFamily[];
	fetchedAt: string | null;
}

/**
 * What is in the per-user font cache: whether gg sans is usable, how many faces and bytes
 * are present, and when the cache was fetched. Rendering calls loadCachedFontCss() instead.
 */
export async function fontCacheStatus(dir = fontCacheDir()): Promise<FontCacheStatus> {
	const root = resolve(dir);
	const manifestPath = join(root, MANIFEST);
	const manifest = await readManifest(root);
	if (!manifest) {
		return {
			dir: root,
			manifest: manifestPath,
			cached: false,
			faces: 0,
			bytes: 0,
			families: [],
			fetchedAt: null,
		};
	}
	const families = new Set<FontFamily>();
	let faces = 0;
	let bytes = 0;
	for (const face of manifest.faces) {
		if (!face || typeof face.file !== "string" || !/^[\w.-]+\.woff2$/.test(face.file)) continue;
		if (!WANTED.has(face.family)) continue;
		let data: Buffer;
		try {
			data = await readFile(join(root, face.file));
		} catch {
			continue;
		}
		if (data.length < 4 || data.subarray(0, 4).toString("latin1") !== WOFF2_MAGIC) continue;
		faces += 1;
		bytes += data.length;
		families.add(face.family);
	}
	return {
		dir: root,
		manifest: manifestPath,
		cached: families.has("gg sans"),
		faces,
		bytes,
		families: FONT_FAMILIES.filter((family) => families.has(family)),
		fetchedAt: typeof manifest.fetchedAt === "string" ? manifest.fetchedAt : null,
	};
}

/**
 * @font-face CSS for the cached gg sans and gg mono faces, or undefined when the cache is
 * missing, unreadable or has no gg sans face. Rendering calls this automatically.
 */
export async function loadCachedFontCss(dir = fontCacheDir()): Promise<string | undefined> {
	const manifest = await readManifest(dir);
	if (!manifest) return undefined;
	const rules: string[] = [];
	let hasSans = false;
	for (const face of manifest.faces) {
		if (!face || typeof face.file !== "string" || !/^[\w.-]+\.woff2$/.test(face.file)) continue;
		if (!WANTED.has(face.family)) continue;
		let bytes: Buffer;
		try {
			bytes = await readFile(join(dir, face.file));
		} catch {
			continue;
		}
		if (bytes.length < 4 || bytes.subarray(0, 4).toString("latin1") !== WOFF2_MAGIC) continue;
		const family = face.family;
		const weight = Number.isFinite(face.weight) ? face.weight : 400;
		const style = face.style === "italic" ? "italic" : "normal";
		if (family === "gg sans") hasSans = true;
		rules.push(
			`@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${bytes.toString("base64")}) format("woff2")}`,
		);
	}
	return hasSans ? rules.join("\n") : undefined;
}
