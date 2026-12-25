import { describe, expect, it } from "bun:test";
import { createPngHandler, MAX_IN_FLIGHT } from "./pngHandler.js";

function post(origin?: string): Request {
	return new Request("http://127.0.0.1:3001/api/png", {
		method: "POST",
		headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
		body: JSON.stringify({ content: "hi" }),
	});
}

const png = async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

describe("PNG endpoint", () => {
	it("renders requests without an Origin and from the Vite dev origins", async () => {
		const handle = createPngHandler(png);
		for (const origin of [undefined, "http://localhost:5173", "http://127.0.0.1:5173"]) {
			const res = await handle(post(origin));
			expect(res.status).toBe(200);
			expect(res.headers.get("Content-Type")).toBe("image/png");
		}
	});

	it("rejects cross-site origins", async () => {
		const handle = createPngHandler(png);
		expect((await handle(post("https://evil.example"))).status).toBe(403);
		expect((await handle(post("http://localhost:3000"))).status).toBe(403);
	});

	it("answers 429 once the in-flight render limit is reached", async () => {
		const pending: Array<() => void> = [];
		const handle = createPngHandler(
			() => new Promise((resolve) => pending.push(() => resolve(new Uint8Array([0x89])))),
		);
		const held = Array.from({ length: MAX_IN_FLIGHT }, () => handle(post()));
		expect((await handle(post())).status).toBe(429);
		while (pending.length < MAX_IN_FLIGHT) await Bun.sleep(1);
		for (const release of pending) release();
		for (const res of await Promise.all(held)) expect(res.status).toBe(200);
		const next = handle(post());
		while (pending.length <= MAX_IN_FLIGHT) await Bun.sleep(1);
		pending[MAX_IN_FLIGHT]?.();
		expect((await next).status).toBe(200);
	});
});
