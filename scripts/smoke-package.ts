/**
 * Pack every public package, install the tarballs into clean consumer projects outside the
 * workspace, and prove they work as dependencies on Node and Bun: ESM imports, type
 * declarations, render, validate, the `previewcord` bin, publint and attw.
 *
 *   bun scripts/smoke-package.ts [--skip-browser]
 */
/* eslint-disable no-console -- script progress is intentional */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGES = ["core", "builders", "png", "validate", "cli"] as const;
const skipBrowser = process.argv.includes("--skip-browser");
const reportPath = process.argv
	.find((arg) => arg.startsWith("--report="))
	?.slice("--report=".length);
const budgets = JSON.parse(await readFile(join(root, "budgets.json"), "utf8")) as {
	cliBundleKB: number;
	packedKB: Record<string, number>;
	cliInstallMB: number;
	mcpJsKB: number;
	coldValidateMs: number;
	coldRenderPngMs: number;
};
const measured: Record<string, number> = {};
const overBudget: string[] = [];

function check(name: string, value: number, limit: number, unit: string): void {
	measured[name] = value;
	const line = `${name}: ${value} ${unit} (budget ${limit} ${unit})`;
	console.log(value <= limit ? `  ok   ${line}` : `  OVER ${line}`);
	if (value > limit) overBudget.push(line);
}

async function directoryBytes(path: string): Promise<number> {
	let total = 0;
	for (const entry of await readdir(path, { withFileTypes: true })) {
		const full = join(path, entry.name);
		if (entry.isDirectory()) total += await directoryBytes(full);
		else if (entry.isFile()) total += (await stat(full)).size;
	}
	return total;
}

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)]!;
}

function timeColdRuns(args: string[], cwd: string, runs: number): number {
	const samples: number[] = [];
	for (let i = 0; i < runs; i++) {
		const started = performance.now();
		run("node", args, cwd);
		samples.push(Math.round(performance.now() - started));
	}
	return median(samples);
}
const temporary = await mkdtemp(join(tmpdir(), "previewcord-smoke-"));

function run(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = {}): string {
	const result = spawnSync(command, args, {
		cwd,
		encoding: "utf8",
		env: { ...process.env, ...env },
	});
	if (result.status !== 0) {
		throw new Error(
			`${command} ${args.join(" ")} failed (${result.status})\n${result.stdout}\n${result.stderr}`,
		);
	}
	return result.stdout;
}

async function consumer(name: string, dependencies: Record<string, string>): Promise<string> {
	const directory = join(temporary, name);
	await mkdir(directory);
	await writeFile(
		join(directory, "package.json"),
		JSON.stringify({
			name,
			private: true,
			type: "module",
			dependencies,
			// Siblings are not published; resolve them to the tarballs under test.
			overrides: Object.fromEntries(
				Object.entries(tarballs).map(([pkg, path]) => [pkg, `file:${path}`]),
			),
			resolutions: Object.fromEntries(
				Object.entries(tarballs).map(([pkg, path]) => [pkg, `file:${path}`]),
			),
		}),
	);
	return directory;
}

