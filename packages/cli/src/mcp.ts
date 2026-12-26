/* eslint-disable no-console -- stdout carries the protocol, so messages for people go to stderr */
import { fork } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { screenshotHtml } from "@previewcord/png";
import { importPayload, parseJson, type ModuleImporter } from "./input.js";
import {
	closeBrowser,
	compare,
	discordThemes,
	InputError,
	KindMismatchError,
	loadPayload,
	normalize,
	render,
	renderParts,
	resolveAttachments,
	RULES,
	validate,
	type LoadedPayload,
	type PayloadKind,
} from "./index.js";
import { countStatuses, summarize, write, writeParts } from "./output.js";
import { isObject, RPC, RpcError, serveRpc } from "./rpc.js";

/** Newest first. The conformance test checks this list against the official SDK. */
export const PROTOCOL_VERSIONS = [
	"2025-11-25",
	"2025-06-18",
	"2025-03-26",
	"2024-11-05",
	"2024-10-07",
];

const WORKFLOW = `1. Call validate_payload and fix every issue in one pass. Each has a path, a message, a hint and a docs line.
2. Call render_preview and look at the image. Check theme "light" and mobile too when the layout matters.
3. After editing an existing message or modal, call compare_payloads with the old and new versions.
4. Show the user the saved image.`;

const instructions =
	() => `previewcord draws Discord bot messages and modals and checks them against Discord's limits. For any change to what a bot sends:
${WORKFLOW}
Inputs are inline JSON, a .json file, a .js/.mjs/.ts module that exports the payload (discord.js builders work), or git:<rev>:<path>. Relative paths start at ${process.cwd()}. With a shell, the previewcord command does the same work.`;

type Args = Record<string, unknown>;
type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
interface ToolResult {
	content: Content[];
	isError?: boolean;
}

interface Property {
	description: string;
	type?: "string" | "number" | "boolean" | "array";
	enum?: readonly string[];
	minimum?: number;
	maximum?: number;
	items?: { type: "string" };
	minItems?: number;
	maxItems?: number;
	anyOf?: readonly object[];
}

interface Tool {
	name: string;
	title: string;
	description: string;
	inputSchema: {
		type: "object";
		properties: Record<string, Property>;
		required?: string[];
		additionalProperties: false;
	};
	annotations: Record<string, boolean>;
	run(args: Args, signal: AbortSignal): Promise<ToolResult>;
}

const JSON_PAYLOAD = [{ type: "object" }, { type: "array", items: { type: "object" } }];
const SOURCE =
	"A .json file, a .js/.mjs/.ts module (it is run, and its default export or the function it exports gives the payload), or git:<rev>:<path>.";

const SOURCE_PROPERTIES: Record<string, Property> = {
	input: { type: "string", description: `${SOURCE} Pass input or payload, not both.` },
	payload: {
		anyOf: JSON_PAYLOAD,
		description:
			"The payload itself: a message body, a modal, an interaction response { type, data }, a bare embed, or an array of embeds or components.",
	},
	kind: {
		type: "string",
		enum: ["message", "modal"],
		description: "What the payload is. Detected by default.",
	},
};
const FILE_PROPERTIES: Record<string, Property> = {
	export: { type: "string", description: "Named export to read from a module input." },
	files: {
		type: "array",
		items: { type: "string" },
		description:
			"Paths of files the bot uploads with the message, for attachment:// references. Files beside an input file are found without this.",
	},
};
const DRAW_PROPERTIES: Record<string, Property> = {
	theme: { type: "string", enum: discordThemes, description: "Default dark." },
	width: {
		type: "number",
		minimum: 64,
		maximum: 4096,
		description: "Message width in CSS pixels.",
	},
	mobile: { type: "boolean", description: "Draw at a 390px phone width." },
	scale: {
		type: "number",
		minimum: 1,
		maximum: 4,
		description: "Pixels per CSS pixel, default 2.",
	},
	appearance: {
		type: "string",
		enum: ["legacy", "refresh"],
		description: "refresh draws the 2026 rounded controls. Default legacy.",
	},
	open: { type: "string", description: "custom_id of a select menu to draw open." },
	allow_remote: {
		type: "boolean",
		description: "Load images from any host, not only Discord's CDN. For payloads you trust.",
	},
	mentioned: {
		type: "boolean",
		description: "Draw the mention highlight (background and left bar) on the message.",
	},
	asset_timeout_ms: {
		type: "number",
		minimum: 1,
		maximum: 600000,
		description:
			"How long to wait for fonts and images before screenshotting, default 5000. A timeout adds an ASSET_TIMEOUT warning.",
	},
};

