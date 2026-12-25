#!/usr/bin/env node
/* eslint-disable no-console -- a CLI writes to stdout and stderr on purpose */
import { mkdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, resolve } from "node:path";
import { parseArgs } from "node:util";
import pkg from "../package.json" with { type: "json" };
import {
	AttachmentReadError,
	BrowserDepsMissingError,
	BrowserNotFoundError,
	InputError,
	KindMismatchError,
	PayloadShapeError,
	RULES,
	closeBrowser,
	compare,
	discordThemes,
	downloadFonts,
	FONT_FAMILIES,
	FontDownloadError,
	formatIssues,
	loadPayload,
	normalize,
	render,
	renderParts,
	resolveAttachments,
	validate,
	type OutputFormat,
	type PayloadKind,
	type PreviewPart,
	type ValidationResult,
} from "./index.js";
import { DEMO } from "./demo.js";
import { formatDoctor, runDoctor } from "./doctor.js";

/** Stable exit codes; documented in --help, the README and SKILL.md. */
export const EXIT = {
	ok: 0,
	invalid: 1,
	usage: 2,
	input: 3,
	render: 4,
	output: 5,
	font: 6,
} as const;

const HELP = `previewcord ${pkg.version}: preview and validate Discord bot messages and modals.

Usage:
  previewcord demo                         Draw a built-in example to preview.png
  previewcord render [input] [options]     Render a message or modal to PNG, HTML or JSON
  previewcord compare <before> <after>     Show what a change did, side by side
  previewcord validate [input] [options]   Check a payload against Discord's documented limits
  previewcord fonts [--force] [--json]     Download Discord's gg sans and gg mono into the user cache
  previewcord doctor [--json]              Check Node, browser and font cache; print the fix for what is missing
  previewcord rules [--json]               List every validation rule with its docs line

Input:
  A .json file, a .js/.mjs/.ts/.mts module (default export, or --export <name>; a function
  is called), or JSON on stdin when the input is omitted or "-". Accepts a message body,
  a modal, an interaction response { type, data }, a bare embed, an array of embeds or
  components, and discord.js builders anywhere inside them. git:<rev>:<path> reads a
  payload file or module as it was at a commit, such as git:HEAD~1:panels/ticket.json.

Render options:
  -o, --out <path>         Output file ("-" for stdout). Default: <input>.png, or
                           preview.png for stdin; html and json default to stdout
  -f, --format <fmt>       png (default), html or json (the resolved Discord API body)
      --theme <name>       ${discordThemes.map((theme) => (theme === "dark" ? "dark (default)" : theme)).join(", ")}
      --width <px>         Message width in CSS pixels
      --mobile             390px phone viewport
      --scale <n>          PNG device scale factor, 1-4 (default 2)
      --appearance <name>  legacy (default) or refresh (2026 rounded controls)
      --open <custom_id>   Draw that select menu open, with its options
      --layout <name>      joined (default): one image of the whole message or modal.
                           isolated: one image per part (content, attachments, each
                           embed, poll, each top-level component, reactions, the
                           modal, the open option list) in the -o directory
                           (default <input>-parts/), plus manifest.json mapping
                           each file to its JSON path
      --allow-remote       Let images load from any host (trusted input only)
      --strict             Exit 1 when validation finds errors (render still writes)

Compare options (plus the render options above):
      --layout <name>      joined (default): one before/after image, <after>-compare.png.
                           isolated: one before/after image per part, matched by JSON
                           path, in the -o directory (default <after>-compare/), with
                           each part's status (added, removed, changed, unchanged)
      --title <text>       Heading above the image (none by default; --no-title drops it)
      --labels <a,b>       Names of the two sides (default "Before,After"); --no-labels
      --highlight          Outline what changed (default for isolated); --no-highlight

Fonts options:
      --force              Download every face again even when it is already cached

Common options:
      --file <path>        A file the bot uploads with the message, for attachment://
                           references and message attachments. Repeatable. Referenced
                           files beside the payload file are found without it
      --json               Print one JSON result on stdout (errors too)
      --kind <kind>        message or modal (default: detected)
      --export <name>      Named export to read from a module input
  -h, --help               Show this help
  -v, --version            Print the version

Exit codes:
  0  success (validate: no errors)
  1  validation errors (validate, or render --strict), or doctor found a missing requirement
  2  bad command line
  3  input problem: missing file, bad JSON, module failed, unrecognized payload
  4  render problem: no browser could launch, page failed
  5  output could not be written
  6  font download failed: offline, HTTP error, wrong content type or bad font

Fonts:
  Discord's gg sans and gg mono are not bundled. "previewcord fonts" downloads them from
  Discord's web client into a per-user cache; rendering picks them up automatically.

Environment:
  PREVIEWCORD_CHROME   Chrome/Chromium/Edge binary to use for PNG output
  PREVIEWCORD_NO_DOWNLOAD=1  Never download a browser; fail with exit 4 instead
  PREVIEWCORD_FONT_DIR  Where downloaded fonts are cached (default: per-user cache)
  PREVIEWCORD_FONT_ORIGIN  Discord origin to fetch fonts from (default https://discord.com)

Examples:
  previewcord render panel.json                      # writes panel.png
  previewcord render panel.ts --format html -o panel.html
  echo '{"content":"hi"}' | previewcord render - -o hi.png --json
  previewcord compare git:HEAD:panel.json panel.json # what my edit did
  previewcord validate modal.json --json
  previewcord fonts                                   # cache Discord's gg sans and gg mono

Guide with example payloads:
  https://github.com/fearandesire/previewcord/blob/main/skills/previewcord/SKILL.md
`;