const tarballs: Record<string, string> = {};
try {
	const packed = join(temporary, "packed");
	await mkdir(packed);
	for (const name of PACKAGES) {
		const directory = join(root, "packages", name);
		const manifest = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
		// bun pm pack rewrites workspace:* to real versions; npm pack would ship them verbatim.
		const out = run("bun", ["pm", "pack", "--destination", packed, "--quiet"], directory).trim();
		const tarball = out.split("\n").at(-1)!.trim();
		tarballs[manifest.name] = tarball.startsWith("/") ? tarball : join(packed, tarball);
		run("npx", ["--yes", "publint@0.3", tarballs[manifest.name]!, "--strict"], root);
		run(
			"npx",
			[
				"--yes",
				"@arethetypeswrong/cli@0.18",
				tarballs[manifest.name]!,
				"--profile",
				"esm-only",
				"--entrypoints",
				".",
			],
			root,
		);
		console.log(`packed ${manifest.name}: publint and attw clean`);
		check(
			`packedKB.${name}`,
			Math.round((await stat(tarballs[manifest.name]!)).size / 1024),
			budgets.packedKB[name] ?? 0,
			"KB",
		);
	}

	check(
		"cliBundleKB",
		Math.round((await stat(join(root, "packages/cli/dist/src.js"))).size / 1024),
		budgets.cliBundleKB,
		"KB",
	);

	// A validate-only dependency user pulls nothing heavy.
	const light = await consumer("validate-only", {
		"@previewcord/validate": `file:${tarballs["@previewcord/validate"]}`,
	});
	run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts"], light);
	for (const heavy of ["playwright-core", "react-dom", "discord.js"]) {
		if (existsSync(join(light, "node_modules", heavy)))
			throw new Error(`@previewcord/validate pulled ${heavy}`);
	}
	await writeFile(
		join(light, "check.mjs"),
		`import { validatePayload } from "@previewcord/validate";
const r = validatePayload({ embeds: [{ title: "x".repeat(257) }] });
if (r.ok || r.issues[0].path !== "$.embeds[0].title") throw new Error(JSON.stringify(r));
console.log("validate-only consumer ok on " + process.version);`,
	);
	run("node", ["check.mjs"], light);
	console.log("validate-only consumer: no playwright-core, react-dom or discord.js installed");

	const script = `
import assert from "node:assert/strict";
import { render, validate, closeBrowser } from "previewcord";
import { renderMessageToHtml } from "@previewcord/png";
import { normalize } from "@previewcord/builders";
import { validatePayload } from "@previewcord/validate";
const message = { content: "Packed consumer 🎉", embeds: [{ toJSON: () => ({ title: "Builder" }) }] };
assert.equal(validate(message).ok, true);
assert.equal(validatePayload({ content: "x".repeat(2001) }).ok, false);
const standalone = await renderMessageToHtml(normalize(message).message);
assert.ok(standalone.includes("Packed consumer"));
// The emoji comes from the packed Twemoji file, so a tarball without it fails here.
assert.ok(standalone.includes("data:image/svg+xml;base64,"));
const html = await render(message, { format: "html" });
assert.ok(String(html.data).includes("Builder"));
assert.ok(String(html.data).includes("data:image/svg+xml;base64,"));
if (!process.argv.includes("--skip-browser")) {
	try {
		const png = await render(message, { scale: 1 });
		assert.deepEqual([...png.data.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
	} finally { await closeBrowser(); }
}
console.log("consumer ok on " + (globalThis.Bun ? "bun " + Bun.version : "node " + process.version));
`;
	const typed = `
import { render, validate, type PreviewResult, type ValidationResult } from "previewcord";
import type { RenderMessage } from "@previewcord/core";
const message: RenderMessage = { content: "typed" };
const result: ValidationResult = validate(message);
const preview: Promise<PreviewResult> = render(message, { format: "html", theme: "light" });
void result; void preview;
`;
	const all = Object.fromEntries(
		Object.entries(tarballs).map(([pkg, path]) => [pkg, `file:${path}`]),
	);

	const nodeConsumer = await consumer("node-consumer", all);
	run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts"], nodeConsumer);
	await writeFile(join(nodeConsumer, "consume.mjs"), script);
	await writeFile(join(nodeConsumer, "consume.ts"), typed);
	run(
		"node",
		[
			join(root, "node_modules/typescript/bin/tsc"),
			"--noEmit",
			"--strict",
			"--skipLibCheck",
			"--module",
			"NodeNext",
			"--moduleResolution",
			"NodeNext",
			"--target",
			"ES2022",
			"--lib",
			"ES2022,DOM",
			"consume.ts",
		],
		nodeConsumer,
	);
	console.log(
		run("node", ["consume.mjs", ...(skipBrowser ? ["--skip-browser"] : [])], nodeConsumer).trim(),
	);
	await writeFile(join(nodeConsumer, "panel.json"), JSON.stringify({ content: "bin" }));
	const cli = JSON.parse(
		run(
			"npx",
			["previewcord", "render", "panel.json", "-f", "json", "-o", "out.json", "--json"],
			nodeConsumer,
		),
	);
	assert(cli.ok === true, "npx previewcord render failed");
	console.log(
		`npx previewcord ok (node), version ${run("npx", ["previewcord", "--version"], nodeConsumer).trim()}`,
	);

	// What `npx previewcord` installs, and how fast a fresh process answers.
	const cliOnly = await consumer("cli-only", {
		previewcord: `file:${tarballs["previewcord"]}`,
	});
	run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts"], cliOnly);
	check(
		"cliInstallMB",
		Math.round((await directoryBytes(join(cliOnly, "node_modules"))) / 1e5) / 10,
		budgets.cliInstallMB,
		"MB",
	);
	const installed = (await readdir(join(cliOnly, "node_modules"))).filter(
		(n) => !n.startsWith("."),
	);
	assert(
		installed.sort().join() === "playwright-core,previewcord",
		`previewcord must install only playwright-core; got ${installed.join(", ")}`,
	);
	await writeFile(
		join(cliOnly, "panel.json"),
		JSON.stringify({ content: "cold start", embeds: [{ title: "Budget" }] }),
	);
	const bin = join(cliOnly, "node_modules/previewcord/dist/cli.js");
	check(
		"coldValidateMs",
		timeColdRuns([bin, "validate", "panel.json"], cliOnly, 5),
		budgets.coldValidateMs,
		"ms",
	);
	if (!skipBrowser)
		check(
			"coldRenderPngMs",
			timeColdRuns([bin, "render", "panel.json", "-o", "panel.png"], cliOnly, 5),
			budgets.coldRenderPngMs,
			"ms",
		);

	check(
		"mcpJsKB",
		Math.round((await stat(join(dirname(bin), "mcp.js"))).size / 102.4) / 10,
		budgets.mcpJsKB,
		"KB",
	);
	await checkMcp(bin, cliOnly);

	const bunConsumer = await consumer("bun-consumer", all);
	run("bun", ["install", "--ignore-scripts"], bunConsumer);
	await writeFile(join(bunConsumer, "consume.mjs"), script);
	console.log(
		run("bun", ["consume.mjs", ...(skipBrowser ? ["--skip-browser"] : [])], bunConsumer).trim(),
	);
	run("bun", ["x", "previewcord", "validate", join(nodeConsumer, "panel.json")], bunConsumer);
	console.log("bunx previewcord ok (bun)");
	if (reportPath)
		await writeFile(reportPath, `${JSON.stringify({ measured, budgets }, null, 2)}\n`);
	if (overBudget.length > 0) throw new Error(`Over budget:\n${overBudget.join("\n")}`);
	console.log(skipBrowser ? "Package smoke passed (browser skipped)." : "Package smoke passed.");
} finally {
	await rm(temporary, { recursive: true, force: true });
}

