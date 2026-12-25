/** JSON-RPC 2.0 over newline-delimited text, as the MCP stdio transport frames it. */

export const RPC = {
	parse: -32700,
	invalidRequest: -32600,
	unknownMethod: -32601,
	invalidParams: -32602,
	internal: -32603,
} as const;

export class RpcError extends Error {
	constructor(
		readonly code: number,
		message: string,
	) {
		super(message);
	}
}

type Json = Record<string, unknown>;
type Id = string | number;

/** Answers one request. The signal aborts when the client cancels it. */
export type RpcHandler = (method: string, params: Json, signal: AbortSignal) => unknown;

export const isObject = (value: unknown): value is Json =>
	value !== null && typeof value === "object" && !Array.isArray(value);

const failure = (id: Id | null, code: number, message: string) => ({
	jsonrpc: "2.0",
	id,
	error: { code, message },
});

/** Serve until the input ends and every request has been answered. */
export async function serveRpc(
	input: AsyncIterable<Uint8Array>,
	send: (line: string) => void,
	handler: RpcHandler,
): Promise<void> {
	const running = new Map<Id, AbortController>();
	const pending = new Set<Promise<void>>();

	/** The response, or undefined for a notification, a response or a cancelled request. */
	async function answer(message: unknown): Promise<unknown> {
		if (!isObject(message) || message.jsonrpc !== "2.0")
			return failure(null, RPC.invalidRequest, "Not a JSON-RPC 2.0 message.");
		const { id, method } = message;
		const params = isObject(message.params) ? message.params : {};
		if (method === undefined && ("result" in message || "error" in message)) return undefined;
		if (typeof method !== "string")
			return failure(null, RPC.invalidRequest, "The method must be a string.");
		if (!("id" in message)) {
			if (method === "notifications/cancelled") running.get(params.requestId as Id)?.abort();
			return undefined;
		}
		if (typeof id !== "string" && typeof id !== "number")
			return failure(null, RPC.invalidRequest, "The id must be a string or a number.");
		const controller = new AbortController();
		running.set(id, controller);
		try {
			const result = await handler(method, params, controller.signal);
			return controller.signal.aborted ? undefined : { jsonrpc: "2.0", id, result };
		} catch (error) {
			if (controller.signal.aborted) return undefined;
			return error instanceof RpcError
				? failure(id, error.code, error.message)
				: failure(id, RPC.internal, error instanceof Error ? error.message : String(error));
		} finally {
			running.delete(id);
		}
	}

	async function receive(line: string): Promise<void> {
		let message: unknown;
		try {
			message = JSON.parse(line);
		} catch {
			send(JSON.stringify(failure(null, RPC.parse, "Not valid JSON.")));
			return;
		}
		// Protocol 2025-03-26 lets a client send several messages as one array.
		const batch = Array.isArray(message) && message.length > 0 ? message : undefined;
		const response = batch
			? (await Promise.all(batch.map(answer))).filter((reply) => reply !== undefined)
			: await answer(message);
		if (response === undefined || (batch && (response as unknown[]).length === 0)) return;
		send(JSON.stringify(response));
	}

	function accept(line: string): void {
		if (line.trim() === "") return;
		const task = receive(line).finally(() => pending.delete(task));
		pending.add(task);
	}

	// Split on "\n" only: node:readline also splits on U+2028, which JSON strings may contain.
	const decoder = new TextDecoder();
	let rest = "";
	for await (const chunk of input) {
		const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
		rest = lines.pop()!;
		lines.forEach(accept);
	}
	accept(rest + decoder.decode());
	await Promise.all(pending);
}