class CliError extends Error {
	constructor(
		readonly code: string,
		message: string,
		readonly exitCode: number,
	) {
		super(message);
	}
}

async function loadInput(
	input: string | undefined,
	exportName: string | undefined,
	files?: string[],
) {
	const { payload, attachments } = await loadPayload(input, exportName);
	return { payload, attachments: { ...attachments, ...(files && { files }) } };
}

function oneOf<T extends string>(
	name: string,
	value: string | undefined,
	allowed: readonly T[],
): T | undefined {
	if (value === undefined) return undefined;
	if ((allowed as readonly string[]).includes(value)) return value as T;
	throw new CliError(
		"BAD_OPTION",
		`--${name} must be one of ${allowed.join(", ")}; got "${value}".`,
		EXIT.usage,
	);
}

function number(
	name: string,
	value: string | undefined,
	min: number,
	max: number,
): number | undefined {
	if (value === undefined) return undefined;
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || parsed < min || parsed > max)
		throw new CliError(
			"BAD_OPTION",
			`--${name} must be a number from ${min} to ${max}; got "${value}".`,
			EXIT.usage,
		);
	return parsed;
}

function summarize(validation: ValidationResult): string {
	const errors = validation.issues.filter((issue) => issue.severity === "error").length;
	const warnings = validation.issues.length - errors;
	if (validation.issues.length === 0) return `Valid ${validation.kind}: no issues.`;
	return `${errors} error(s), ${warnings} warning(s):\n${formatIssues(validation)}`;
}

