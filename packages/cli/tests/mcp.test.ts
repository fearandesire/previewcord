import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";
import { closeBrowser } from "../src/index.js";
import { inlineImage, PROTOCOL_VERSIONS } from "../src/mcp.js";

const CLI = join(import.meta.dir, "../src/cli.ts");
const COMMAND = ["--conditions=@previewcord/source", CLI];
const dir = mkdtempSync(join(tmpdir(), "previewcord-mcp-"));
const env = { ...process.env, PREVIEWCORD_NO_DOWNLOAD: "1" } as Record<string, string>;

type Block = { type: string; text?: string; data?: string; mimeType?: string };

const client = new Client({ name: "conformance", version: "1.0.0" });
beforeAll(async () => {
	await client.connect(
		new StdioClientTransport({ command: "bun", args: [...COMMAND, "mcp"], env, cwd: dir }),
	);
});
afterAll(async () => {
	await client.close();
	await closeBrowser();
});

/** A tool's text split into its summary line and details, plus its image. */
async function call(name: string, args: Record<string, unknown>) {
	const result = await client.callTool({ name, arguments: args });
	const content = result.content as Block[];
	const [summary, json] = content[0]!.text!.split("\n");
	return {
		isError: result.isError === true,
		summary: summary!,
		details: json ? JSON.parse(json) : undefined,
		image: content.find(({ type }) => type === "image"),
	};
}

/**
 * The message a request fails with. With Bun's `expect().rejects`, the server's reply never
 * arrives on Windows and the request times out.
 */
const failure = (request: Promise<unknown>) =>
	request.then(
		() => "no error",
		(error: Error) => error.message,
	);

