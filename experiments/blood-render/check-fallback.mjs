import assert from "node:assert/strict";
import { loadRenderer } from "./wasm.mjs";

const renderer = loadRenderer();
const unsupported = '<body><div id="root"><div style="planted: 1px">x</div></div></body>';
const fallback = Uint8Array.of(42);
let calls = 0;
async function draw(html, reason) {
	calls++;
	assert.equal(html, unsupported);
	assert.equal(reason, "unsupported: planted: 1px");
	return fallback;
}
assert.throws(() => renderer.render(unsupported), /unsupported: planted/);
assert.equal(await renderer.renderOr(unsupported, draw), fallback);
await assert.rejects(renderer.renderOr("<body></body>", draw), /html: no #root/);
await assert.rejects(renderer.renderOr('<body><div id="root">x</div></body>', draw), /font: /);
assert.equal(calls, 1);
await assert.rejects(
	renderer.renderOr(unsupported, async () => {
		throw new Error("browser failed");
	}),
	/browser failed/,
);
