/* eslint-disable no-console -- command-line output is printed on purpose */
import { writeFileSync } from "node:fs";
import { payloadToHtml } from "./html.ts";
import { loadRenderer } from "./wasm.mjs";

/** Payload to PNG with the WASM renderer and no browser. Usage: bun render.ts [--noto] IN.json OUT.png */
const args = process.argv.slice(2);
const noto = args[0] === "--noto";
const [input, output] = noto ? args.slice(1) : args;
if (!input || !output) {
	console.error("usage: render.ts [--noto] IN.json OUT.png");
	process.exit(2);
}
writeFileSync(output, loadRenderer().render(await payloadToHtml(input, noto ? "noto" : "cached")));
