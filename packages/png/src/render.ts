import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, Modal } from "@previewcord/core";
import type { DiscordTheme, RenderMessage } from "@previewcord/core";
import type { APIModalInteractionResponseCallbackData } from "discord-api-types/v10";
import { EMOJI_PLACEHOLDER, inlineEmoji, stillEmoji } from "./emoji.js";
import { getBrowser, type BrowserOptions } from "./browser.js";
import { loadCachedFontCss } from "./fonts.js";

export interface HtmlOptions {
	/** Trusted local @font-face CSS (prefer data URLs for offline captures). */
	fontCss?: string;
}

/** A named problem with a screenshot that still succeeded. */
export interface RenderWarning {
	code: "ASSET_TIMEOUT";
	message: string;
}

export interface RenderOptions extends BrowserOptions, HtmlOptions {
	/** Scale factor for the screenshot (default: 2 for retina) */
	deviceScaleFactor?: number;
	/** Browser viewport width in CSS pixels, for responsive captures. */
	viewportWidth?: number;
	/** Extra hosts Chromium may fetch over https, beyond cdn.discordapp.com and media.discordapp.net. */
	allowRemoteHosts?: string[];
	/** Let Chromium fetch any http(s) URL in the message. Only for trusted input. */
	allowAllRemote?: boolean;
	/** How long to wait for fonts and images before capturing (default: 5000). */
	assetTimeoutMs?: number;
	/** Called for each named warning, such as images that did not load before the timeout. */
	onWarning?: (warning: RenderWarning) => void;
}

/** A modal callback payload plus the display options a message carries. */
export interface RenderModal {
	modal: APIModalInteractionResponseCallbackData;
	theme?: DiscordTheme;
	appearance?: "legacy" | "refresh";
	/** Interaction state (focused input, open select, errors), keyed by custom_id; drawn where the Modal component supports it. */
	state?: { focused?: string; open?: string; errors?: Record<string, string> };
	/** The app shown in the modal header, where the Modal component draws one. */
	application?: { name: string; icon?: string };
	/** Names for the users, roles and channels that selects default to. */
	mentions?: RenderMessage["mentions"];
}

const DEFAULT_HOSTS = ["cdn.discordapp.com", "media.discordapp.net"];

function isAllowedRequest(
	url: string,
	allowedHosts: Set<string>,
	allowAllRemote: boolean,
): boolean {
	const { protocol, hostname } = new URL(url);
	if (protocol === "data:") return true;
	if (allowAllRemote) return protocol === "https:" || protocol === "http:";
	return protocol === "https:" && allowedHosts.has(hostname);
}

/** React puts a preload link before the markup for every image. The images are right there, so the links only repeat requests. */
const PRELOAD_LINKS = /^(?:<link rel="preload" as="image"[^>]*>)+/;

/** Static markup of a component, with its unicode emoji inlined. */
function toMarkup(element: React.ReactElement): Promise<string> {
	return inlineEmoji(renderToStaticMarkup(element).replace(PRELOAD_LINKS, ""));
}

