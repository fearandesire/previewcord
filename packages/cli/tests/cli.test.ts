import { describe, expect, it } from "bun:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { render } from "../src/index.js";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(import.meta.dir, "../src/cli.ts");
const dir = mkdtempSync(join(tmpdir(), "previewcord-cli-"));

function run(args: string[], stdin?: string) {
	const proc = Bun.spawnSync(["bun", "--conditions=@previewcord/source", CLI, ...args], {
		stdin: stdin === undefined ? "ignore" : new TextEncoder().encode(stdin),
		env: { ...process.env, PREVIEWCORD_NO_DOWNLOAD: "1" },
	});
	return { code: proc.exitCode, stdout: proc.stdout.toString(), stderr: proc.stderr.toString() };
}

async function runAsync(args: string[]) {
	const proc = Bun.spawn(["bun", "--conditions=@previewcord/source", CLI, ...args], {
		stdin: "ignore",
		stdout: "pipe",
		stderr: "pipe",
		env: { ...process.env, PREVIEWCORD_NO_DOWNLOAD: "1" },
	});
	const [stdout, stderr, code] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	return { code, stdout, stderr };
}

function file(name: string, value: unknown): string {
	const path = join(dir, name);
	writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value));
	return path;
}

describe("previewcord CLI", () => {
	it("prints help, rejects bad options and suggests the right command", () => {
		expect(run(["--help"]).code).toBe(0);
		expect(run([]).code).toBe(2);
		const bad = run(["render", "x.json", "--theme", "blue", "--json"]);
		expect(bad.code).toBe(2);
		expect(JSON.parse(bad.stdout).error).toEqual({
			code: "BAD_OPTION",
			message: '--theme must be one of dark, light, ash, onyx; got "blue".',
			exitCode: 2,
		});
		const unknown = run(["render", "--nope", "--json"]);
		expect(unknown.code).toBe(2);
		expect(JSON.parse(unknown.stdout).error.code).toBe("BAD_OPTION");
		const result = run(["panel.json", "--json"]);
		expect(result.code).toBe(2);
		expect(JSON.parse(result.stdout).error.message).toContain("previewcord render panel.json");
		const two = run(["old.json", "new.json", "--json"]);
		expect(JSON.parse(two.stdout).error.message).toContain("previewcord compare old.json new.json");
		const typo = run(["rende.r", "--json"]);
		expect(JSON.parse(typo.stdout).error.code).toBe("UNKNOWN_COMMAND");
		expect(JSON.parse(typo.stdout).error.message).toContain('Unknown command "rende.r"');
	});

	it("demo draws a valid built-in example and takes no input", () => {
		const result = run(["demo", "--format", "json"]);
		expect(result.code).toBe(0);
		expect(run(["validate", file("demo.json", result.stdout)]).code).toBe(0);
		expect(run(["demo", "panel.json"]).code).toBe(2);
	});

	it("doctor reports Node, browser and font cache state, and exits 1 for a missing browser", () => {
		const fonts = join(dir, "doctor-fonts");
		const env = { PREVIEWCORD_FONT_DIR: fonts, PREVIEWCORD_CHROME: join(dir, "nope") };
		const proc = Bun.spawnSync(
			["bun", "--conditions=@previewcord/source", CLI, "doctor", "--json"],
			{
				env: { ...process.env, ...env },
			},
		);
		expect(proc.exitCode).toBe(1);
		const report = JSON.parse(proc.stdout.toString());
		expect(report.ok).toBe(false);
		expect(report.command).toBe("doctor");
		expect(report.node).toMatchObject({ version: process.version, required: ">=20.19", ok: true });
		expect(report.browser.found).toBe(false);
		expect(report.browser.fix).toContain("unset PREVIEWCORD_CHROME");
		expect(report.fonts).toMatchObject({
			cached: false,
			dir: fonts,
			faces: 0,
			bytes: 0,
			fix: "previewcord fonts",
		});
		expect(report.missing).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ check: "browser", essential: true }),
				expect.objectContaining({ check: "fonts", essential: false }),
			]),
		);
		const text = Bun.spawnSync(["bun", "--conditions=@previewcord/source", CLI, "doctor"], {
			env: { ...process.env, ...env },
		});
		expect(text.exitCode).toBe(1);
		expect(text.stdout.toString()).toContain("fix: previewcord fonts");
		expect(run(["doctor", "extra", "--json"]).code).toBe(2);
		expect(run(["--help"]).stdout).toContain("previewcord doctor");
	});

	it.skipIf(process.platform === "win32")(
		"doctor names the library fix when the browser cannot start",
		() => {
			const chrome = file(
				"doctor-chrome.sh",
				"#!/bin/sh\necho 'chrome: error while loading shared libraries: libnspr4.so: cannot open shared object file' >&2\nexit 127\n",
			);
			chmodSync(chrome, 0o755);
			const proc = Bun.spawnSync(
				["bun", "--conditions=@previewcord/source", CLI, "doctor", "--json"],
				{
					env: {
						...process.env,
						PREVIEWCORD_CHROME: chrome,
						PREVIEWCORD_FONT_DIR: join(dir, "doctor-empty-fonts"),
					},
				},
			);
			expect(proc.exitCode).toBe(1);
			const report = JSON.parse(proc.stdout.toString());
			expect(report.browser.found).toBe(false);
			expect(report.browser.error).toContain("libnspr4.so");
			expect(report.browser.fix).toBe("npx -y playwright install-deps chromium");
		},
		30_000,
	);

	it.skipIf(process.platform === "win32")(
		"names the fix when system libraries are missing",
		() => {
			const chrome = file(
				"chrome.sh",
				"#!/bin/sh\necho 'chrome: error while loading shared libraries: libnspr4.so: cannot open shared object file' >&2\nexit 127\n",
			);
			chmodSync(chrome, 0o755);
			const proc = Bun.spawnSync(
				[
					"bun",
					"--conditions=@previewcord/source",
					CLI,
					"demo",
					"-o",
					join(dir, "d.png"),
					"--json",
				],
				{ env: { ...process.env, PREVIEWCORD_CHROME: chrome } },
			);
			expect(proc.exitCode).toBe(4);
			const { error } = JSON.parse(proc.stdout.toString());
			expect(error.code).toBe("BROWSER_DEPS_MISSING");
			expect(error.message).toContain("libnspr4.so");
			expect(error.message).toContain("npx -y playwright install-deps chromium");
		},
		30_000,
	);

	it("validate exits 0 for a valid payload and 1 with JSON-path issues for an invalid one", () => {
		expect(run(["validate", file("ok.json", { content: "hi" })]).code).toBe(0);
		const result = run([
			"validate",
			file("bad.json", { embeds: [{ title: "x".repeat(300) }] }),
			"--json",
		]);
		expect(result.code).toBe(1);
		const body = JSON.parse(result.stdout);
		expect(body.ok).toBe(false);
		expect(body.issues[0].path).toBe("$.embeds[0].title");
		expect(body.issues[0].hint.length).toBeGreaterThan(0);
	});

	it("renders ash and onyx as distinct base themes", () => {
		const input = file("themes.json", { content: "themed" });
		const html = (theme: string) => run(["render", input, "-f", "html", "--theme", theme]).stdout;
		const dark = html("dark");
		const ash = html("ash");
		const onyx = html("onyx");
		expect(ash).not.toBe(dark);
		expect(onyx).not.toBe(dark);
		expect(onyx).not.toBe(ash);
	});

	it("reads stdin and unwraps interaction responses", () => {
		const result = run(
			["render", "-", "--format", "json"],
			JSON.stringify({ type: 4, data: { content: "hey" } }),
		);
		expect(result.code).toBe(0);
		expect(JSON.parse(result.stdout)).toEqual({ content: "hey" });
	});

	it("exit 3 for missing files, bad JSON and unrecognized payloads", () => {
		expect(JSON.parse(run(["render", join(dir, "missing.json"), "--json"]).stdout).error.code).toBe(
			"INPUT_NOT_FOUND",
		);
		expect(run(["validate", file("broken.json", "{nope")]).code).toBe(3);
		expect(run(["validate", file("str.json", '"hello"')]).code).toBe(3);
	});

	it("loads discord.js-style builders from a module default export", () => {
		const mod = file(
			"panel.mjs",
			`class EmbedBuilder { constructor(d) { this.data = d } toJSON() { return { ...this.data } } }
export default () => ({ embeds: [new EmbedBuilder({ title: "From builder" })] });`,
		);
		const result = run(["render", mod, "--format", "json"]);
		expect(result.code).toBe(0);
		expect(JSON.parse(result.stdout)).toEqual({ embeds: [{ title: "From builder" }] });
	});

	it("writes a standalone HTML document", () => {
		const out = join(dir, "out.html");
		const result = run([
			"render",
			file("h.json", { content: "html out" }),
			"-f",
			"html",
			"-o",
			out,
			"--json",
		]);
		expect(result.code).toBe(0);
		expect(JSON.parse(result.stdout).output.path).toBe(out);
		expect(readFileSync(out, "utf8")).toContain("html out");
	});

	it("renders a PNG with --json metadata", () => {
		const out = join(dir, "out.png");
		const result = run([
			"render",
			file("p.json", { content: "png out" }),
			"-o",
			out,
			"--json",
			"--scale",
			"1",
		]);
		expect(result.code).toBe(0);
		const body = JSON.parse(result.stdout);
		expect(body.output.width).toBeGreaterThan(0);
		expect([...readFileSync(out).subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
	}, 30_000);

	it("--strict turns validation errors into exit 1 but still writes the preview", () => {
		const out = join(dir, "strict.html");
		const result = run([
			"render",
			file("s.json", { content: "x".repeat(2001) }),
			"-f",
			"html",
			"-o",
			out,
			"--strict",
		]);
		expect(result.code).toBe(1);
		expect(readFileSync(out, "utf8").length).toBeGreaterThan(0);
	});

	it("resolves attachment:// from --file and from files beside the payload", () => {
		const png = readFileSync(join(import.meta.dir, "../../../fixtures/attachments/icon.png"));
		mkdirSync(join(dir, "elsewhere"), { recursive: true });
		writeFileSync(join(dir, "beside.png"), png);
		writeFileSync(join(dir, "elsewhere", "passed.png"), png);
		const payload = file("attached.json", {
			flags: 32768,
			components: [
				{
					type: 12,
					items: ["beside.png", "passed.png", "gone.png", "../cli.test.ts"].map((name) => ({
						media: { url: `attachment://${name}` },
					})),
				},
			],
		});
		const files = ["--file", join(dir, "elsewhere", "passed.png")];
		const result = JSON.parse(run(["validate", payload, ...files, "--json"]).stdout);
		expect(result.ok).toBe(true);
		expect(result.issues.map((i: { code: string; path: string }) => `${i.code} ${i.path}`)).toEqual(
			[
				"ATTACHMENT_NOT_PROVIDED $.components[0].items[2].media.url",
				"ATTACHMENT_NOT_PROVIDED $.components[0].items[3].media.url",
			],
		);
		const html = run(["render", payload, ...files, "-f", "html"]).stdout;
		expect(html.match(/data:image\/png;base64/g)?.length).toBe(2);
		const absent = run(["render", payload, "--file", join(dir, "nope.png"), "--json"]);
		expect(absent.code).toBe(3);
		expect(JSON.parse(absent.stdout).error.code).toBe("ATTACHMENT_NOT_FOUND");
	});

	it("reads local paths in a payload's files only from modules", () => {
		const secret = file("notes.txt", "x");
		const message = { content: "log", files: [{ attachment: secret, name: "log.txt" }] };
		const json = run(["render", file("paths.json", message), "-f", "html"]);
		expect(json.stdout).not.toContain("log.txt");
		expect(json.stderr).toContain("Did not read");
		const module = file("paths.mjs", `export default ${JSON.stringify(message)}`);
		expect(run(["render", module, "-f", "html"]).stdout).toContain("log.txt");
	});

	it("compare marks each part added, removed, changed or unchanged by JSON path", () => {
		const before = file("before.json", {
			content: "Same",
			embeds: [{ title: "Old" }, { title: "Gone" }],
			components: [
				{ type: 1, components: [{ type: 2, style: 1, label: "Go", custom_id: "go:1" }] },
			],
		});
		const after = {
			content: "Same",
			embeds: [{ title: "New title" }],
			components: [
				{ type: 1, components: [{ type: 2, style: 1, label: "Go", custom_id: "go:2" }] },
				{ type: 1, components: [{ type: 2, style: 4, label: "Stop", custom_id: "stop" }] },
			],
		};
		const out = join(dir, "compared");
		const options = ["--scale", "1", "--json"];
		const isolated = run(
			["compare", before, "-", "--layout", "isolated", "-o", out, ...options],
			JSON.stringify(after),
		);
		expect(isolated.code).toBe(0);
		const body = JSON.parse(isolated.stdout);
		const parts = body.output.files as Array<{
			file: string;
			path: string;
			status: string;
			changedPixels: number;
		}>;
		expect(Object.fromEntries(parts.map((part) => [part.path, part.status]))).toEqual({
			"$.content": "unchanged",
			"$.embeds[0]": "changed",
			"$.embeds[1]": "removed",
			"$.components[0]": "changed",
			"$.components[1]": "added",
		});
		expect(parts.find((part) => part.path === "$.components[0]")!.changedPixels).toBe(0);
		expect(parts.find((part) => part.path === "$.embeds[0]")!.changedPixels).toBeGreaterThan(0);
		for (const part of parts) expect(existsSync(join(out, part.file))).toBe(true);

		const sheet = (...extra: string[]) =>
			JSON.parse(
				run(["compare", before, before, "-o", join(dir, "sheet.png"), ...options, ...extra]).stdout,
			).output.height as number;
		const plain = sheet();
		expect(sheet("--title", "Panel")).toBeGreaterThan(plain);
		expect(sheet("--title", "Panel", "--no-title")).toBe(plain);
		expect(sheet("--no-labels")).toBeLessThan(plain);
	}, 60_000);

	it("compare reads JSON, modules and attachments from a git commit", () => {
		const repo = mkdtempSync(join(tmpdir(), "previewcord-git-"));
		const git = (...args: string[]) =>
			Bun.spawnSync(["git", "-c", "core.hooksPath=/dev/null", ...args], { cwd: repo });
		const cli = (...args: string[]) =>
			Bun.spawnSync(["bun", "--conditions=@previewcord/source", CLI, ...args], { cwd: repo });
		mkdirSync(join(repo, "panels"));
		const icon = readFileSync(join(import.meta.dir, "../../../fixtures/attachments/icon.png"));
		writeFileSync(join(repo, "panels/icon.png"), icon);
		writeFileSync(join(repo, "panels/title.mjs"), 'export const title = "Old";');
		writeFileSync(
			join(repo, "panels/panel.mjs"),
			'import { title } from "./title.mjs";\nexport default { embeds: [{ title, image: { url: "attachment://icon.png" } }] };',
		);
		git("init", "-q");
		git("add", ".");
		git(
			...["-c", "user.name=Test", "-c", "user.email=test@example.com"],
			...["-c", "commit.gpgsign=false", "commit", "-qm", "one"],
		);
		writeFileSync(join(repo, "panels/title.mjs"), 'export const title = "New";');
		const result = cli("compare", "git:HEAD:panels/panel.mjs", "panels/panel.mjs", "--json");
		const body = JSON.parse(result.stdout.toString());
		expect(body.summary.changed).toBe(1);
		expect(body.notes).toEqual([]);
		expect(existsSync(join(repo, "panels/panel-compare.png"))).toBe(true);
		expect(git("status", "--short").stdout.toString()).toBe(
			" M panels/title.mjs\n?? panels/panel-compare.png\n",
		);
		expect(cli("render", "git:HEAD:panels/panel.mjs", "-f", "png").exitCode).toBe(0);
		expect(existsSync(join(repo, "panel.png"))).toBe(true);

		const fromPanels = (...args: string[]) =>
			Bun.spawnSync(["bun", "--conditions=@previewcord/source", CLI, ...args], {
				cwd: join(repo, "panels"),
			});
		const parent = fromPanels("render", "git:HEAD:../panels/panel.mjs", "-f", "json");
		expect(parent.stdout.toString()).toContain('"Old"');
		expect(fromPanels("render", "git:HEAD:../../x.mjs", "-f", "json").exitCode).toBe(3);

		writeFileSync(join(repo, "log.txt"), "one");
		writeFileSync(
			join(repo, "files.mjs"),
			'export default { content: "log", files: [{ attachment: "./log.txt", name: "log.txt" }] };',
		);
		git("add", "log.txt", "files.mjs");
		git(
			...["-c", "user.name=Test", "-c", "user.email=test@example.com"],
			...["-c", "commit.gpgsign=false", "commit", "-qm", "two"],
		);
		const files = cli("compare", "git:HEAD:files.mjs", "files.mjs", "--json").stdout.toString();
		expect(JSON.parse(files).summary).toEqual({ added: 0, removed: 0, changed: 0, unchanged: 2 });
		git("rm", "-q", "--cached", "log.txt");
		git(
			...["-c", "user.name=Test", "-c", "user.email=test@example.com"],
			...["-c", "commit.gpgsign=false", "commit", "-qm", "three"],
		);
		const absent = cli("compare", "git:HEAD:files.mjs", "files.mjs", "--json").stdout.toString();
		expect(JSON.parse(absent).summary.added).toBe(1);
		expect(JSON.parse(absent).notes.join(" ")).toContain("before: No file for ./log.txt");
		const missing = cli("compare", "git:HEAD:nope.json", "panels/panel.mjs", "--json");
		expect(missing.exitCode).toBe(3);
		expect(JSON.parse(missing.stdout.toString()).error.code).toBe("INPUT_NOT_FOUND");
	}, 60_000);

	it("compare rejects a message against a modal, and bad arguments", () => {
		const message = file("cm.json", { content: "x" });
		const modal = file("cmodal.json", {
			title: "T",
			custom_id: "t",
			components: [{ type: 18, label: "L", component: { type: 4, custom_id: "a", style: 1 } }],
		});
		const mixed = run(["compare", message, modal, "--json"]);
		expect(mixed.code).toBe(3);
		expect(JSON.parse(mixed.stdout).error.code).toBe("KIND_MISMATCH");
		expect(run(["compare", message, message, "--kind", "modal"]).code).toBe(3);
		expect(run(["compare", message, message, "-o", "-"]).stdout).toContain("PNG");
		expect(run(["compare", message, message, "-o", "-", "--json"]).code).toBe(2);
		const named = (username: string) =>
			file(`${username}.json`, { username, embeds: [{ title: "x" }] });
		const renamed = run([
			"compare",
			named("Old"),
			named("New"),
			"-o",
			join(dir, "n.png"),
			"--json",
		]);
		expect(JSON.parse(renamed.stdout).notes.join(" ")).toContain("author's name or avatar changed");
		expect(run(["compare", message]).code).toBe(2);
		expect(run(["compare", message, message, "--labels", "one"]).code).toBe(2);
	}, 30_000);

	it("lists rules", () => {
		const body = JSON.parse(run(["rules", "--json"]).stdout);
		expect(body.rules.length).toBeGreaterThan(20);
	});

	it("--layout isolated writes one cropped PNG per part and a manifest keyed by JSON path", () => {
		const out = join(dir, "parts");
		const payload = {
			content: "Pick one",
			embeds: [{ title: "A" }, { title: "B" }],
			components: [{ type: 1, components: [{ type: 2, style: 1, label: "Go", custom_id: "go" }] }],
		};
		const result = run([
			"render",
			file("parts.json", payload),
			"--layout",
			"isolated",
			"-o",
			out,
			"--json",
			"--scale",
			"1",
		]);
		expect(result.code).toBe(0);
		const body = JSON.parse(result.stdout);
		expect(body.output.files.map((f: { path: string }) => f.path)).toEqual([
			"$.content",
			"$.embeds[0]",
			"$.embeds[1]",
			"$.components[0]",
		]);
		const manifest = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
		expect(manifest.parts).toEqual(body.output.files);
		for (const part of manifest.parts)
			expect([...readFileSync(join(out, part.file)).subarray(0, 4)]).toEqual([
				0x89, 0x50, 0x4e, 0x47,
			]);

		const components = [{ type: 10, content: "a" }, { type: 14 }, { type: 14, divider: false }];
		const separatorOut = join(dir, "separator");
		const separatorArgs = ["--layout", "isolated", "-o", separatorOut, "--json"];
		const separatorInput = file("separator.json", { flags: 32768, components });
		const [, line, gap] = JSON.parse(run(["render", separatorInput, ...separatorArgs]).stdout)
			.output.files;
		expect(line.path).toBe("$.components[1]");
		expect(line.width).toBe(gap.width);
		const bytes = (part: { file: string }) =>
			readFileSync(join(separatorOut, part.file)).byteLength;
		expect(bytes(line)).toBeGreaterThan(bytes(gap));

		const image = { url: "https://cdn.discordapp.com/embed/avatars/1.png" };
		const url = "https://example.com";
		const select = { type: 3, custom_id: "pick", options: [{ label: "A", value: "a" }] };
		const blocksInput = file("blocks.json", {
			attachments: [{ id: "0", filename: "log.txt" }],
			embeds: [{ title: "Gallery", url, image }, { url, image }, { title: "Second" }, { url }],
			poll: { question: { text: "Best?" }, answers: [{ poll_media: { text: "A" } }] },
			components: [{ type: 1, components: [select] }],
			reactions: [{ count: 1, me: false, emoji: { id: null, name: "👍" } }],
		});
		const blocksArgs = [
			"--layout",
			"isolated",
			"--open",
			"pick",
			"-o",
			join(dir, "blocks"),
			"--json",
		];
		const blocks = JSON.parse(run(["render", blocksInput, ...blocksArgs]).stdout);
		expect(blocks.output.files.map((f: { path: string }) => f.path)).toEqual([
			"$.attachments",
			"$.embeds[0]",
			"$.embeds[2]",
			"$.poll",
			"$.components[0]",
			"$.reactions",
			"$.components[0].components[0]",
		]);
		expect(blocks.output.files.at(-1).label).toBe("open select");
	}, 60_000);

	it("notes when --open has no effect in the joined layout", () => {
		const select = { type: 3, custom_id: "pick", options: [{ label: "A", value: "a" }] };
		const button = { type: 2, style: 1, label: "Go", custom_id: "go" };
		const rows = [select, button].map((component) => ({ type: 1, components: [component] }));
		const input = file("open.json", { components: rows });
		const stderr = (id: string) => run(["render", input, "-f", "html", "--open", id]).stderr;
		expect(stderr("go")).toContain("only an enabled select menu has an option list");
		expect(stderr("pick")).not.toContain("not drawn open");
		expect(stderr("nope")).toContain("no component has that custom_id");
	});

	it("--layout isolated honours --kind, rejects json output and reports an unknown --open custom_id", () => {
		const out = join(dir, "kind-parts");
		const args = ["--layout", "isolated", "-f", "html", "-o", out, "--kind", "modal", "--json"];
		const result = run(["render", file("kind.json", { content: "x" }), ...args]);
		expect(result.code).toBe(3);
		expect(JSON.parse(result.stdout).error.code).toBe("KIND_MISMATCH");
		expect(existsSync(out)).toBe(false);
		expect(
			run(["render", file("iso.json", { content: "x" }), "--layout", "isolated", "-f", "json"])
				.code,
		).toBe(2);
		const unknownOpen = run([
			"render",
			file("iso2.json", { content: "x" }),
			"--layout",
			"isolated",
			"-f",
			"html",
			"-o",
			join(dir, "iso2"),
			"--open",
			"nope",
			"--json",
		]);
		expect(JSON.parse(unknownOpen.stdout).notes.join(" ")).toContain(
			"no component has that custom_id",
		);
	});

	it("reports an ASSET_TIMEOUT warning in the result, stderr and --json", async () => {
		const server = createServer(() => undefined);
		await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
		const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		try {
			const payload = file("slow-image.json", {
				author: { name: "Echo", avatar: `${origin}/avatar.png` },
				content: "hi",
			});
			const result = await render(
				{ author: { name: "Echo", avatar: `${origin}/avatar.png` }, content: "hi" },
				{ allowRemote: true, assetTimeoutMs: 150 },
			);
			expect(result.warnings.map((warning) => warning.code)).toEqual(["ASSET_TIMEOUT"]);
			const json = await runAsync([
				"render",
				payload,
				"--allow-remote",
				"--asset-timeout",
				"150",
				"--json",
				"-o",
				join(dir, "slow.png"),
			]);
			expect(json.code).toBe(0);
			expect(JSON.parse(json.stdout).warnings.map((w: { code: string }) => w.code)).toEqual([
				"ASSET_TIMEOUT",
			]);
			const text = await runAsync([
				"render",
				payload,
				"--allow-remote",
				"--asset-timeout",
				"150",
				"-o",
				join(dir, "slow-text.png"),
			]);
			expect(text.code).toBe(0);
			expect(text.stderr).toContain("warning: ASSET_TIMEOUT:");
		} finally {
			server.closeAllConnections();
			server.close();
		}
	});

	it("draws the mention highlight with --mentioned", () => {
		const payload = file("mention.json", { author: { name: "Echo" }, content: "hi" });
		const result = run(["render", payload, "--mentioned", "--format", "html"]);
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("background-color:rgb(248 163 0 / 0.078)");
	});
});
