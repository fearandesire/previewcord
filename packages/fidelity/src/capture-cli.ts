/**
 * bun run fidelity:capture --theme dark [--filter <text>] [--refs <dir>] [--keep] [--headed]
 * bun run fidelity:login [--out <path>]
 * bun run fidelity:capture --env       # list the environment variables and exit
 *
 * Captures reference screenshots from the real Discord web client. Needs a test bot, a test
 * server and a signed-in test user; see docs/fidelity.md#capturing-references.
 */
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { captureReferences } from "./capture/capture.js";
import { loginAndSaveState } from "./capture/client.js";
import { OPTIONAL_ENV, readCaptureEnv, REQUIRED_ENV } from "./capture/env.js";
import { loadAll } from "./fixture.js";
import { DEFAULT_REFS_DIR } from "./references.js";

const { values: args, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		theme: { type: "string" },
		filter: { type: "string" },
		refs: { type: "string" },
		out: { type: "string", default: ".fidelity/client-state.json" },
		keep: { type: "boolean", default: false },
		headed: { type: "boolean", default: false },
		env: { type: "boolean", default: false },
	},
});
const write = (line: string) => process.stdout.write(`${line}\n`);

if (args.env) {
	write("Required:");
	for (const [k, v] of Object.entries(REQUIRED_ENV)) write(`  ${k.padEnd(28)} ${v}`);
	write("Optional:");
	for (const [k, v] of Object.entries(OPTIONAL_ENV)) write(`  ${k.padEnd(28)} ${v}`);
	process.exit(0);
}

if (positionals[0] === "login") {
	const out = resolve(args.out ?? ".fidelity/client-state.json");
	write(
		"Sign in to the test account in the browser window. The session is saved when the app loads.",
	);
	await loginAndSaveState(process.env.DISCORD_WEB_BASE ?? "https://discord.com", out);
	write(`Saved ${out}. Export FIDELITY_CLIENT_STATE=${out}`);
	process.exit(0);
}

if (args.theme !== "dark" && args.theme !== "light") {
	process.stderr.write(
		"--theme dark|light is required and must match the signed-in client's theme\n",
	);
	process.exit(2);
}
const env = readCaptureEnv();
const fixtures = (await loadAll()).filter((f) => !args.filter || f.id.includes(args.filter));
const results = await captureReferences({
	env,
	fixtures,
	theme: args.theme,
	refsDir: resolve(args.refs ?? process.env.FIDELITY_REFS_DIR ?? DEFAULT_REFS_DIR),
	keep: args.keep ?? false,
	headless: !args.headed,
	log: write,
});
const count = (s: string) => results.filter((r) => r.status === s).length;
write(`${count("captured")} captured, ${count("skipped")} skipped, ${count("failed")} failed`);
process.exit(count("failed") ? 1 : 0);
