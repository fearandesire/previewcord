/**
 * A tiny npm registry for tests and the first-picture benchmark: it serves the packed
 * workspace packages from disk and proxies every other package through a cache, so a
 * fresh `npx` install can resolve the local build without touching a published copy.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { basename } from "node:path";

export interface LocalPackage {
	name: string;
	manifest: Record<string, unknown>;
	tarball: string;
}

export interface LocalRegistryOptions {
	/** Pin runtime dependencies to these exact versions, e.g. the workspace lockfile's browser. */
	pin?: Record<string, string>;
	/** Upstream registry URL. Default: https://registry.npmjs.org. */
	upstream?: string;
}

export interface LocalRegistry {
	url: string;
	close: () => Promise<void>;
}

interface CachedResponse {
	status: number;
	contentType: string;
	body: Buffer;
}

const DEFAULT_UPSTREAM = "https://registry.npmjs.org";

function dependencyMap(value: unknown): Record<string, string> {
	if (!value || typeof value !== "object" || Array.isArray(value)) return {};
	return Object.fromEntries(
		Object.entries(value as Record<string, unknown>).filter(
			(entry): entry is [string, string] => typeof entry[1] === "string",
		),
	);
}

function localManifest(
	pkg: LocalPackage,
	versions: Map<string, string>,
	pin: Record<string, string>,
): Record<string, unknown> {
	const manifest = structuredClone(pkg.manifest);
	for (const key of ["dependencies", "peerDependencies", "optionalDependencies"] as const) {
		const deps = dependencyMap(manifest[key]);
		for (const [name, range] of Object.entries(deps)) {
			if (range.startsWith("workspace:"))
				deps[name] = versions.get(name) ?? range.slice("workspace:".length);
			else if (pin[name]) deps[name] = pin[name]!;
		}
		if (Object.keys(deps).length > 0 || manifest[key] !== undefined) manifest[key] = deps;
	}
	return manifest;
}

function rewriteTarballs(metadata: unknown, baseUrl: string, upstream: string): unknown {
	if (!metadata || typeof metadata !== "object") return metadata;
	const versions = (metadata as Record<string, unknown>).versions;
	if (!versions || typeof versions !== "object") return metadata;
	for (const version of Object.values(versions as Record<string, unknown>)) {
		if (!version || typeof version !== "object") continue;
		const dist = (version as Record<string, unknown>).dist;
		if (!dist || typeof dist !== "object") continue;
		const fields = dist as Record<string, unknown>;
		const tarball = fields.tarball;
		if (typeof tarball === "string" && tarball.startsWith(`${upstream}/`)) {
			fields.tarball = `${baseUrl}/npmjs/${tarball.slice(upstream.length + 1)}`;
		}
	}
	return metadata;
}

