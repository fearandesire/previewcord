import { describe, expect, it } from "bun:test";
import { RPC, RpcError, serveRpc, type RpcHandler } from "../src/rpc.js";

const request = (id: unknown, method: string, params?: unknown) =>
	JSON.stringify({ jsonrpc: "2.0", id, method, params });

async function serve(chunks: Array<string | Uint8Array>, handler: RpcHandler = () => ({})) {
	const sent: string[] = [];
	async function* input() {
		for (const chunk of chunks)
			yield typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk;
	}
	await serveRpc(input(), (line) => sent.push(line), handler);
	expect(sent.every((line) => !line.includes("\n"))).toBe(true);
	return sent.map((line) => JSON.parse(line));
}

describe("JSON-RPC over lines", () => {
	it("reads messages split across chunks, CRLF, blank lines and a last line without a newline", async () => {
		// U+2028 is a line break to node:readline, and "é" is two bytes, cut in half here.
		const bytes = new TextEncoder().encode(`${request(1, "echo", { text: "é\u2028b" })}\r\n\n`);
		const cut = bytes.indexOf(0xc3) + 1;
		const replies = await serve(
			[bytes.subarray(0, cut), bytes.subarray(cut), request("two", "echo", { text: "c" })],
			(_method, params) => params.text,
		);
		expect(replies).toEqual([
			{ jsonrpc: "2.0", id: 1, result: "é\u2028b" },
			{ jsonrpc: "2.0", id: "two", result: "c" },
		]);
	});

	it("answers bad input with the JSON-RPC error codes and keeps serving", async () => {
		const handler: RpcHandler = (method) => {
			if (method === "crash") throw new Error("boom");
			if (method === "ping") return {};
			throw new RpcError(RPC.unknownMethod, "nope");
		};
		const lines = [
			"{nope",
			'{"id":1,"method":"ping"}',
			"[]",
			request(null, "ping"),
			request(2, "missing"),
			request(3, "crash"),
			request(4, "ping"),
		];
		const replies = await serve([`${lines.join("\n")}\n`], handler);
		const outcomes = replies.map(({ id, error }) => [id, error?.code]);
		expect(outcomes).toHaveLength(lines.length);
		for (const outcome of [
			[null, -32700],
			[null, -32600],
			[2, -32601],
			[3, -32603],
			[4, undefined],
		])
			expect(outcomes).toContainEqual(outcome);
	});

	it("does not answer notifications, responses or cancelled requests, and answers a batch as one", async () => {
		let aborted = false;
		const handler: RpcHandler = (method, _params, signal) =>
			method === "slow"
				? new Promise((_done, fail) =>
						signal.addEventListener("abort", () => {
							aborted = true;
							fail(new Error("stopped"));
						}),
					)
				: method;
		const cancel = { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } };
		const lines = [
			request(1, "slow"),
			JSON.stringify(cancel),
			JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
			JSON.stringify({ jsonrpc: "2.0", id: 9, result: {} }),
			`[${request(2, "a")},${JSON.stringify(cancel)},${request(3, "b")}]`,
		];
		expect(await serve([lines.join("\n")], handler)).toEqual([
			[
				{ jsonrpc: "2.0", id: 2, result: "a" },
				{ jsonrpc: "2.0", id: 3, result: "b" },
			],
		]);
		expect(aborted).toBe(true);
	});
});
