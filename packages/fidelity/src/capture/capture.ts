import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { type LoadedFixture, type TemplateVar, templateVarsOf } from "../fixture.js";
import { referencePaths, type ReferenceMeta, type Theme } from "../references.js";
import { fillTemplate } from "../toRender.js";
import { DiscordClient, type Shot } from "./client.js";
import type { CaptureEnv } from "./env.js";
import { type Interaction, InteractionGateway } from "./gateway.js";
import { type DiscordMessage, DiscordRest } from "./rest.js";

export interface CaptureResult {
	id: string;
	status: "captured" | "skipped" | "failed";
	reason?: string;
}

const POLL_RESULT_MESSAGE_TYPE = 46;

async function until<T>(
	what: string,
	fn: () => Promise<T | undefined>,
	timeoutMs = 20_000,
): Promise<T> {
	const deadline = Date.now() + timeoutMs;
	for (;;) {
		const value = await fn();
		if (value !== undefined) return value;
		if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
		await Bun.sleep(500);
	}
}

/**
 * Makes Discord show each fixture and screenshots it in the signed-in web client, writing
 * `<refsDir>/<theme>/<id>.png` and its sidecar. The client's theme must match `theme`.
 */
export async function captureReferences(opts: {
	env: CaptureEnv;
	fixtures: LoadedFixture[];
	theme: Theme;
	refsDir: string;
	keep?: boolean;
	log?: (line: string) => void;
	headless?: boolean;
}): Promise<CaptureResult[]> {
	const { env, fixtures, theme, refsDir } = opts;
	const log = opts.log ?? (() => {});
	const rest = new DiscordRest(env.apiBase, env.botToken);
	const command = await rest.registerFixtureCommand(env.applicationId, env.guildId);
	const vars: Partial<Record<TemplateVar, string>> = { ...env.vars, COMMAND_ID: command.id };

	const needsGateway = fixtures.some((f) => f.delivery !== "message");
	const gateway = new InteractionGateway();
	if (needsGateway)
		await gateway.connect(env.gatewayUrl ?? (await rest.gatewayUrl()), env.botToken);

	const client = await DiscordClient.open({
		webBase: env.webBase,
		guildId: env.guildId,
		channelId: env.channelId,
		storageState: env.clientState,
		viewportWidth: env.viewportWidth,
		deviceScaleFactor: env.deviceScaleFactor,
		...(opts.headless === undefined ? {} : { headless: opts.headless }),
	});
	const results: CaptureResult[] = [];
	try {
		const clientTheme = await client.theme();
		if (clientTheme !== theme)
			throw new Error(
				`The signed-in client uses the ${clientTheme ?? "unknown"} theme; switch it to ${theme === "dark" ? "Dark" : "Light"} in User Settings → Appearance.`,
			);
		const clientBuild = await client.build();

		for (const fixture of fixtures) {
			const missing = templateVarsOf(fixture).filter((v) => !vars[v]);
			if (missing.length) {
				results.push({
					id: fixture.id,
					status: "skipped",
					reason: `needs ${missing.map((v) => `FIDELITY_${v}`).join(", ")}`,
				});
				log(`skip ${fixture.id}: needs ${missing.join(", ")}`);
				continue;
			}
			const posted: string[] = [];
			try {
				const payload = fillTemplate(fixture.payload, vars as Record<string, string>);
				const setup = fixture.setup
					? fillTemplate(fixture.setup, vars as Record<string, string>)
					: undefined;
				let shot: Shot;
				let message: DiscordMessage | undefined;

				if (fixture.delivery === "message") {
					let body: Record<string, unknown> = payload;
					if (setup?.replyTo) {
						const parent = await rest.postMessage(env.channelId, setup.replyTo);
						posted.push(parent.id);
						body = { ...payload, message_reference: { message_id: parent.id } };
					}
					message = setup?.initial
						? await rest.postMessage(env.channelId, setup.initial, fixture.files)
						: await rest.postMessage(env.channelId, body, fixture.files);
					posted.push(message.id);
					if (setup?.initial) message = await rest.editMessage(env.channelId, message.id, body);
					for (const emoji of setup?.reactions ?? [])
						await rest.addReaction(env.channelId, message.id, emoji);
					if (setup?.expirePoll) {
						const pollId = message.id;
						await rest.expirePoll(env.channelId, pollId);
						if (fixture.capture?.target === "poll-result") {
							message = await until("the poll result message", async () =>
								(await rest.listMessagesAfter(env.channelId, pollId)).find(
									(m) => m.type === POLL_RESULT_MESSAGE_TYPE,
								),
							);
							posted.push(message.id);
						}
					}
					const target = message;
					if (fixture.capture?.waitForEmbeds)
						message = await until("Discord to unfurl the link", async () => {
							const m = await rest.getMessage(env.channelId, target.id);
							return m.embeds?.length ? m : undefined;
						});
					if (fixture.client) {
						await client.message(message.id).waitFor();
						const popout = await client.openPopout(
							message.id,
							fixture.client.action === "open-select" ? "select" : "overflow",
						);
						shot = await client.shootMessage(message.id, popout);
						await client.closeOverlays();
					} else shot = await client.shootMessage(message.id);
					message = await rest.getMessage(env.channelId, message.id);
				} else {
					const answered = new Promise<Interaction>((resolve, reject) => {
						const timer = setTimeout(
							() => reject(new Error("no /fixture interaction arrived")),
							30_000,
						);
						const off = gateway.onInteraction(async (interaction) => {
							const id = interaction.data?.options?.find((o) => o.name === "id")?.value;
							if (interaction.data?.name !== "fixture" || id !== fixture.id) return;
							off();
							clearTimeout(timer);
							try {
								await rest.interactionCallback(
									interaction.id,
									interaction.token,
									{ type: fixture.delivery === "modal" ? 9 : 4, data: payload },
									fixture.delivery === "modal" ? [] : fixture.files,
								);
								resolve(interaction);
							} catch (err) {
								reject(err);
							}
						});
					});
					await client.runFixtureCommand(fixture.id);
					const interaction = await answered;
					if (fixture.delivery === "modal") {
						shot = await client.shootDialog();
						await client.closeOverlays();
					} else {
						message = await rest.getOriginalResponse(env.applicationId, interaction.token);
						shot = await client.shootMessage(message.id);
					}
				}

				const meta: ReferenceMeta = {
					id: fixture.id,
					theme,
					width: shot.width,
					deviceScaleFactor: env.deviceScaleFactor,
					source: "discord-web",
					capturedAt: new Date().toISOString(),
					...(clientBuild ? { clientBuild } : {}),
					...(message ? { message } : {}),
				};
				const paths = referencePaths(refsDir, theme, fixture.id);
				await mkdir(dirname(paths.png), { recursive: true });
				await writeFile(paths.png, shot.png);
				await writeFile(paths.meta, `${JSON.stringify(meta, null, "\t")}\n`);
				results.push({ id: fixture.id, status: "captured" });
				log(`captured ${fixture.id} (${shot.width}px)`);
			} catch (err) {
				results.push({ id: fixture.id, status: "failed", reason: (err as Error).message });
				log(`FAILED ${fixture.id}: ${(err as Error).message}`);
				await client.closeOverlays().catch(() => {});
			} finally {
				if (!opts.keep)
					for (const id of posted.reverse())
						await rest.deleteMessage(env.channelId, id).catch(() => {});
			}
		}
	} finally {
		gateway.close();
		await client.close();
	}
	return results;
}