function toDocument(markup: string, { fontCss = "" }: HtmlOptions): string {
	return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { display: inline-block; max-width: 100%; }
  ${fontCss.replace(/<\/style/gi, "<\\/style")}
</style>
</head>
<body>
<div id="root">${markup}</div>
</body>
</html>`;
}

/** A standalone HTML document for a message; opens in any browser, no scripts. */
export async function renderMessageToHtml(
	data: RenderMessage,
	opts: HtmlOptions = {},
): Promise<string> {
	const fontCss = opts.fontCss ?? (await loadCachedFontCss());
	return toDocument(
		await toMarkup(React.createElement(Message, { data })),
		fontCss === undefined ? opts : { ...opts, fontCss },
	);
}

/** A standalone HTML document for a modal; opens in any browser, no scripts. */
export async function renderModalToHtml(
	input: RenderModal,
	opts: HtmlOptions = {},
): Promise<string> {
	// state and application pass through untyped so older Modal builds ignore them.
	const props = input as Parameters<typeof Modal>[0];
	const fontCss = opts.fontCss ?? (await loadCachedFontCss());
	return toDocument(
		await toMarkup(React.createElement(Modal, props)),
		fontCss === undefined ? opts : { ...opts, fontCss },
	);
}

/**
 * Screenshot elements of one document: `#root` is the whole preview; other selectors crop a part
 * (for example `[role=listbox]` for an open select). A selector that matches nothing, or an empty box, yields undefined.
 */
export async function screenshotHtmlParts(
	html: string,
	selectors: string[],
	opts: RenderOptions = {},
): Promise<Array<Buffer | undefined>> {
	const {
		deviceScaleFactor = 2,
		viewportWidth = 1280,
		allowRemoteHosts = [],
		allowAllRemote = false,
		assetTimeoutMs = 5000,
	} = opts;
	const allowedHosts = new Set([...DEFAULT_HOSTS, ...allowRemoteHosts]);

	const browser = await getBrowser(opts);
	const page = await browser.newPage({
		deviceScaleFactor,
		viewport: { width: viewportWidth, height: 900 },
	});

	try {
		await page.route("**/*", (route) =>
			isAllowedRequest(route.request().url(), allowedHosts, allowAllRemote)
				? route.continue()
				: route.abort("blockedbyclient"),
		);
		await page.setContent(stillEmoji(html), { waitUntil: "domcontentloaded" });
		const timedOut = await page.evaluate(
			async ({ timeoutMs, placeholder }) => {
				let settled = false;
				const ready = (async () => {
					await document.fonts.ready;
					await Promise.all(
						Array.from(document.images, (image) => image.decode().catch(() => undefined)),
					);
				})();
				await Promise.race([
					ready.then(() => {
						settled = true;
					}),
					new Promise((resolve) => setTimeout(resolve, timeoutMs)),
				]);
				// A custom emoji that did not load keeps its box, so the layout around it stays true.
				await Promise.all(
					Array.from(document.querySelectorAll<HTMLImageElement>('img[data-type="emoji"]'))
						.filter((image) => image.naturalWidth === 0)
						.map((image) => {
							image.src = placeholder;
							return image.decode().catch(() => undefined);
						}),
				);
				return !settled;
			},
			{ timeoutMs: assetTimeoutMs, placeholder: EMOJI_PLACEHOLDER },
		);
		if (timedOut)
			opts.onWarning?.({
				code: "ASSET_TIMEOUT",
				message: `Fonts or images did not finish loading within ${assetTimeoutMs} ms; the screenshot may be missing them.`,
			});
		// Fractional CSS sizes are rounded up by screenshots. Paint the final
		// fraction with the message surface instead of the default white page.
		await page.locator("#root").evaluate((element) => {
			const message = element.firstElementChild;
			if (message) {
				const { backgroundColor } = getComputedStyle(message);
				element.style.backgroundColor = backgroundColor;
				document.documentElement.style.backgroundColor = backgroundColor;
			}
			const { width, height } = element.getBoundingClientRect();
			element.style.width = `${Math.ceil(width)}px`;
			element.style.height = `${Math.ceil(height)}px`;
			// A message with nothing to measure still gives an image instead of a screenshot timeout.
			element.style.minWidth = "1px";
			element.style.minHeight = "1px";
		});
		const shots: Array<Buffer | undefined> = [];
		for (const selector of selectors) {
			const target = page.locator(selector).first();
			const box = (await target.count()) > 0 ? await target.boundingBox() : null;
			shots.push(
				box && box.width > 0 && box.height > 0
					? Buffer.from(await target.screenshot({ type: "png" }))
					: undefined,
			);
		}
		return shots;
	} finally {
		await page.close();
	}
}

/** Screenshot a document from renderMessageToHtml / renderModalToHtml. */
export async function screenshotHtml(html: string, opts: RenderOptions = {}): Promise<Buffer> {
	const [png] = await screenshotHtmlParts(html, ["#root"], opts);
	return png!;
}

export async function renderMessageToPng(
	data: RenderMessage,
	opts: RenderOptions = {},
): Promise<Buffer> {
	return screenshotHtml(await renderMessageToHtml(data, opts), opts);
}

export async function renderModalToPng(
	input: RenderModal,
	opts: RenderOptions = {},
): Promise<Buffer> {
	return screenshotHtml(await renderModalToHtml(input, opts), opts);
}
