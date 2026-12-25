import { readFileSync } from "node:fs";

/** Compiles the renderer once; `render` then turns core's HTML into PNG bytes. */
export function loadRenderer(path = new URL("dist/embed-render.wasm", import.meta.url)) {
	const module = new WebAssembly.Module(readFileSync(path));
	return { module, render: (html) => renderOnce(module, html) };
}

// A Blood trap leaves the instance unusable, so every render gets a fresh one.
function renderOnce(module, html) {
	const { exports } = new WebAssembly.Instance(module, {});
	exports.__wasm_call_ctors?.();
	const input = new TextEncoder().encode(html);
	const capacity = 16 * 1024 * 1024;
	const from = exports.blood_alloc(input.length, 16) >>> 0;
	const to = exports.blood_alloc(capacity, 16) >>> 0;
	new Uint8Array(exports.memory.buffer).set(input, from);
	const size = exports.er_render(from, input.length, to, capacity) >>> 0;
	if (size === 0) throw new Error("embed_render could not draw this HTML");
	return new Uint8Array(exports.memory.buffer.slice(to, to + size));
}
