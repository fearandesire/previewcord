/* eslint-disable no-console -- command-line output is printed on purpose */
import { readFileSync, writeFileSync } from "node:fs";
import { loadRenderer } from "./wasm.mjs";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("usage: node render-wasm.mjs in.html out.png");
const started = performance.now();
const { module, render } = loadRenderer();
const compiled = performance.now();
const png = render(readFileSync(input, "utf8"));
const drawn = performance.now();
writeFileSync(output, png);
console.log(
	JSON.stringify({
		imports: WebAssembly.Module.imports(module).length,
		compileMs: Math.round(compiled - started),
		renderMs: Math.round(drawn - compiled),
		bytes: png.length,
	}),
);
