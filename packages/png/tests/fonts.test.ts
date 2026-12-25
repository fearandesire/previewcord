import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import {
	discoverFontFaces,
	downloadFonts,
	extractFontFaces,
	FontDownloadError,
	fontCacheDir,
	fontCacheStatus,
	fontRemoveHint,
	loadCachedFontCss,
	stylesheetUrls,
} from "../src/fonts.js";

const WOFF2 = Buffer.concat([Buffer.from("wOF2"), Buffer.alloc(64, 1)]);
const CSS = `@font-face{font-family:gg sans;font-style:normal;font-weight:400;src:url("/assets/gg-sans-400.woff2") format("woff2")}
@font-face{font-family:gg sans;font-style:normal;font-weight:700;src:url("/assets/gg-sans-700.woff2") format("woff2")}
@font-face{font-family:gg mono;font-style:normal;font-weight:400;src:url("/assets/gg-mono-400.woff2") format("woff2")}
@font-face{font-family:Noto Sans;font-style:normal;font-weight:400;src:url("/assets/noto.woff2") format("woff2")}`;
const APP = `<!doctype html><html><head><link rel="stylesheet" href="/assets/font.css"></head><body></body></html>`;

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

async function serve(routes: Record<string, Handler>) {
	const server = createServer((req, res) => {
		const path = (req.url ?? "/").split("?")[0]!;
		const handler = routes[path];
		if (handler) handler(req, res);
		else res.writeHead(404, { "Content-Type": "text/plain" }).end("not found");
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	return {
		origin,
		close: () =>
			new Promise<void>((resolve) => {
				server.closeAllConnections?.();
				server.close(() => resolve());
			}),
	};
}

function fontRoute(bytes = WOFF2, type = "font/woff2"): Handler {
	return (_req, res) => {
		res.writeHead(200, { "Content-Type": type, "Content-Length": String(bytes.length) });
		res.end(bytes);
	};
}

function stubRoutes(overrides: Record<string, Handler> = {}): Record<string, Handler> {
	return {
		"/app": (_req, res) => {
			res.writeHead(200, { "Content-Type": "text/html" }).end(APP);
		},
		"/assets/font.css": (_req, res) => {
			res.writeHead(200, { "Content-Type": "text/css" }).end(CSS);
		},
		"/assets/gg-sans-400.woff2": fontRoute(),
		"/assets/gg-sans-700.woff2": fontRoute(),
		"/assets/gg-mono-400.woff2": fontRoute(),
		...overrides,
	};
}

const dirs: string[] = [];
async function tempDir(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "previewcord-fonts-"));
	dirs.push(dir);
	return dir;
}

