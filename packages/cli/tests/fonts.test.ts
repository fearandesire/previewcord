import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";

const CLI = join(import.meta.dir, "../src/cli.ts");
const require = createRequire(import.meta.url);
const REAL_WOFF2 = readFileSync(
	require.resolve("@fontsource/noto-sans-mono/files/noto-sans-mono-latin-400-normal.woff2"),
);
const CSS = `@font-face{font-family:gg sans;font-style:normal;font-weight:400;src:url("/assets/gg-sans-400.woff2") format("woff2")}
@font-face{font-family:gg sans;font-style:normal;font-weight:700;src:url("/assets/gg-sans-700.woff2") format("woff2")}
@font-face{font-family:gg mono;font-style:normal;font-weight:400;src:url("/assets/gg-mono-400.woff2") format("woff2")}`;
const APP = `<!doctype html><html><head><link rel="stylesheet" href="/assets/font.css"></head><body></body></html>`;

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const servers: Array<() => Promise<void>> = [];
const dirs: string[] = [];

async function serve(routes: Record<string, Handler>) {
	const server = createServer((req, res) => {
		const path = (req.url ?? "/").split("?")[0]!;
		const handler = routes[path];
		if (handler) handler(req, res);
		else res.writeHead(404, { "Content-Type": "text/plain" }).end("not found");
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	servers.push(
		() =>
			new Promise<void>((resolve) => {
				server.closeAllConnections?.();
				server.close(() => resolve());
			}),
	);
	return origin;
}

async function closedOrigin(): Promise<string> {
	const server = createServer((_req, res) => res.writeHead(500).end());
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	await new Promise<void>((resolve) => server.close(() => resolve()));
	return origin;
}

function fontRoute(bytes = REAL_WOFF2, type = "font/woff2"): Handler {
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

function tempDir(): string {
	const dir = mkdtempSync(join(tmpdir(), "previewcord-cli-fonts-"));
	dirs.push(dir);
	return dir;
}

async function run(args: string[], env: Record<string, string> = {}) {
	const proc = Bun.spawn(["bun", "--conditions=@previewcord/source", CLI, ...args], {
		env: { ...process.env, PREVIEWCORD_NO_DOWNLOAD: "1", ...env },
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr, code] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	return { code, stdout, stderr };
}

afterEach(async () => {
	await Promise.all(servers.splice(0).map((close) => close()));
	for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("previewcord fonts", () => {
	it("downloads into the cache, reports where it went and how to remove it", async () => {
		const origin = await serve(stubRoutes());
		const dir = tempDir();
		const env = { PREVIEWCORD_FONT_DIR: dir, PREVIEWCORD_FONT_ORIGIN: origin };

		const first = await run(["fonts"], env);
		expect(first.code).toBe(0);
		expect(first.stdout).toContain(`Cached 3 font face(s) (gg sans, gg mono) in ${dir}`);
		const remove = `${process.platform === "win32" ? "Remove-Item -Recurse -Force" : "rm -rf"} "${dir}"`;
		expect(first.stdout).toContain(`To remove them: ${remove}`);
		expect(existsSync(join(dir, "manifest.json"))).toBe(true);
		expect(existsSync(join(dir, "gg-sans-400-normal.woff2"))).toBe(true);
		expect(existsSync(join(dir, "gg-mono-400-normal.woff2"))).toBe(true);

		const again = await run(["fonts"], env);
		expect(again.code).toBe(0);
		expect(again.stdout).toContain("already cached");

		const json = await run(["fonts", "--json"], env);
		expect(json.code).toBe(0);
		const body = JSON.parse(json.stdout);
		expect(body).toMatchObject({
			ok: true,
			command: "fonts",
			dir,
			downloaded: 0,
			cached: 3,
			bytes: REAL_WOFF2.length * 3,
			remove,
		});
		expect(body.families).toEqual(["gg sans", "gg mono"]);
		expect(body.faces).toHaveLength(3);

		const forced = JSON.parse((await run(["fonts", "--force", "--json"], env)).stdout);
		expect(forced.downloaded).toBe(3);
		expect(forced.cached).toBe(0);
	});

	it("rendering picks the cached font up automatically", async () => {
		const origin = await serve(stubRoutes());
		const dir = tempDir();
		const empty = tempDir();
		const payload = join(dir, "long.json");
		writeFileSync(
			payload,
			JSON.stringify({ content: "The quick brown fox jumps over the lazy dog." }),
		);
		expect(
			(await run(["fonts"], { PREVIEWCORD_FONT_DIR: dir, PREVIEWCORD_FONT_ORIGIN: origin })).code,
		).toBe(0);

		const cached = await run(["render", payload, "-f", "html"], { PREVIEWCORD_FONT_DIR: dir });
		expect(cached.code).toBe(0);
		expect(cached.stdout).toContain("data:font/woff2;base64,");
		expect(cached.stdout).toContain('font-family:"gg sans"');

		const plain = await run(["render", payload, "-f", "html"], { PREVIEWCORD_FONT_DIR: empty });
		expect(plain.code).toBe(0);
		expect(plain.stdout).not.toContain("data:font/woff2;base64,");
	});

	it("reports offline, HTTP, content-type, content and discovery failures", async () => {
		const dir = tempDir();
		const closed = await closedOrigin();
		const offline = await run(["fonts", "--json"], {
			PREVIEWCORD_FONT_DIR: dir,
			PREVIEWCORD_FONT_ORIGIN: closed,
		});
		expect(offline.code).toBe(6);
		expect(JSON.parse(offline.stdout).error.code).toBe("FONT_OFFLINE");
		const offlineText = await run(["fonts"], {
			PREVIEWCORD_FONT_DIR: dir,
			PREVIEWCORD_FONT_ORIGIN: closed,
		});
		expect(offlineText.code).toBe(6);
		expect(offlineText.stderr).toContain("FONT_OFFLINE");

		const missing = await serve(stubRoutes({ "/app": (_req, res) => res.writeHead(404).end() }));
		const http = await run(["fonts", "--json"], {
			PREVIEWCORD_FONT_DIR: dir,
			PREVIEWCORD_FONT_ORIGIN: missing,
		});
		expect(http.code).toBe(6);
		expect(JSON.parse(http.stdout).error.code).toBe("FONT_HTTP_ERROR");
		expect(JSON.parse(http.stdout).error.message).toContain("404");

		const wrongType = await serve(
			stubRoutes({ "/assets/gg-sans-400.woff2": fontRoute(REAL_WOFF2, "text/html") }),
		);
		const type = await run(["fonts", "--json"], {
			PREVIEWCORD_FONT_DIR: dir,
			PREVIEWCORD_FONT_ORIGIN: wrongType,
		});
		expect(type.code).toBe(6);
		expect(JSON.parse(type.stdout).error.code).toBe("FONT_BAD_CONTENT_TYPE");

		const badFont = await serve(
			stubRoutes({ "/assets/gg-sans-400.woff2": fontRoute(Buffer.from("not a font")) }),
		);
		const content = await run(["fonts", "--json"], {
			PREVIEWCORD_FONT_DIR: dir,
			PREVIEWCORD_FONT_ORIGIN: badFont,
		});
		expect(content.code).toBe(6);
		expect(JSON.parse(content.stdout).error.code).toBe("FONT_BAD_CONTENT");

		const noSans = await serve(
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
		const notFound = await run(["fonts", "--json"], {
			PREVIEWCORD_FONT_DIR: dir,
			PREVIEWCORD_FONT_ORIGIN: noSans,
		});
		expect(notFound.code).toBe(6);
		expect(JSON.parse(notFound.stdout).error.code).toBe("FONT_NOT_FOUND");
	});

	it("leaves no partial cache when a later face fails", async () => {
		const origin = await serve(
			stubRoutes({
				"/assets/gg-sans-700.woff2": (_req, res) => res.writeHead(500).end("boom"),
			}),
		);
		const dir = tempDir();
		const result = await run(["fonts", "--json"], {
			PREVIEWCORD_FONT_DIR: dir,
			PREVIEWCORD_FONT_ORIGIN: origin,
		});
		expect(result.code).toBe(6);
		expect(JSON.parse(result.stdout).error.code).toBe("FONT_HTTP_ERROR");
		expect(readdirSync(dir)).toEqual([]);
	});

	it("rejects an input argument", async () => {
		const result = await run(["fonts", "payload.json", "--json"]);
		expect(result.code).toBe(2);
		expect(JSON.parse(result.stdout).error.code).toBe("BAD_OPTION");
	});
});