/** What is wrong with the arguments, or undefined. Covers only the schema keywords used here. */
function argumentProblem({ inputSchema }: Tool, args: Args): string | undefined {
	const { properties, required = [] } = inputSchema;
	const absent = required.find((name) => args[name] === undefined);
	if (absent) return `${absent} is required.`;
	for (const [name, value] of Object.entries(args)) {
		const rule = properties[name];
		if (!rule) return `Unknown argument ${name}. Use ${Object.keys(properties).join(", ")}.`;
		if (rule.enum && !rule.enum.includes(value as string))
			return `${name} must be one of ${rule.enum.join(", ")}.`;
		if (rule.type === "array") {
			const { minItems = 0, maxItems = Infinity } = rule;
			if (!Array.isArray(value) || value.some((item) => typeof item !== "string"))
				return `${name} must be an array of strings.`;
			if (value.length < minItems || value.length > maxItems)
				return `${name} must have ${minItems} items.`;
		} else if (rule.type && typeof value !== rule.type) return `${name} must be a ${rule.type}.`;
		if (typeof value === "number" && (value < rule.minimum! || value > rule.maximum!))
			return `${name} must be from ${rule.minimum} to ${rule.maximum}.`;
	}
	return undefined;
}

const MODULE_TIMEOUT_MS = 30_000;
const LOAD_MODULE = "--load-module";

/** What the child sends back. A module may send messages of its own, so replies carry a mark. */
interface ModuleReply {
	previewcord: true;
	json?: string;
	error?: { code: string; message: string };
}

/** Aborts when the server is told to stop, so no child or git checkout outlives it. */
const shutdown = new AbortController();
const loading = new Set<Promise<unknown>>();

/**
 * Run a payload module in a child process. This process outlives many edits, and an import here
 * would return the first version of the module, and of everything it imports, every time. A child
 * can also exit, hang or write to stdout without breaking the server.
 */
const importInChild =
	(request: AbortSignal): ModuleImporter =>
	(path, label, exportName = "default") =>
		new Promise((done, fail) => {
			const signal = AbortSignal.any([request, shutdown.signal]);
			if (signal.aborted) return fail(new InputError("MODULE_FAILED", `${label} was cancelled.`));
			const child = fork(fileURLToPath(import.meta.url), [LOAD_MODULE, path, label, exportName], {
				stdio: ["ignore", 2, 2, "ipc"],
			});
			const end = () => {
				clearTimeout(timer);
				signal.removeEventListener("abort", cancel);
				child.kill("SIGKILL");
			};
			const failed = (message: string, code = "MODULE_FAILED") => {
				end();
				fail(new InputError(code, message));
			};
			const cancel = () => failed(`${label} was cancelled.`);
			const timer = setTimeout(
				() => failed(`${label} gave no payload within ${MODULE_TIMEOUT_MS / 1000} seconds.`),
				MODULE_TIMEOUT_MS,
			);
			signal.addEventListener("abort", cancel);
			child.on("message", (reply: ModuleReply) => {
				if (!isObject(reply) || reply.previewcord !== true) return;
				if (reply.error) return failed(reply.error.message, reply.error.code);
				end();
				done(reply.json === undefined ? undefined : JSON.parse(reply.json));
			});
			child.once("error", (error) => failed(`Could not run ${label}: ${error.message}`));
			child.once("exit", () => failed(`${label} exited before giving a payload.`));
		});

async function load(source: unknown, args: Args, signal: AbortSignal): Promise<LoadedPayload> {
	let loaded: LoadedPayload = { payload: source, attachments: {} };
	if (source === "-")
		throw new InputError("BAD_OPTION", "stdin carries the MCP protocol; pass the JSON instead.");
	if (typeof source === "string") {
		const task = loadPayload(source, args.export as string | undefined, importInChild(signal));
		loading.add(task);
		loaded = await task.finally(() => loading.delete(task));
	}
	const files = args.files as string[] | undefined;
	return { ...loaded, attachments: { ...loaded.attachments, ...(files && { files }) } };
}

async function loadOne(args: Args, signal: AbortSignal): Promise<LoadedPayload> {
	if ((args.input === undefined) === (args.payload === undefined))
		throw new InputError("BAD_OPTION", "Pass either input or payload.");
	if (typeof args.payload === "string")
		throw new InputError("BAD_OPTION", "payload is the JSON itself; pass a path as input.");
	return load(args.input ?? args.payload, args, signal);
}

