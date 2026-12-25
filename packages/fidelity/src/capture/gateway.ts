export interface Interaction {
	id: string;
	token: string;
	type: number;
	data?: { name?: string; options?: { name: string; value: unknown }[] };
}

/**
 * Smallest gateway connection that receives INTERACTION_CREATE: hello, heartbeat, identify
 * with no intents. The capture run lasts minutes, so resume and reconnect are not handled.
 */
export class InteractionGateway {
	private ws: WebSocket | undefined;
	private heartbeat: ReturnType<typeof setInterval> | undefined;
	private seq: number | null = null;
	private handlers = new Set<(interaction: Interaction) => void>();

	connect(url: string, botToken: string): Promise<void> {
		return new Promise((resolve, reject) => {
			const ws = new WebSocket(`${url}${url.includes("?") ? "&" : "?"}v=10&encoding=json`);
			this.ws = ws;
			ws.onerror = () => reject(new Error(`gateway connection to ${url} failed`));
			ws.onclose = (e) => reject(new Error(`gateway closed: ${e.code} ${e.reason}`));
			ws.onmessage = (event) => {
				const packet = JSON.parse(String(event.data)) as {
					op: number;
					d: { heartbeat_interval?: number } & Record<string, unknown>;
					s: number | null;
					t: string | null;
				};
				if (packet.s !== null) this.seq = packet.s;
				if (packet.op === 10) {
					this.heartbeat = setInterval(
						() => ws.send(JSON.stringify({ op: 1, d: this.seq })),
						packet.d.heartbeat_interval ?? 41_250,
					);
					ws.send(
						JSON.stringify({
							op: 2,
							d: {
								token: botToken,
								intents: 0,
								properties: { os: "linux", browser: "previewcord", device: "previewcord" },
							},
						}),
					);
				} else if (packet.op === 0 && packet.t === "READY") resolve();
				else if (packet.op === 0 && packet.t === "INTERACTION_CREATE")
					for (const handler of this.handlers) handler(packet.d as unknown as Interaction);
				else if (packet.op === 9)
					reject(new Error("gateway rejected the session (invalid token?)"));
			};
		});
	}

	onInteraction(handler: (interaction: Interaction) => void): () => void {
		this.handlers.add(handler);
		return () => this.handlers.delete(handler);
	}

	close(): void {
		clearInterval(this.heartbeat);
		if (this.ws) {
			this.ws.onclose = null;
			this.ws.close();
		}
	}
}