afterEach(async () => {
	await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("font cache path", () => {
	it("uses XDG_CACHE_HOME on Linux", () => {
		expect(
			fontCacheDir({ platform: "linux", env: { XDG_CACHE_HOME: "/tmp/cache" }, home: "/home/u" }),
		).toBe("/tmp/cache/previewcord/fonts");
	});

	it("defaults to ~/.cache on Linux", () => {
		expect(fontCacheDir({ platform: "linux", env: {}, home: "/home/u" })).toBe(
			"/home/u/.cache/previewcord/fonts",
		);
	});

	it("uses ~/Library/Caches on macOS", () => {
		expect(fontCacheDir({ platform: "darwin", env: {}, home: "/Users/u" })).toBe(
			"/Users/u/Library/Caches/previewcord/fonts",
		);
	});

	it("uses LOCALAPPDATA on Windows", () => {
		expect(
			fontCacheDir({
				platform: "win32",
				env: { LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" },
				home: "C:\\Users\\u",
			}),
		).toBe("C:\\Users\\u\\AppData\\Local\\previewcord\\fonts");
	});

	it("falls back to AppData\\Local on Windows", () => {
		expect(fontCacheDir({ platform: "win32", env: {}, home: "C:\\Users\\u" })).toBe(
			"C:\\Users\\u\\AppData\\Local\\previewcord\\fonts",
		);
	});

	it("honours PREVIEWCORD_FONT_DIR", () => {
		expect(
			fontCacheDir({
				platform: "linux",
				env: { PREVIEWCORD_FONT_DIR: "/custom/fonts" },
				home: "/home/u",
			}),
		).toBe("/custom/fonts");
	});

	it("prints a platform removal command", () => {
		expect(fontRemoveHint("/tmp/fonts", "linux")).toBe('rm -rf "/tmp/fonts"');
		expect(fontRemoveHint("C:\\fonts", "win32")).toBe('Remove-Item -Recurse -Force "C:\\fonts"');
	});
});

describe("font discovery", () => {
	it("finds stylesheet links and asset paths", () => {
		const html = `<link rel="stylesheet" href="/assets/a.css"><link href="/assets/b.css" rel="stylesheet"><script src="/assets/c.js"></script>`;
		expect(stylesheetUrls(html, "https://discord.com/app")).toEqual([
			"https://discord.com/assets/a.css",
			"https://discord.com/assets/b.css",
		]);
	});

	it("extracts only gg sans and gg mono faces with absolute URLs", () => {
		expect(extractFontFaces(CSS, "https://discord.com/app")).toEqual([
			{
				family: "gg sans",
				weight: 400,
				style: "normal",
				url: "https://discord.com/assets/gg-sans-400.woff2",
			},
			{
				family: "gg sans",
				weight: 700,
				style: "normal",
				url: "https://discord.com/assets/gg-sans-700.woff2",
			},
			{
				family: "gg mono",
				weight: 400,
				style: "normal",
				url: "https://discord.com/assets/gg-mono-400.woff2",
			},
		]);
	});

	it("discovers faces from the stub web client", async () => {
		const server = await serve(stubRoutes());
		try {
			const faces = await discoverFontFaces(server.origin);
			expect(faces.map((face) => `${face.family} ${face.weight} ${face.style}`)).toEqual([
				"gg mono 400 normal",
				"gg sans 400 normal",
				"gg sans 700 normal",
			]);
		} finally {
			await server.close();
		}
	});
});

describe("font download", () => {
	it("downloads, reuses and force-refreshes faces atomically", async () => {
		const server = await serve(stubRoutes());
		const dir = await tempDir();
		try {
			const first = await downloadFonts({ dir, origin: server.origin });
			expect(first.downloaded).toBe(3);
			expect(first.cached).toBe(0);
			expect(first.bytes).toBe(WOFF2.length * 3);
			expect(first.faces.map((face) => face.file)).toEqual([
				"gg-mono-400-normal.woff2",
				"gg-sans-400-normal.woff2",
				"gg-sans-700-normal.woff2",
			]);
			expect((await readdir(dir)).sort()).toEqual([
				"gg-mono-400-normal.woff2",
				"gg-sans-400-normal.woff2",
				"gg-sans-700-normal.woff2",
				"manifest.json",
			]);

			const second = await downloadFonts({ dir, origin: server.origin });
			expect(second.downloaded).toBe(0);
			expect(second.cached).toBe(3);

			const forced = await downloadFonts({ dir, origin: server.origin, force: true });
			expect(forced.downloaded).toBe(3);
			expect(forced.cached).toBe(0);

			const css = await loadCachedFontCss(dir);
			expect(css).toContain('font-family:"gg sans"');
			expect(css).toContain('font-family:"gg mono"');
			expect(css).toContain("data:font/woff2;base64,");
		} finally {
			await server.close();
		}
	});

	it("reports offline, HTTP, content-type and content failures with codes", async () => {
		const dir = await tempDir();
		const closed = await serve({});
		const origin = closed.origin;
		await closed.close();
		await expect(downloadFonts({ dir, origin })).rejects.toMatchObject({
			code: "FONT_OFFLINE",
		});

		const missing = await serve(stubRoutes({ "/app": (_req, res) => res.writeHead(404).end() }));
		try {
			await expect(downloadFonts({ dir, origin: missing.origin })).rejects.toMatchObject({
				code: "FONT_HTTP_ERROR",
			});
		} finally {
			await missing.close();
		}

		const wrongType = await serve(
			stubRoutes({ "/assets/gg-sans-400.woff2": fontRoute(WOFF2, "text/html") }),
		);
		try {
			await expect(downloadFonts({ dir, origin: wrongType.origin })).rejects.toMatchObject({
				code: "FONT_BAD_CONTENT_TYPE",
			});
		} finally {
			await wrongType.close();
		}

		const badFont = await serve(
			stubRoutes({
				"/assets/gg-sans-400.woff2": fontRoute(Buffer.from("not a font")),
			}),
		);
		try {
			await expect(downloadFonts({ dir, origin: badFont.origin })).rejects.toMatchObject({
				code: "FONT_BAD_CONTENT",
			});
		} finally {
			await badFont.close();
		}
	});

	it("leaves no partial cache when a later face fails", async () => {
		const server = await serve(
			stubRoutes({
				"/assets/gg-sans-700.woff2": (_req, res) => res.writeHead(500).end("boom"),
			}),
		);
		const dir = await tempDir();
		try {
			await expect(downloadFonts({ dir, origin: server.origin })).rejects.toBeInstanceOf(
				FontDownloadError,
			);
			expect(await readdir(dir)).toEqual([]);
			expect(await loadCachedFontCss(dir)).toBeUndefined();
		} finally {
			await server.close();
		}
	});

	it("reports a stylesheet with no gg sans face", async () => {
		const server = await serve(
			stubRoutes({
				"/assets/font.css": (_req, res) => {
					res
						.writeHead(200, { "Content-Type": "text/css" })
						.end(
							'@font-face{font-family:Noto Sans;font-style:normal;font-weight:400;src:url("/assets/noto.woff2") format("woff2")}',
						);
				},
			}),
		);
		const dir = await tempDir();
		try {
			await expect(downloadFonts({ dir, origin: server.origin })).rejects.toMatchObject({
				code: "FONT_NOT_FOUND",
			});
		} finally {
			await server.close();
		}
	});

	it("ignores a missing or incomplete cache when loading CSS", async () => {
		const dir = await tempDir();
		expect(await loadCachedFontCss(dir)).toBeUndefined();
	});

	it("reports cached faces, bytes and families", async () => {
		const server = await serve(stubRoutes());
		const dir = await tempDir();
		try {
			expect(await fontCacheStatus(dir)).toMatchObject({ cached: false, faces: 0, bytes: 0 });
			await downloadFonts({ dir, origin: server.origin });
			const status = await fontCacheStatus(dir);
			expect(status).toMatchObject({
				cached: true,
				faces: 3,
				bytes: WOFF2.length * 3,
				families: ["gg sans", "gg mono"],
			});
			expect(status.fetchedAt).toBeTruthy();
			expect(await fontCacheStatus(join(dir, "missing"))).toMatchObject({
				cached: false,
				faces: 0,
			});
		} finally {
			await server.close();
		}
	});
});