/** Some clients send nested objects as JSON text. */
function parseNested(args: Args): void {
	if (typeof args.payload === "string") args.payload = parseJson(args.payload, "payload");
	for (const side of ["before", "after"]) {
		const value = args[side];
		if (typeof value !== "string" || !/^\s*[{[]/.test(value)) continue;
		try {
			args[side] = JSON.parse(value);
		} catch {
			// A path can start with a bracket too.
		}
	}
}

const drawOptions = ({
	theme,
	width,
	mobile,
	scale,
	appearance,
	open,
	allow_remote,
	mentioned,
	asset_timeout_ms,
}: Args) =>
	({
		...(theme !== undefined && { theme }),
		...(width !== undefined && { width }),
		...(scale !== undefined && { scale }),
		...(appearance !== undefined && { appearance }),
		...(open !== undefined && { open }),
		...(mentioned === true && { mentioned: true }),
		...(asset_timeout_ms !== undefined && { assetTimeoutMs: asset_timeout_ms as number }),
		mobile: mobile === true,
		allowRemote: allow_remote === true,
		installBrowser: process.env.PREVIEWCORD_NO_DOWNLOAD !== "1",
		onInstall: (message: string) => console.error(message),
	}) as Parameters<typeof render>[1] & object;

let ownDirectory: Promise<string> | undefined;
let saved = 0;

/** An isolated export writes manifest.json, a name other tools use too. */
async function refuseForeignManifest(path: string): Promise<void> {
	const existing = await readFile(path, "utf8").catch(() => undefined);
	if (existing === undefined) return;
	let ours = false;
	try {
		const manifest = JSON.parse(existing);
		ours = manifest.layout === "isolated" && Array.isArray(manifest.parts);
	} catch {
		// Not JSON, so not ours.
	}
	if (!ours)
		throw new InputError("BAD_OPTION", `${path} is not from previewcord; pick another folder.`);
}

/** Where to save: output_path, or a new name in PREVIEWCORD_PREVIEW_DIR or this process's temp folder. */
async function outputPath(args: Args, source: unknown, extension: "" | ".png" | ".html") {
	const given = args.output_path as string | undefined;
	if (given !== undefined) {
		// A client may run this tool unasked, so it must not replace a script or a settings file.
		if (extname(given).toLowerCase() !== extension && extension !== "")
			throw new InputError("BAD_OPTION", `output_path must end in ${extension}.`);
		if (extension === "") await refuseForeignManifest(resolve(given, "manifest.json"));
		return resolve(given);
	}
	const dir =
		process.env.PREVIEWCORD_PREVIEW_DIR ||
		(await (ownDirectory ??= mkdtemp(join(tmpdir(), "previewcord-previews-"))));
	// The colon ends the revision in git:<rev>:<path>.
	const file = typeof source === "string" ? source.slice(source.lastIndexOf(":") + 1) : "preview";
	const stem = basename(file, extname(file));
	return resolve(dir, `${stem}-${Date.now()}-${++saved}${extension}`);
}

/** Limits that keep an inline image under what model APIs accept once it is base64. */
const INLINE_BYTES = 3.5 * 1024 * 1024;
const INLINE_SIDE = 7680;

/** The image block, scaled down in Chromium when the PNG is too large to send. */
export async function inlineImage(png: Uint8Array): Promise<{ block: Content; note?: string }> {
	const block = (data: Uint8Array): Content => ({
		type: "image",
		data: Buffer.from(data).toString("base64"),
		mimeType: "image/png",
	});
	const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
	const [width, height] = [view.getUint32(16), view.getUint32(20)];
	const src = `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
	let small = png;
	let factor = Math.min(1, INLINE_SIDE / Math.max(width, height));
	let size = [width, height];
	while (small.byteLength > INLINE_BYTES || Math.max(...size) > INLINE_SIDE) {
		if (small !== png) factor *= Math.min(0.9, Math.sqrt(INLINE_BYTES / small.byteLength));
		else if (factor === 1) factor = Math.sqrt(INLINE_BYTES / png.byteLength);
		size = [width, height].map((side) => Math.max(1, Math.floor(side * factor)));
		const box = `width:${size[0]}px;height:${size[1]}px;display:block`;
		small = await screenshotHtml(
			`<!DOCTYPE html><body style="margin:0"><div id="root" style="${box}"><img style="${box}" src="${src}"></div>`,
			{ deviceScaleFactor: 1, viewportWidth: size[0]! },
		);
	}
	return {
		block: block(small),
		...(small !== png && {
			note: `The image shown here is a ${size.join("x")} px copy; the saved file is ${width}x${height} px.`,
		}),
	};
}

/** One line to read, then the details as JSON on the next line. */
const text = (summary: string, details: object): Content => ({
	type: "text",
	text: `${summary}\n${JSON.stringify(details)}`,
});

const headline = (validation: Parameters<typeof summarize>[0]) =>
	summarize(validation).split("\n")[0]!.replace(/:$/, ".");

const TOOLS: Tool[] = [
	{
		name: "render_preview",
		title: "Render a Discord preview",
		description:
			"Draw a Discord bot message or modal and check it against Discord's limits in one call. Returns the validation issues, the path of the saved file and the image.",
		inputSchema: {
			type: "object",
			properties: {
				...SOURCE_PROPERTIES,
				...FILE_PROPERTIES,
				...DRAW_PROPERTIES,
				layout: {
					type: "string",
					enum: ["joined", "isolated"],
					description:
						"joined (default): one image. isolated: one file per part plus manifest.json, returned as paths.",
				},
				format: {
					type: "string",
					enum: ["png", "html"],
					description: "Default png. html saves a standalone page and needs no browser.",
				},
				output_path: {
					type: "string",
					description:
						"Where to save: a .png or .html file, or a folder for isolated. Default: a new file in a temporary folder.",
				},
				strict: { type: "boolean", description: "Report validation errors as a tool error." },
			},
			additionalProperties: false,
		},
		annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
		async run(args, signal) {
			const { payload, attachments } = await loadOne(args, signal);
			const format = (args.format ?? "png") as "png" | "html";
			const isolated = args.layout === "isolated";
			const path = await outputPath(args, args.input, isolated ? "" : `.${format}`);
			const options = { ...drawOptions(args), ...attachments, format };
			const result = await (isolated ? renderParts : render)(payload, options);
			const { kind, validation, notes } = result;
			for (const warning of result.warnings)
				notes.push(`warning: ${warning.code}: ${warning.message}`);
			if (args.kind !== undefined && args.kind !== kind)
				throw new KindMismatchError(
					`kind is ${args.kind as string}, but the payload is a ${kind}.`,
				);

			const content: Content[] = [];
			let output: Record<string, unknown>;
			if ("parts" in result) {
				const files = await writeParts(path, result.parts, format, {
					kind,
					layout: "isolated",
					format,
				});
				output = { format, layout: "isolated", dir: path, files };
			} else {
				await write(path, result.data);
				output = { format, layout: "joined", path, ...result.size };
				if (format === "png") {
					const { block, note } = await inlineImage(result.data as Uint8Array);
					content.push(block);
					if (note) notes.push(note);
				}
			}
			const next = validation.ok
				? "Show the user the saved file."
				: "Fix every error below, then render again.";
			content.unshift(
				text(`${headline(validation)} Saved ${path}. ${next}`, { kind, output, validation, notes }),
			);
			return { content, ...(args.strict === true && !validation.ok && { isError: true }) };
		},
	},
	{
		name: "validate_payload",
		title: "Validate a Discord payload",
		description:
			"Check a Discord bot message or modal against Discord's documented limits, without drawing it. Returns every issue with its code, JSON path, message, fix hint and docs line.",
		inputSchema: {
			type: "object",
			properties: { ...SOURCE_PROPERTIES, ...FILE_PROPERTIES },
			additionalProperties: false,
		},
		annotations: { readOnlyHint: true, openWorldHint: false },
		async run(args, signal) {
			const { payload, attachments } = await loadOne(args, signal);
			const normalized = normalize(payload);
			const { names } = await resolveAttachments(normalized, attachments);
			const validation = validate(payload, args.kind as PayloadKind | undefined, {
				attachments: names,
			});
			return {
				content: [text(headline(validation), { ...validation, notes: normalized.notes })],
			};
		},
	},
	{
		name: "compare_payloads",
		title: "Compare two Discord payloads",
		description:
			"Show what an edit did to a Discord message or modal: a before and after image, and each part's status (added, removed, changed, unchanged) by JSON path.",
		inputSchema: {
			type: "object",
			properties: {
				before: {
					anyOf: [{ type: "string" }, ...JSON_PAYLOAD],
					description: `The old version: inline JSON, or a source. ${SOURCE}`,
				},
				after: {
					anyOf: [{ type: "string" }, ...JSON_PAYLOAD],
					description: "The new version, in the same forms.",
				},
				...FILE_PROPERTIES,
				...DRAW_PROPERTIES,
				layout: {
					type: "string",
					enum: ["joined", "isolated"],
					description:
						"joined (default): one image. isolated: one image per part plus manifest.json, returned as paths.",
				},
				title: { type: "string", description: "Heading above the image. None by default." },
				labels: {
					type: "array",
					items: { type: "string" },
					minItems: 2,
					maxItems: 2,
					description: "Names of the two sides. Default Before and After.",
				},
				highlight: {
					type: "boolean",
					description: "Outline what changed. Default: only in the isolated layout.",
				},
				output_path: {
					type: "string",
					description:
						"Where to save: a .png file, or a folder for isolated. Default: a new file in a temporary folder.",
				},
			},
			required: ["before", "after"],
			additionalProperties: false,
		},
		annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
		async run(args, signal) {
			const before = await load(args.before, args, signal);
			const after = await load(args.after, args, signal);
			const layout = (args.layout ?? "joined") as "joined" | "isolated";
			const isolated = layout === "isolated";
			const source = typeof args.after === "string" ? args.after : args.before;
			const path = await outputPath(args, source, isolated ? "" : ".png");
			const result = await compare(before.payload, after.payload, {
				...drawOptions(args),
				layout,
				...(args.title !== undefined && { title: args.title as string }),
				...(args.labels !== undefined && { labels: args.labels as [string, string] }),
				...(args.highlight !== undefined && { highlight: args.highlight as boolean }),
				beforeAttachments: before.attachments,
				afterAttachments: after.attachments,
			});
			const { kind, validation, notes } = result;
			for (const warning of result.warnings)
				notes.push(`warning: ${warning.code}: ${warning.message}`);
			const content: Content[] = [];
			let output: Record<string, unknown>;
			if (isolated) {
				const files = await writeParts(
					path,
					result.parts.map((part) => ({ ...part, data: part.data!, suffix: part.status })),
					"png",
					{ kind, layout, format: "png" },
				);
				output = { format: "png", layout, dir: path, files };
			} else {
				await write(path, result.data!);
				output = { format: "png", layout, path, ...result.size };
				const { block, note } = await inlineImage(result.data!);
				content.push(block);
				if (note) notes.push(note);
			}
			const summary = countStatuses(result.parts);
			const parts = result.parts.map(({ data: _data, size, ...part }) => ({ ...part, ...size }));
			const counts = Object.entries(summary).map(([status, count]) => `${count} ${status}`);
			content.unshift(
				text(`${counts.join(", ")}. After: ${headline(validation.after)} Saved ${path}.`, {
					kind,
					output,
					summary,
					parts,
					validation,
					notes,
				}),
			);
			return { content };
		},
	},
	{
		name: "list_rules",
		title: "List validation rules",
		description: "List the rules validate_payload checks, each with its code and docs line.",
		inputSchema: {
			type: "object",
			properties: {
				query: {
					type: "string",
					description: "Keep only rules whose code or summary has this text.",
				},
			},
			additionalProperties: false,
		},
		annotations: { readOnlyHint: true, openWorldHint: false },
		async run({ query = "" }) {
			const wanted = (query as string).toLowerCase();
			const rules = RULES.filter(({ code, summary }) =>
				`${code} ${summary}`.toLowerCase().includes(wanted),
			);
			return { content: [text(`${rules.length} rule(s).`, { rules })] };
		},
	},
];

const PROMPT = {
	name: "design_discord_ui",
	title: "Design a Discord message or modal",
	description: "Build a Discord bot message or modal, check it and show a preview.",
	arguments: [
		{ name: "request", description: "What the message or modal is for.", required: true },
	],
};

/** Close Chromium when it has not been used for this long; the next render starts it again. */
const BROWSER_IDLE_MS = 5 * 60_000;

function createHandler(version: string) {
	let queue: Promise<unknown> = Promise.resolve();
	let idle: NodeJS.Timeout | undefined;

	async function run(tool: Tool, args: Args, signal: AbortSignal): Promise<ToolResult> {
		if (signal.aborted || shutdown.signal.aborted) return { content: [] };
		clearTimeout(idle);
		try {
			parseNested(args);
			const problem = argumentProblem(tool, args);
			if (problem) throw new InputError("BAD_OPTION", problem);
			return await tool.run(args, signal);
		} catch (error) {
			const { code = "RENDER_FAILED", message } = error as Error & { code?: string };
			return { content: [{ type: "text", text: `${code}: ${message}` }], isError: true };
		} finally {
			idle = setTimeout(() => void closeBrowser(), BROWSER_IDLE_MS).unref();
		}
	}

	function callTool(params: Args, signal: AbortSignal) {
		const tool = TOOLS.find(({ name }) => name === params.name);
		if (!tool) throw new RpcError(RPC.invalidParams, `Unknown tool: ${String(params.name)}`);
		const args = Object.fromEntries(
			Object.entries(isObject(params.arguments) ? params.arguments : {}).filter(
				([, value]) => value !== null,
			),
		);
		// One at a time: each render can hold a large page in memory.
		const result = queue.then(() => run(tool, args, signal));
		queue = result;
		return result;
	}

	return (method: string, params: Args, signal: AbortSignal): unknown => {
		switch (method) {
			case "initialize":
				return {
					protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion as string)
						? params.protocolVersion
						: PROTOCOL_VERSIONS[0],
					capabilities: { tools: {}, prompts: {} },
					serverInfo: { name: "previewcord", version },
					instructions: instructions(),
				};
			case "ping":
				return {};
			case "tools/list":
				return { tools: TOOLS.map(({ run: _run, ...tool }) => tool) };
			case "tools/call":
				return callTool(params, signal);
			case "prompts/list":
				return { prompts: [PROMPT] };
			case "prompts/get": {
				if (params.name !== PROMPT.name)
					throw new RpcError(RPC.invalidParams, `Unknown prompt: ${String(params.name)}`);
				const request = isObject(params.arguments) && params.arguments.request;
				if (typeof request !== "string" || request.trim() === "")
					throw new RpcError(RPC.invalidParams, "The request argument is required.");
				const message = `Design this for a Discord bot: ${request}\n\nWrite the payload, then:\n${WORKFLOW}`;
				return {
					description: PROMPT.description,
					messages: [{ role: "user", content: { type: "text", text: message } }],
				};
			}
			default:
				throw new RpcError(RPC.unknownMethod, `Unknown method: ${method}`);
		}
	};
}

/** Send anything this process prints to stderr, and return the real stdout writer. */
function claimStdout(): (line: string) => void {
	const send = process.stdout.write.bind(process.stdout);
	process.stdout.write = process.stderr.write.bind(process.stderr);
	console.log = console.info = console.debug = console.error;
	return (line) => void send(`${line}\n`);
}

/** The official client kills a server that is still running 2 seconds after SIGTERM. */
const SHUTDOWN_MS = 1500;

async function stop(exitCode: number): Promise<void> {
	shutdown.abort();
	await Promise.race([
		Promise.allSettled([closeBrowser(), ...loading]),
		new Promise((done) => setTimeout(done, SHUTDOWN_MS)),
	]);
	process.exit(exitCode);
}

/** Serve MCP on stdin and stdout until the client closes stdin. */
export async function serveMcp(version: string): Promise<void> {
	const send = claimStdout();
	// Playwright's own handler closes Chromium on these signals but leaves this process running.
	process.once("SIGINT", () => void stop(130));
	process.once("SIGTERM", () => void stop(143));
	process.once("SIGHUP", () => void stop(129));
	if (process.stdin.isTTY)
		console.error("previewcord MCP server on stdio. An MCP client starts this; Ctrl+C stops it.");
	await serveRpc(process.stdin, send, createHandler(version));
}

if (process.argv[2] === LOAD_MODULE && process.send) {
	const [path, label, exportName] = process.argv.slice(3) as [string, string, string];
	const reply = (body: Omit<ModuleReply, "previewcord">) =>
		process.send!({ previewcord: true, ...body } satisfies ModuleReply);
	process.once("disconnect", () => process.exit());
	process.once("uncaughtException", (error) =>
		reply({ error: { code: "MODULE_FAILED", message: `${label} failed: ${error.message}` } }),
	);
	try {
		reply({ json: JSON.stringify(await importPayload(path, label, exportName)) });
	} catch (error) {
		const { code = "MODULE_FAILED", message = String(error) } = error as Error & { code?: string };
		reply({ error: { code, message } });
	}
}
