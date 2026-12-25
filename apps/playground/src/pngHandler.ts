import type { RenderMessage } from "@previewcord/core";

const ALLOWED_ORIGINS = new Set(["http://localhost:5173", "http://127.0.0.1:5173"]);
export const MAX_IN_FLIGHT = 2;

export function createPngHandler(render: (data: RenderMessage) => Promise<Uint8Array>) {
	let inFlight = 0;

	return async function handle(req: Request): Promise<Response> {
		const url = new URL(req.url);
		if (req.method !== "POST" || url.pathname !== "/api/png") {
			return new Response("Not found", { status: 404 });
		}

		const origin = req.headers.get("Origin");
		if (origin !== null && !ALLOWED_ORIGINS.has(origin)) {
			return new Response("Forbidden origin", { status: 403 });
		}
		if (inFlight >= MAX_IN_FLIGHT) {
			return new Response("Too many renders in progress", { status: 429 });
		}

		inFlight++;
		try {
			let data: RenderMessage;
			try {
				data = (await req.json()) as RenderMessage;
			} catch {
				return new Response("Invalid JSON", { status: 400 });
			}

			try {
				const buf = await render(data);
				return new Response(buf, {
					headers: {
						"Content-Type": "image/png",
						"Content-Disposition": 'attachment; filename="message.png"',
					},
				});
			} catch (err) {
				const msg = err instanceof Error ? err.message : "Render failed";
				return new Response(msg, { status: 500 });
			}
		} finally {
			inFlight--;
		}
	};
}