/** Drive the packed `previewcord mcp` on Node with the official MCP client. */
async function checkMcp(cli: string, cwd: string): Promise<void> {
	await writeFile(
		join(cwd, "panel.mjs"),
		'import { writeSync } from "node:fs"; writeSync(1, "not protocol"); export default { embeds: [{ title: "x".repeat(257) }] };',
	);
	const client = new Client({ name: "smoke", version: "1.0.0" });
	const env = process.env as Record<string, string>;
	await client.connect(
		new StdioClientTransport({ command: "node", args: [cli, "mcp"], cwd, env, stderr: "ignore" }),
	);
	const call = async (name: string, args: Record<string, unknown>) => {
		const result = await client.callTool({ name, arguments: args });
		const content = result.content as Array<{ type: string; text?: string }>;
		const [summary, details] = content[0]!.text!.split("\n");
		assert(details, `mcp ${name} failed: ${summary}`);
		return { details: JSON.parse(details), types: content.map(({ type }) => type).join() };
	};
	try {
		const { details } = await call("validate_payload", { input: "panel.mjs" });
		assert(
			details.issues[0].code === "EMBED_TITLE_TOO_LONG",
			"mcp validate_payload missed an issue",
		);
		if (!skipBrowser) {
			const preview = await call("render_preview", { input: "panel.json" });
			assert(preview.types === "text,image", "mcp render_preview returned no image");
			assert(existsSync(preview.details.output.path), "mcp render_preview saved no file");
			const change = await call("compare_payloads", { before: "panel.json", after: "panel.mjs" });
			assert(change.details.summary.removed === 1, "mcp compare_payloads returned a wrong summary");
		}
		const { tools } = await client.listTools();
		console.log(`previewcord mcp ok (node): ${tools.map(({ name }) => name).join(", ")}`);
	} finally {
		await client.close();
	}
}

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}