const pngSize = (data: Uint8Array) => {
	const bytes = Buffer.from(data);
	expect(bytes.subarray(1, 4).toString()).toBe("PNG");
	return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

function file(name: string, content: string): string {
	const path = join(dir, name);
	writeFileSync(path, content);
	return path;
}

describe("previewcord mcp with the official SDK client", () => {
	it("introduces itself and lists its tools and prompt", async () => {
		expect(PROTOCOL_VERSIONS).toEqual(SUPPORTED_PROTOCOL_VERSIONS);
		expect(client.getServerVersion()?.name).toBe("previewcord");
		expect(client.getInstructions()).toContain("validate_payload");
		await client.ping();
		const { tools } = await client.listTools();
		expect(tools.map(({ name }) => name)).toEqual([
			"render_preview",
			"validate_payload",
			"compare_payloads",
			"list_rules",
		]);
		const { prompts } = await client.listPrompts();
		expect(prompts.map(({ name }) => name)).toEqual(["design_discord_ui"]);
		const prompt = await client.getPrompt({
			name: "design_discord_ui",
			arguments: { request: "a ticket panel" },
		});
		expect((prompt.messages[0]!.content as Block).text).toContain("a ticket panel");
		expect(await failure(client.getPrompt({ name: "design_discord_ui" }))).toContain("-32602");
		expect(await failure(client.callTool({ name: "nope" }))).toContain("-32602");
	});

	it("validate_payload returns the same issues as the validate command", async () => {
		const input = file("bad.json", JSON.stringify({ embeds: [{ title: "x".repeat(300) }] }));
		const { details, isError } = await call("validate_payload", { input });
		expect(isError).toBe(false);
		expect(details.issues[0]).toMatchObject({
			severity: "error",
			code: "EMBED_TITLE_TOO_LONG",
			path: "$.embeds[0].title",
			limit: 256,
			actual: 300,
		});
		expect(details.issues[0].hint).not.toBe("");
		expect(details.issues[0].docs).not.toBe("");
		const cli = Bun.spawnSync(["bun", ...COMMAND, "validate", input, "--json"], { env });
		const { command: _command, ...expected } = JSON.parse(cli.stdout.toString());
		expect(details).toEqual(expected);
	});

	it("render_preview returns the validation, the saved file and the image", async () => {
		const payload = { content: "Hello", embeds: [{ title: "x".repeat(300) }] };
		const { details, image, isError } = await call("render_preview", { payload, scale: 1 });
		expect(isError).toBe(false);
		expect(details.validation.issues[0].code).toBe("EMBED_TITLE_TOO_LONG");
		expect(image!.mimeType).toBe("image/png");
		const saved = readFileSync(details.output.path);
		expect(saved.toString("base64")).toBe(image!.data!);
		expect(pngSize(saved)).toEqual([details.output.width, details.output.height]);

		const output_path = join(dir, "named/panel.png");
		const text = { payload: JSON.stringify(payload), output_path, strict: true };
		const strict = await call("render_preview", text);
		expect(strict.isError).toBe(true);
		expect(strict.details.output.path).toBe(output_path);
		expect(existsSync(output_path)).toBe(true);

		const parts = await call("render_preview", { payload, layout: "isolated", format: "html" });
		expect(parts.details.output.files.map(({ path }: { path: string }) => path)).toEqual([
			"$.content",
			"$.embeds[0]",
		]);
		expect(existsSync(join(parts.details.output.dir, "manifest.json"))).toBe(true);
	}, 60_000);

	it("compare_payloads returns the image, a summary and each part's status", async () => {
		const before = { content: "Same", embeds: [{ title: "Old" }] };
		const after = file(
			"after.json",
			JSON.stringify({ content: "Same", embeds: [{ title: "New" }, { title: "Extra" }] }),
		);
		const { details, image } = await call("compare_payloads", {
			before: JSON.stringify(before),
			after,
			scale: 1,
		});
		expect(details.summary).toEqual({ added: 1, removed: 0, changed: 1, unchanged: 1 });
		expect(details.parts.map(({ path, status }: Record<string, string>) => [path, status])).toEqual(
			[
				["$.content", "unchanged"],
				["$.embeds[0]", "changed"],
				["$.embeds[1]", "added"],
			],
		);
		expect(details.validation.after.ok).toBe(true);
		expect(existsSync(details.output.path)).toBe(true);
		expect(image!.mimeType).toBe("image/png");
	}, 60_000);

	it("reads a module again after it or its imports change, whatever the module prints", async () => {
		file("title.mjs", 'export const title = "First";');
		const input = file(
			"panel.mjs",
			'import { title } from "./title.mjs";\nconsole.log("noise");\nprocess.stdout.write("more noise\\n");\nexport const panel = () => ({ embeds: [{ title }] });',
		);
		const html = async () => {
			const args = { input, export: "panel", format: "html" };
			return readFileSync((await call("render_preview", args)).details.output.path, "utf8");
		};
		expect(await html()).toContain("First");
		file("title.mjs", 'export const title = "Second";');
		expect(await html()).toContain("Second");
	}, 30_000);

	it("survives modules that exit or write to file descriptor 1, on disk and from git", async () => {
		file("exits.mjs", "process.exit(0);");
		file(
			"writes.mjs",
			'import { writeSync } from "node:fs";\nwriteSync(1, "partial");\nsetInterval(() => {}, 1000);\nexport default { content: "ok" };',
		);
		const git = (...args: string[]) => Bun.spawnSync(["git", ...args], { cwd: dir });
		git("init", "-q");
		git("add", "exits.mjs", "writes.mjs");
		git(
			...["-c", "core.hooksPath=/dev/null", "-c", "user.name=Test"],
			...["-c", "user.email=test@example.com", "-c", "commit.gpgsign=false"],
			...["commit", "-qm", "one"],
		);
		for (const prefix of ["", "git:HEAD:"]) {
			const exits = await call("validate_payload", { input: `${prefix}exits.mjs` });
			expect([exits.isError, exits.summary]).toEqual([
				true,
				expect.stringContaining("exited before giving a payload"),
			]);
			const writes = await call("validate_payload", { input: `${prefix}writes.mjs` });
			expect(writes.details.ok).toBe(true);
		}
	}, 30_000);

	it("reads only its own reply from a module and reports an error thrown later", async () => {
		const input = file(
			"sends.mjs",
			'process.send?.("ready"); process.send?.({ json: "1" }); export default { content: "x" };',
		);
		expect((await call("validate_payload", { input })).details.ok).toBe(true);
		const late = await call("validate_payload", {
			input: file(
				"late.mjs",
				'setTimeout(() => { throw new Error("late reason"); }, 10);\nexport default () => new Promise(() => {});',
			),
		});
		expect([late.isError, late.summary]).toEqual([true, expect.stringContaining("late reason")]);
	}, 30_000);

	it("tells JSON text from a path", async () => {
		const text = JSON.stringify({ content: "word ".repeat(80) });
		const same = await call("compare_payloads", { before: text, after: text, scale: 1 });
		expect(basename(same.details.output.path)).toStartWith("preview-");
		mkdirSync(join(dir, "[g]"));
		file("[g]/panel.json", text);
		const input = "[g]/panel.json";
		expect((await call("validate_payload", { input })).details.ok).toBe(true);
		const paths = await call("compare_payloads", { before: input, after: input, scale: 1 });
		expect(paths.details.summary.unchanged).toBe(1);
		for (const payload of ["exits.mjs", '"exits.mjs"'])
			expect((await call("validate_payload", { payload })).isError).toBe(true);
	}, 30_000);

	it.skipIf(process.platform === "win32").each([
		["SIGTERM", 143],
		["SIGINT", 130],
	] as const)(
		"leaves no child or checkout behind when %s arrives while modules load",
		async (signal, exitCode) => {
			const temporary = mkdtempSync(join(tmpdir(), "previewcord-stop-"));
			const pidFile = join(temporary, "pid");
			file(
				"spins.mjs",
				`import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nfor (;;) {}`,
			);
			const git = (...args: string[]) => Bun.spawnSync(["git", ...args], { cwd: dir });
			git("init", "-q");
			git("add", "spins.mjs");
			git(
				...["-c", "core.hooksPath=/dev/null", "-c", "user.name=Test"],
				...["-c", "user.email=test@example.com", "-c", "commit.gpgsign=false"],
				...["commit", "--allow-empty", "-qm", "spins"],
			);
			const server = Bun.spawn(["bun", ...COMMAND, "mcp"], {
				cwd: dir,
				env: { ...env, TMPDIR: temporary },
				stdin: "pipe",
				stdout: "ignore",
			});
			const params = { name: "validate_payload", arguments: { input: "git:HEAD:spins.mjs" } };
			for (const id of [1, 2])
				server.stdin.write(
					`${JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params })}\n`,
				);
			await server.stdin.flush();
			while (!existsSync(pidFile) || readFileSync(pidFile, "utf8") === "") await Bun.sleep(20);
			server.kill(signal);
			expect(await server.exited).toBe(exitCode);
			await Bun.sleep(100);
			expect(() => process.kill(Number(readFileSync(pidFile, "utf8")), 0)).toThrow();
			expect(readdirSync(temporary)).toEqual(["pid"]);
		},
		30_000,
	);

	it("replaces only its own manifest.json in an isolated export", async () => {
		const output_path = join(dir, "parts");
		const args = { payload: { content: "x" }, layout: "isolated", format: "html", output_path };
		expect((await call("render_preview", args)).isError).toBe(false);
		expect((await call("render_preview", args)).isError).toBe(false);
		const foreign = JSON.stringify({ name: "Web app", manifest_version: 3 });
		file("parts/manifest.json", foreign);
		const refused = await call("render_preview", args);
		expect([refused.isError, refused.summary]).toEqual([
			true,
			expect.stringContaining("not from previewcord"),
		]);
		expect(readFileSync(join(output_path, "manifest.json"), "utf8")).toBe(foreign);
	});

	it.skipIf(process.platform === "win32")(
		"stops on SIGTERM after a render",
		async () => {
			const server = Bun.spawn(["bun", ...COMMAND, "mcp"], { env, stdin: "pipe", stdout: "pipe" });
			const params = { name: "render_preview", arguments: { payload: { content: "x" } } };
			server.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params })}\n`,
			);
			await server.stdin.flush();
			await server.stdout.getReader().read();
			server.kill("SIGTERM");
			expect(await server.exited).toBe(143);
		},
		30_000,
	);

	it("reports bad arguments and bad input as tool errors the agent can fix", async () => {
		const payload = { content: "x" };
		const cases: Array<[string, Record<string, unknown>, string]> = [
			["render_preview", {}, "Pass either input or payload"],
			["render_preview", { payload, input: "x.json" }, "Pass either input or payload"],
			["render_preview", { payload, them: "dark" }, "Unknown argument them"],
			["render_preview", { payload, theme: "blue" }, "theme must be one of dark, light, ash, onyx"],
			["render_preview", { payload, scale: 9 }, "scale must be from 1 to 4"],
			["render_preview", { payload, files: "a.png" }, "files must be an array of strings"],
			["render_preview", { payload, output_path: join(dir, "x.sh") }, "must end in .png"],
			["render_preview", { payload, kind: "modal", format: "html" }, "KIND_MISMATCH"],
			["validate_payload", { input: "-" }, "stdin carries the MCP protocol"],
			["validate_payload", { input: "missing.json" }, "INPUT_NOT_FOUND"],
			["validate_payload", { payload: "{nope" }, "INVALID_JSON"],
			["compare_payloads", { before: payload }, "after is required"],
			["compare_payloads", { before: payload, after: payload, labels: ["a"] }, "2 items"],
		];
		for (const [name, args, message] of cases) {
			const { isError, summary } = await call(name, args);
			expect([isError, summary]).toEqual([true, expect.stringContaining(message)]);
		}
		expect(existsSync(join(dir, "x.sh"))).toBe(false);
	});

	it("list_rules filters by text", async () => {
		const { details } = await call("list_rules", { query: "embed_title" });
		expect(details.rules.length).toBeGreaterThan(0);
		for (const { code, summary } of details.rules)
			expect(`${code} ${summary}`.toLowerCase()).toContain("embed_title");
	});
});

/** An RGB PNG of random noise, which hardly compresses, or of one flat colour. */
function png(width: number, height: number, noise: boolean): Uint8Array {
	const rows = Buffer.alloc((width * 3 + 1) * height, 90);
	let seed = 1;
	for (let at = 0; at < rows.length; at++)
		if (at % (width * 3 + 1) === 0) rows[at] = 0;
		else if (noise) rows[at] = (seed = (seed * 48271) % 2147483647) & 255;
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data]);
		const framed = Buffer.alloc(body.length + 8);
		framed.writeUInt32BE(data.length, 0);
		body.copy(framed, 4);
		framed.writeUInt32BE(crc32(body), body.length + 4);
		return framed;
	};
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 2], 8);
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(rows)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

it("scales the inline image down when the PNG is over 3.5 MB or 7680 px a side", async () => {
	const inline = async (source: Uint8Array) => {
		const { block, note } = await inlineImage(source);
		return { bytes: Buffer.from((block as { data: string }).data, "base64"), note };
	};
	const small = png(40, 20, false);
	expect(await inline(small)).toEqual({ bytes: Buffer.from(small), note: undefined });

	const tall = await inline(png(20, 8000, false));
	expect(pngSize(tall.bytes)).toEqual([19, 7680]);
	expect(tall.note).toContain("20x8000");

	const heavy = png(1300, 1200, true);
	expect(heavy.byteLength).toBeGreaterThan(3.5 * 1024 * 1024);
	const light = await inline(heavy);
	expect(light.bytes.byteLength).toBeLessThanOrEqual(3.5 * 1024 * 1024);
	const [width, height] = pngSize(light.bytes);
	expect(width! / height!).toBeCloseTo(1300 / 1200, 1);
	expect(width).toBeGreaterThan(600);
}, 60_000);
