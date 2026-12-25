import type { TemplateVar } from "../fixture.js";

/**
 * Everything the capture pipeline needs, read from the environment so no secret lands in a file.
 * See docs/fidelity.md ("Capturing references") for how to create each value.
 */
export interface CaptureEnv {
	botToken: string;
	applicationId: string;
	guildId: string;
	channelId: string;
	/** Playwright storage state of the signed-in test user (`bun run fidelity:login`). */
	clientState: string;
	apiBase: string;
	webBase: string;
	/** Gateway URL override; resolved from GET /gateway/bot when unset. */
	gatewayUrl: string | undefined;
	viewportWidth: number;
	deviceScaleFactor: number;
	vars: Partial<Record<TemplateVar, string>>;
}

export const REQUIRED_ENV = {
	DISCORD_BOT_TOKEN: "bot token of the test application (Developer Portal → Bot → Reset Token)",
	DISCORD_APPLICATION_ID: "the test application's id",
	DISCORD_GUILD_ID: "test server id; the bot must be in it",
	DISCORD_CHANNEL_ID: "text channel the bot posts fixtures to",
	FIDELITY_CLIENT_STATE:
		"path to the signed-in client's Playwright storage state (bun run fidelity:login)",
} as const;

export const OPTIONAL_ENV = {
	FIDELITY_USER_ID:
		"user for user mentions and user-select defaults (usually the signed-in test user)",
	FIDELITY_ROLE_ID: "role for role mentions and role-select defaults",
	FIDELITY_EMOJI_ID: "custom emoji named `fidelity` in the test server",
	FIDELITY_ANIMATED_EMOJI_ID: "animated custom emoji named `fidelity_animated`",
	FIDELITY_SKU_ID: "SKU for the premium button row (monetized apps only)",
	DISCORD_API_BASE: "default https://discord.com/api/v10",
	DISCORD_WEB_BASE: "default https://discord.com",
	DISCORD_GATEWAY_URL: "default: from GET /gateway/bot",
	FIDELITY_VIEWPORT_WIDTH: "client window width in CSS px (default 1280)",
	FIDELITY_DEVICE_SCALE: "device scale factor of captures (default 1)",
} as const;

export function readCaptureEnv(env: Record<string, string | undefined> = process.env): CaptureEnv {
	const missing = Object.keys(REQUIRED_ENV).filter((k) => !env[k]);
	if (missing.length)
		throw new Error(
			`Missing capture environment:\n${missing
				.map((k) => `  ${k}: ${REQUIRED_ENV[k as keyof typeof REQUIRED_ENV]}`)
				.join("\n")}\nSee docs/fidelity.md#capturing-references.`,
		);
	const vars: CaptureEnv["vars"] = { CHANNEL_ID: env.DISCORD_CHANNEL_ID as string };
	if (env.FIDELITY_USER_ID) vars.USER_ID = env.FIDELITY_USER_ID;
	if (env.FIDELITY_ROLE_ID) vars.ROLE_ID = env.FIDELITY_ROLE_ID;
	if (env.FIDELITY_EMOJI_ID) vars.EMOJI_ID = env.FIDELITY_EMOJI_ID;
	if (env.FIDELITY_ANIMATED_EMOJI_ID) vars.ANIMATED_EMOJI_ID = env.FIDELITY_ANIMATED_EMOJI_ID;
	if (env.FIDELITY_SKU_ID) vars.SKU_ID = env.FIDELITY_SKU_ID;
	return {
		botToken: env.DISCORD_BOT_TOKEN as string,
		applicationId: env.DISCORD_APPLICATION_ID as string,
		guildId: env.DISCORD_GUILD_ID as string,
		channelId: env.DISCORD_CHANNEL_ID as string,
		clientState: env.FIDELITY_CLIENT_STATE as string,
		apiBase: (env.DISCORD_API_BASE ?? "https://discord.com/api/v10").replace(/\/$/, ""),
		webBase: (env.DISCORD_WEB_BASE ?? "https://discord.com").replace(/\/$/, ""),
		gatewayUrl: env.DISCORD_GATEWAY_URL,
		viewportWidth: Number(env.FIDELITY_VIEWPORT_WIDTH ?? 1280),
		deviceScaleFactor: Number(env.FIDELITY_DEVICE_SCALE ?? 1),
		vars,
	};
}