async function main(argv: string[]): Promise<number> {
	let parsed;
	try {
		parsed = parseArgs({
			args: argv,
			allowPositionals: true,
			options: {
				out: { type: "string", short: "o" },
				format: { type: "string", short: "f" },
				theme: { type: "string" },
				width: { type: "string" },
				mobile: { type: "boolean" },
				scale: { type: "string" },
				appearance: { type: "string" },
				open: { type: "string" },
				file: { type: "string", multiple: true },
				title: { type: "string" },
				"no-title": { type: "boolean" },
				labels: { type: "string" },
				"no-labels": { type: "boolean" },
				highlight: { type: "boolean" },
				"no-highlight": { type: "boolean" },
				layout: { type: "string" },
				"allow-remote": { type: "boolean" },
				strict: { type: "boolean" },
				force: { type: "boolean" },
				json: { type: "boolean" },
				kind: { type: "string" },
				export: { type: "string" },
				help: { type: "boolean", short: "h" },
				version: { type: "boolean", short: "v" },
			},
		});
	} catch (error) {
		const command = argv.find((arg) => !arg.startsWith("-")) ?? "render";
		return fail(
			command,
			argv.includes("--json"),
			new CliError(
				"BAD_OPTION",
				`${(error as Error).message.split(/\.\s+(?:To specify|Did you)/)[0]}. Run previewcord --help for the options.`,
				EXIT.usage,
			),
		);
	}
	const { values, positionals } = parsed;
	const json = values.json === true;
	const [command, ...rest] = positionals;

	if (values.version) {
		console.log(pkg.version);
		return EXIT.ok;
	}
	if (values.help || command === undefined || command === "help") {
		console.log(HELP);
		return command === undefined && !values.help ? EXIT.usage : EXIT.ok;
	}

	try {
		if (command === "rules") {
			if (json) console.log(JSON.stringify({ ok: true, command, rules: RULES }));
			else
				for (const rule of RULES)
					console.log(
						`${rule.code.padEnd(40)} ${rule.severity.padEnd(7)} ${rule.summary}  [${rule.docs}]`,
					);
			return EXIT.ok;
		}
		if (command === "doctor") {
			if (rest.length > 0)
				throw new CliError(
					"BAD_OPTION",
					`doctor takes no input; got ${rest.join(" ")}.`,
					EXIT.usage,
				);
			const report = await runDoctor();
			if (json) console.log(JSON.stringify(report));
			else console.log(formatDoctor(report));
			return report.ok ? EXIT.ok : EXIT.invalid;
		}
		if (command === "fonts") {
			if (rest.length > 0)
				throw new CliError(
					"BAD_OPTION",
					`fonts takes no input; got ${rest.join(" ")}.`,
					EXIT.usage,
				);
			const started = performance.now();
			let result;
			try {
				result = await downloadFonts({
					force: values.force === true,
					...(json ? {} : { onProgress: (message: string) => console.error(message) }),
				});
			} catch (error) {
				if (error instanceof FontDownloadError)
					throw new CliError(error.code, error.message, EXIT.font);
				throw error;
			}
			const families = FONT_FAMILIES.filter((family) =>
				result.faces.some((face) => face.family === family),
			);
			const summary =
				result.downloaded > 0
					? `Cached ${result.faces.length} font face(s) (${families.join(", ")}) in ${result.dir}: downloaded ${result.downloaded}, reused ${result.cached}, ${formatBytes(result.bytes)}.`
					: `Discord's fonts are already cached in ${result.dir} (${result.faces.length} face(s), ${families.join(", ")}, ${formatBytes(result.bytes)}).`;
			if (json) {
				console.log(
					JSON.stringify({
						ok: true,
						command,
						dir: result.dir,
						manifest: result.manifest,
						source: result.source,
						families,
						faces: result.faces,
						downloaded: result.downloaded,
						cached: result.cached,
						bytes: result.bytes,
						remove: result.remove,
						durationMs: Math.round(performance.now() - started),
					}),
				);
			} else {
				console.log(summary);
				console.log(`Rendering picks these up automatically. To remove them: ${result.remove}`);
				console.log("The fonts belong to Discord Inc. and are not redistributed by previewcord.");
			}
			return EXIT.ok;
		}
		const demo = command === "demo";
		if (!demo && command !== "render" && command !== "validate" && command !== "compare")
			throw new CliError(
				"UNKNOWN_COMMAND",
				/^-$|\/|\.([cm]?[jt]sx?|json)$/i.test(command)
					? `Missing a command before "${command}". Try: previewcord ${rest.length === 1 ? "compare" : "render"} ${[command, ...rest].join(" ")}`
					: `Unknown command "${command}". Use demo, render, compare, validate, fonts, rules or doctor.`,
				EXIT.usage,
			);
		if (command === "compare" && rest.length !== 2)
			throw new CliError(
				"BAD_OPTION",
				`compare takes two inputs, before and after; got ${rest.length}.`,
				EXIT.usage,
			);
		if (command !== "compare" && rest.length > 1)
			throw new CliError(
				"BAD_OPTION",
				`Expected one input, got ${rest.length}: ${rest.join(" ")}. Use -o for the output path.`,
				EXIT.usage,
			);

		if (demo && rest.length > 0)
			throw new CliError("BAD_OPTION", "demo takes no input.", EXIT.usage);

		const input = rest[0];
		const kind = oneOf<PayloadKind>("kind", values.kind, ["message", "modal"]);
		const started = performance.now();

		if (command === "validate") {
			const { payload, attachments } = await loadInput(input, values.export, values.file);
			const { validation, notes } = await guardInput(async () => {
				const normalized = normalize(payload);
				const { names } = await resolveAttachments(normalized, attachments);
				return {
					validation: validate(payload, kind, { attachments: names }),
					notes: normalized.notes,
				};
			});
			if (json) console.log(JSON.stringify({ command, ...validation, notes }));
			else {
				console.log(summarize(validation));
				for (const note of notes) console.error(`note: ${note}`);
			}
			return validation.ok ? EXIT.ok : EXIT.invalid;
		}

		const format = oneOf<OutputFormat>("format", values.format, ["png", "html", "json"]) ?? "png";
		const theme = oneOf("theme", values.theme, discordThemes);
		const appearance = oneOf("appearance", values.appearance, ["legacy", "refresh"] as const);
		const width = number("width", values.width, 64, 4096);
		const scale = number("scale", values.scale, 1, 4);
		const layout = oneOf("layout", values.layout, ["joined", "isolated"] as const) ?? "joined";
		const renderOptions = {
			...(theme && { theme }),
			...(appearance && { appearance }),
			...(width !== undefined && { width }),
			...(scale !== undefined && { scale }),
			...(values.open !== undefined && { open: values.open }),
			mobile: values.mobile === true,
			allowRemote: values["allow-remote"] === true,
			installBrowser: process.env.PREVIEWCORD_NO_DOWNLOAD !== "1",
			onInstall: (message: string) => console.error(message),
		};

		if (command === "compare") {
			if (values.format !== undefined && format !== "png")
				throw new CliError("BAD_OPTION", "compare writes png only.", EXIT.usage);
			const [beforeInput, afterInput] = rest as [string, string];
			if (beforeInput === "-" && afterInput === "-")
				throw new CliError("BAD_OPTION", "Only one side can be stdin.", EXIT.usage);
			if (values.out === "-" && (json || layout === "isolated"))
				throw new CliError(
					"BAD_OPTION",
					json
						? "--json prints the result on stdout; pass -o <file> for the output."
						: "--layout isolated writes several files; pass a directory to -o.",
					EXIT.usage,
				);
			const labels = values["no-labels"] ? (false as const) : pair(values.labels);
			const before = await loadInput(beforeInput, values.export, values.file);
			const after = await loadInput(afterInput, values.export, values.file);
			const result = await guardRender(() =>
				compare(before.payload, after.payload, {
					...renderOptions,
					layout,
					...(values.title && !values["no-title"] && { title: values.title }),
					...(labels !== undefined && { labels }),
					...((values.highlight || values["no-highlight"]) && {
						highlight: values["no-highlight"] !== true,
					}),
					beforeAttachments: before.attachments,
					afterAttachments: after.attachments,
				}),
			);
			assertKind(kind, result.kind);
			const file = [afterInput, beforeInput].find((i) => i !== "-" && !i.startsWith("git:"));
			const stem = file
				? resolve(dirname(file), `${basename(file, extname(file))}-compare`)
				: resolve("compare");
			const out = resolve(values.out ?? (layout === "joined" ? `${stem}.png` : stem));
			const parts = result.parts.map(({ data: _data, size, ...part }) => ({ ...part, ...size }));
			let output: Record<string, unknown>;
			if (layout === "joined") {
				if (values.out === "-") process.stdout.write(result.data!);
				else await write(out, result.data!);
				output = { format, layout, path: out, bytes: result.data!.byteLength, ...result.size };
			} else {
				const files = await writeParts(
					out,
					result.parts.map((part) => ({ ...part, data: part.data!, suffix: part.status })),
					format,
					{ kind: result.kind, layout, format },
				);
				output = { format, layout, dir: out, manifest: resolve(out, "manifest.json"), files };
			}
			const summary: Record<string, number> = { added: 0, removed: 0, changed: 0, unchanged: 0 };
			for (const part of parts) summary[part.status]!++;
			const exitCode = values.strict && !result.validation.after.ok ? EXIT.invalid : EXIT.ok;
			if (json)
				console.log(
					JSON.stringify({
						ok: exitCode === EXIT.ok,
						command,
						kind: result.kind,
						output,
						summary,
						parts,
						validation: result.validation,
						notes: result.notes,
						durationMs: Math.round(performance.now() - started),
					}),
				);
			else {
				const log = values.out === "-" ? console.error : console.log;
				log(
					`${values.out === "-" ? "Compared" : `Wrote ${out}`} (${Object.entries(summary)
						.filter(([, count]) => count > 0)
						.map(([status, count]) => `${count} ${status}`)
						.join(", ")})`,
				);
				for (const part of parts)
					if (part.status !== "unchanged")
						log(`  ${part.status.padEnd(9)} ${part.path}  (${part.label})`);
				for (const note of result.notes) console.error(`note: ${note}`);
				if (result.validation.after.issues.length > 0)
					console.error(`after: ${summarize(result.validation.after)}`);
			}
			return exitCode;
		}

		const { payload, attachments } = demo
			? { payload: DEMO, attachments: {} }
			: await loadInput(input, values.export, values.file);
		Object.assign(renderOptions, attachments);
		if (layout === "isolated") {
			if (values.out === "-")
				throw new CliError(
					"BAD_OPTION",
					"--layout isolated writes several files; pass a directory to -o.",
					EXIT.usage,
				);
			if (format === "json")
				throw new CliError(
					"BAD_OPTION",
					"--layout isolated writes png or html files; use --format png or html.",
					EXIT.usage,
				);
			const result = await guardRender(() => renderParts(payload, { ...renderOptions, format }));
			assertKind(kind, result.kind);
			const dir = resolve(values.out ?? `${outputStem(input)}-parts`);
			const files = await writeParts(dir, result.parts, format, {
				kind: result.kind,
				layout,
				format,
			});
			const exitCode = values.strict && !result.validation.ok ? EXIT.invalid : EXIT.ok;
			if (json) {
				console.log(
					JSON.stringify({
						ok: exitCode === EXIT.ok,
						command,
						kind: result.kind,
						output: { format, layout, dir, manifest: resolve(dir, "manifest.json"), files },
						validation: result.validation,
						notes: result.notes,
						durationMs: Math.round(performance.now() - started),
					}),
				);
			} else {
				console.log(`Wrote ${files.length} part(s) and manifest.json to ${dir}`);
				for (const part of files) console.log(`  ${part.file}  ${part.path}  (${part.label})`);
				for (const note of result.notes) console.error(`note: ${note}`);
				if (result.validation.issues.length > 0) console.error(summarize(result.validation));
			}
			return exitCode;
		}

		const result = await guardRender(() => render(payload, { ...renderOptions, format }));
		assertKind(kind, result.kind);

		const defaultOut = format === "png" ? `${outputStem(input)}.png` : "-";
		const out = values.out ?? defaultOut;
		if (out === "-" && json)
			throw new CliError(
				"BAD_OPTION",
				"--json prints the result on stdout; pass -o <file> for the output.",
				EXIT.usage,
			);
		let path: string | undefined;
		try {
			if (out === "-") process.stdout.write(result.data);
			else {
				path = resolve(out);
				await mkdir(dirname(path), { recursive: true });
				await writeFile(path, result.data);
			}
		} catch (error) {
			throw new CliError(
				"OUTPUT_FAILED",
				`Could not write ${out}: ${(error as Error).message}`,
				EXIT.output,
			);
		}

		const exitCode = values.strict && !result.validation.ok ? EXIT.invalid : EXIT.ok;
		const bytes =
			typeof result.data === "string" ? Buffer.byteLength(result.data) : result.data.byteLength;
		if (json) {
			console.log(
				JSON.stringify({
					ok: exitCode === EXIT.ok,
					command,
					kind: result.kind,
					output: { format, path: path ?? null, bytes, ...(result.size && result.size) },
					validation: result.validation,
					notes: result.notes,
					durationMs: Math.round(performance.now() - started),
				}),
			);
		} else {
			const log = out === "-" ? console.error : console.log;
			if (path)
				log(
					`Wrote ${path} (${result.size ? `${result.size.width}x${result.size.height}, ` : ""}${bytes} bytes)`,
				);
			for (const note of result.notes) console.error(`note: ${note}`);
			if (result.validation.issues.length > 0) console.error(summarize(result.validation));
			if (demo)
				log("Next, draw your own: npx -y previewcord render message.json (--help lists the rest)");
		}
		return exitCode;
	} catch (error) {
		return fail(command, json, error);
	} finally {
		await closeBrowser();
	}
}