export async function startLocalRegistry(
	packages: LocalPackage[],
	options: LocalRegistryOptions = {},
): Promise<LocalRegistry> {
	const upstream = (options.upstream ?? DEFAULT_UPSTREAM).replace(/\/+$/, "");
	const pin = options.pin ?? {};
	const versions = new Map(packages.map((pkg) => [pkg.name, String(pkg.manifest.version)]));
	const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
	const tarballs = new Map<string, Buffer>();
	for (const pkg of packages) {
		const body = readFileSync(pkg.tarball);
		const route = `/tarballs/${encodeURIComponent(pkg.name)}/${basename(pkg.tarball)}`;
		tarballs.set(route, body);
	}

	const cache = new Map<string, CachedResponse>();
	const inflight = new Map<string, Promise<CachedResponse>>();

	async function fetchCached(
		key: string,
		url: string,
		headers: Record<string, string>,
	): Promise<CachedResponse> {
		const cached = cache.get(key);
		if (cached) return cached;
		const pending = inflight.get(key);
		if (pending) return pending;
		const request = (async () => {
			let response: Response;
			try {
				response = await fetch(url, {
					headers,
					redirect: "follow",
					signal: AbortSignal.timeout(120_000),
				});
			} catch (error) {
				throw new Error(`Local registry could not fetch ${url}: ${(error as Error).message}`, {
					cause: error,
				});
			}
			const body = Buffer.from(await response.arrayBuffer());
			const result: CachedResponse = {
				status: response.status,
				contentType: response.headers.get("content-type") ?? "application/octet-stream",
				body,
			};
			if (response.ok) cache.set(key, result);
			return result;
		})().finally(() => inflight.delete(key));
		inflight.set(key, request);
		return request;
	}

	function send(res: ServerResponse, response: CachedResponse, method: string): void {
		res.writeHead(response.status, {
			"content-type": response.contentType,
			"content-length": String(response.body.length),
		});
		res.end(method === "HEAD" ? undefined : response.body);
	}

	const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
		try {
			const method = req.method ?? "GET";
			if (method !== "GET" && method !== "HEAD") {
				res.writeHead(405, { "content-type": "text/plain" });
				res.end("Only GET and HEAD are supported.\n");
				return;
			}
			const url = new URL(req.url ?? "/", "http://127.0.0.1");
			const baseUrl = `http://${req.headers.host ?? "127.0.0.1"}`;
			const localTarball = tarballs.get(url.pathname);
			if (localTarball) {
				send(
					res,
					{ status: 200, contentType: "application/octet-stream", body: localTarball },
					method,
				);
				return;
			}
			if (url.pathname.startsWith("/npmjs/")) {
				const target = `${upstream}/${url.pathname.slice("/npmjs/".length)}${url.search}`;
				const response = await fetchCached(`tarball:${target}`, target, {
					"user-agent": "previewcord-local-registry",
				});
				send(res, response, method);
				return;
			}
			const name = decodeURIComponent(url.pathname.slice(1));
			const local = byName.get(name);
			if (local) {
				const manifest = localManifest(local, versions, pin);
				const version = String(manifest.version);
				const route = `/tarballs/${encodeURIComponent(local.name)}/${basename(local.tarball)}`;
				const body = tarballs.get(route)!;
				const meta = {
					...manifest,
					_id: `${local.name}@${version}`,
					dist: {
						tarball: `${baseUrl}${route}`,
						shasum: createHash("sha1").update(body).digest("hex"),
						integrity: `sha512-${createHash("sha512").update(body).digest("base64")}`,
					},
				};
				const packument = JSON.stringify({
					_id: local.name,
					name: local.name,
					"dist-tags": { latest: version },
					versions: { [version]: meta },
				});
				send(
					res,
					{
						status: 200,
						contentType: "application/json",
						body: Buffer.from(packument),
					},
					method,
				);
				return;
			}
			const target = `${upstream}${url.pathname}${url.search}`;
			const accept = typeof req.headers.accept === "string" ? req.headers.accept : "";
			const key = `metadata:${target}:${accept}`;
			const response = await fetchCached(key, target, {
				accept,
				"user-agent": "previewcord-local-registry",
			});
			if (response.status !== 200 || !response.contentType.includes("json")) {
				send(res, response, method);
				return;
			}
			let metadata: unknown;
			try {
				metadata = JSON.parse(response.body.toString("utf8"));
			} catch {
				send(res, response, method);
				return;
			}
			const rewritten = Buffer.from(JSON.stringify(rewriteTarballs(metadata, baseUrl, upstream)));
			send(res, { status: 200, contentType: "application/json", body: rewritten }, method);
		} catch (error) {
			res.writeHead(502, { "content-type": "text/plain" });
			res.end(`${(error as Error).message}\n`);
		}
	});

	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			server.off("error", reject);
			resolve();
		});
	});
	const address = server.address() as AddressInfo;
	return {
		url: `http://127.0.0.1:${address.port}`,
		close: () =>
			new Promise<void>((resolve, reject) => {
				server.close((error) => (error ? reject(error) : resolve()));
				server.closeAllConnections?.();
			}),
	};
}
