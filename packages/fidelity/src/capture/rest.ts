import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ASSET_DIR } from "../fixture.js";

export interface DiscordMessage {
	id: string;
	channel_id: string;
	embeds?: unknown[];
	poll?: unknown;
	[key: string]: unknown;
}

/** Minimal Discord REST client: just the routes the capture pipeline uses. Retries 429s. */
export class DiscordRest {
	constructor(
		private readonly apiBase: string,
		private readonly botToken: string,
	) {}

	async request<T>(
		method: string,
		route: string,
		body?: unknown,
		files: string[] = [],
	): Promise<T> {
		for (let attempt = 0; attempt < 5; attempt++) {
			let init: RequestInit = { method, headers: { authorization: `Bot ${this.botToken}` } };
			if (files.length) {
				const form = new FormData();
				const attachments = files.map((name, id) => ({ id, filename: name }));
				form.set("payload_json", JSON.stringify({ ...(body as object), attachments }));
				for (const [i, name] of files.entries()) {
					const bytes = await readFile(join(ASSET_DIR, name));
					form.set(`files[${i}]`, new Blob([bytes]), name);
				}
				init.body = form;
			} else if (body !== undefined) {
				init = {
					...init,
					headers: { ...init.headers, "content-type": "application/json" },
					body: JSON.stringify(body),
				};
			}
			const res = await fetch(`${this.apiBase}${route}`, init);
			if (res.status === 429) {
				const retry = Number(((await res.json()) as { retry_after?: number }).retry_after ?? 1);
				await Bun.sleep(Math.ceil(retry * 1000) + 50);
				continue;
			}
			if (!res.ok) throw new Error(`${method} ${route} → ${res.status} ${await res.text()}`);
			return (res.status === 204 ? undefined : await res.json()) as T;
		}
		throw new Error(`${method} ${route}: still rate limited after 5 attempts`);
	}

	postMessage(channelId: string, body: object, files?: string[]) {
		return this.request<DiscordMessage>("POST", `/channels/${channelId}/messages`, body, files);
	}
	editMessage(channelId: string, messageId: string, body: object) {
		return this.request<DiscordMessage>(
			"PATCH",
			`/channels/${channelId}/messages/${messageId}`,
			body,
		);
	}
	getMessage(channelId: string, messageId: string) {
		return this.request<DiscordMessage>("GET", `/channels/${channelId}/messages/${messageId}`);
	}
	listMessagesAfter(channelId: string, afterId: string) {
		return this.request<DiscordMessage[]>(
			"GET",
			`/channels/${channelId}/messages?after=${afterId}&limit=10`,
		);
	}
	deleteMessage(channelId: string, messageId: string) {
		return this.request<void>("DELETE", `/channels/${channelId}/messages/${messageId}`);
	}
	addReaction(channelId: string, messageId: string, emoji: string) {
		return this.request<void>(
			"PUT",
			`/channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}/@me`,
		);
	}
	expirePoll(channelId: string, messageId: string) {
		return this.request<DiscordMessage>("POST", `/channels/${channelId}/polls/${messageId}/expire`);
	}
	gatewayUrl() {
		return this.request<{ url: string }>("GET", "/gateway/bot").then((r) => r.url);
	}
	registerFixtureCommand(applicationId: string, guildId: string) {
		return this.request<{ id: string }>(
			"POST",
			`/applications/${applicationId}/guilds/${guildId}/commands`,
			{
				name: "fixture",
				description: "Show a previewcord coverage fixture",
				type: 1,
				options: [{ type: 3, name: "id", description: "Fixture id", required: true }],
			},
		);
	}
	interactionCallback(interactionId: string, token: string, body: object, files?: string[]) {
		return this.request<void>(
			"POST",
			`/interactions/${interactionId}/${token}/callback`,
			body,
			files,
		);
	}
	getOriginalResponse(applicationId: string, token: string) {
		return this.request<DiscordMessage>(
			"GET",
			`/webhooks/${applicationId}/${token}/messages/@original`,
		);
	}
}