/** Default output name: beside the input file, or in the working directory for stdin and git inputs. */
function outputStem(input: string | undefined): string {
	if (input === undefined || input === "-") return "preview";
	if (input.startsWith("git:"))
		return basename(input.slice(input.lastIndexOf(":") + 1), extname(input));
	return resolve(dirname(input), basename(input, extname(input)));
}

async function write(path: string, data: Uint8Array | string): Promise<void> {
	try {
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, data);
	} catch (error) {
		throw new CliError(
			"OUTPUT_FAILED",
			`Could not write ${path}: ${(error as Error).message}`,
			EXIT.output,
		);
	}
}

/** Write one numbered file per part plus manifest.json; returns the manifest's part entries. */
async function writeParts<T extends PreviewPart & { suffix?: string }>(
	dir: string,
	parts: T[],
	format: string,
	manifest: Record<string, unknown>,
) {
	const files = [];
	for (const [index, { data, size, suffix, ...part }] of parts.entries()) {
		const slug =
			part.path
				.replace(/^\$\.?/, "")
				.replace(/[^a-z0-9]+/gi, "-")
				.replace(/^-|-$/g, "") || "modal";
		const name = [
			String(index + 1).padStart(2, "0"),
			slug,
			...(part.label === "open select" ? ["open"] : []),
			...(suffix ? [suffix] : []),
		].join("-");
		const file = `${name}.${format}`;
		await write(resolve(dir, file), data);
		files.push({ file, ...part, ...size });
	}
	await write(
		resolve(dir, "manifest.json"),
		`${JSON.stringify({ ...manifest, parts: files }, null, 2)}\n`,
	);
	return files;
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

/** "Old,New" for --labels. */
function pair(value: string | undefined): [string, string] | undefined {
	if (value === undefined) return undefined;
	const labels = value.split(",").map((label) => label.trim());
	if (labels.length !== 2)
		throw new CliError(
			"BAD_OPTION",
			`--labels takes two names separated by a comma, such as "Old,New"; got "${value}".`,
			EXIT.usage,
		);
	return labels as [string, string];
}

function assertKind(expected: PayloadKind | undefined, actual: PayloadKind): void {
	if (expected && expected !== actual)
		throw new CliError(
			"KIND_MISMATCH",
			`--kind ${expected} given, but the input is a ${actual}.`,
			EXIT.input,
		);
}

async function guardRender<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await guardInput(run);
	} catch (error) {
		if (error instanceof CliError) throw error;
		if (error instanceof BrowserNotFoundError || error instanceof BrowserDepsMissingError)
			throw new CliError(error.code, error.message, EXIT.render);
		throw new CliError(
			"RENDER_FAILED",
			error instanceof Error ? error.message : String(error),
			EXIT.render,
		);
	}
}

/** Turn input problems (shape, missing attachment file) into exit 3; let the rest through. */
async function guardInput<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (error) {
		if (
			error instanceof PayloadShapeError ||
			error instanceof AttachmentReadError ||
			error instanceof KindMismatchError
		)
			throw new CliError(error.code, error.message, EXIT.input);
		throw error;
	}
}

function fail(command: string, json: boolean, error: unknown): number {
	const cliError =
		error instanceof CliError
			? error
			: error instanceof InputError
				? new CliError(
						error.code,
						error.message,
						error.code === "NO_INPUT" ? EXIT.usage : EXIT.input,
					)
				: new CliError(
						"INTERNAL",
						error instanceof Error ? (error.stack ?? error.message) : String(error),
						EXIT.render,
					);
	if (json) {
		console.log(
			JSON.stringify({
				ok: false,
				command,
				error: { code: cliError.code, message: cliError.message, exitCode: cliError.exitCode },
			}),
		);
	} else console.error(`previewcord: ${cliError.code}: ${cliError.message}`);
	return cliError.exitCode;
}

process.exitCode = await main(process.argv.slice(2));
