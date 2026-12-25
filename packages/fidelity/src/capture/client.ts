import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import type { Theme } from "../references.js";

/**
 * Selectors for Discord's web client. Kept in one place because Discord's DOM is the part of
 * the pipeline most likely to drift; the stub client in tests implements the same contract.
 */
export const SELECTORS = {
	message: (channelId: string, messageId: string) =>
		`li[id="chat-messages-${channelId}-${messageId}"]`,
	textbox: '[role="textbox"][data-slate-editor="true"]',
	dialog: '[role="dialog"]',
	selectTrigger: '[role="combobox"], [aria-haspopup="listbox"]',
	listbox: '[role="listbox"]',
	overflowTrigger: '[aria-haspopup="menu"]',
	menu: '[role="menu"]',
} as const;

export interface Shot {
	png: Buffer;
	/** CSS width of the captured element. */
	width: number;
}

/** A signed-in Discord web client parked on the test channel. */
export class DiscordClient {
	private constructor(
		private readonly browser: Browser,
		private readonly context: BrowserContext,
		readonly page: Page,
		private readonly channelId: string,
	) {}

	static async open(opts: {
		webBase: string;
		guildId: string;
		channelId: string;
		storageState: string;
		viewportWidth: number;
		deviceScaleFactor: number;
		headless?: boolean;
	}): Promise<DiscordClient> {
		const browser = await chromium.launch({
			headless: opts.headless ?? true,
			...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
				? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
				: {}),
		});
		const context = await browser.newContext({
			storageState: opts.storageState,
			viewport: { width: opts.viewportWidth, height: 1000 },
			deviceScaleFactor: opts.deviceScaleFactor,
			reducedMotion: "reduce",
			timezoneId: "UTC",
			locale: "en-US",
		});
		const page = await context.newPage();
		await page.goto(`${opts.webBase}/channels/${opts.guildId}/${opts.channelId}`);
		await page.locator(SELECTORS.textbox).waitFor({ timeout: 60_000 });
		return new DiscordClient(browser, context, page, opts.channelId);
	}

	/**
	 * The client's theme as previewcord names it. Discord paints Dark as
	 * `theme-dark theme-darker`; plain `theme-dark` is Ash and `theme-dark theme-midnight`
	 * is Onyx, and neither may pass as dark.
	 */
	async theme(): Promise<Theme | "ash" | "onyx" | undefined> {
		return this.page.evaluate(() => {
			const list = document.documentElement.classList;
			if (list.contains("theme-light")) return "light";
			if (!list.contains("theme-dark")) return undefined;
			if (list.contains("theme-midnight")) return "onyx";
			return list.contains("theme-darker") ? "dark" : "ash";
		});
	}

	/** Discord web build, from the runtime bundle name; recorded with each reference. */
	async build(): Promise<string | undefined> {
		return this.page.evaluate(
			() =>
				Array.from(document.scripts, (s) => s.src.match(/\/assets\/(web\.[\w]+)\.js/)?.[1]).find(
					Boolean,
				) ?? undefined,
		);
	}

	message(messageId: string): Locator {
		return this.page.locator(SELECTORS.message(this.channelId, messageId));
	}

	/** Runs `/fixture id:<id>` the way a person would: type, pick the command, fill the option, send. */
	async runFixtureCommand(id: string): Promise<void> {
		const box = this.page.locator(SELECTORS.textbox);
		await box.click();
		await box.pressSequentially("/fixture", { delay: 40 });
		await this.page.waitForTimeout(800);
		await this.page.keyboard.press("Tab");
		await this.page.keyboard.type(id, { delay: 20 });
		await this.page.keyboard.press("Enter");
	}

	/** Opens the first select menu or overflow menu in a message; returns the popout's selector. */
	async openPopout(messageId: string, kind: "select" | "overflow"): Promise<string> {
		const [trigger, popout] =
			kind === "select"
				? [SELECTORS.selectTrigger, SELECTORS.listbox]
				: [SELECTORS.overflowTrigger, SELECTORS.menu];
		await this.message(messageId).locator(trigger).first().click();
		await this.page.locator(popout).first().waitFor();
		return popout;
	}

	async closeOverlays(): Promise<void> {
		await this.page.keyboard.press("Escape");
	}

	private async settle(target: Locator): Promise<void> {
		await this.page.mouse.move(0, 0);
		await target.evaluate(async (el) => {
			await document.fonts.ready;
			await Promise.all(
				Array.from(el.querySelectorAll("img"), (img) =>
					img.complete ? undefined : img.decode().catch(() => undefined),
				),
			);
		});
		await this.page.waitForTimeout(300);
	}

	/** Screenshots a message, plus the open popout matching `popout` when given. */
	async shootMessage(messageId: string, popout?: string): Promise<Shot> {
		const message = this.message(messageId);
		await message.waitFor({ timeout: 30_000 });
		await message.scrollIntoViewIfNeeded();
		await this.settle(message);
		const box = await message.boundingBox();
		if (!box) throw new Error(`message ${messageId} is not visible`);
		let clip = box;
		if (popout) {
			const pop = await this.page.locator(popout).first().boundingBox();
			if (pop) {
				const x = Math.min(box.x, pop.x);
				const y = Math.min(box.y, pop.y);
				clip = {
					x,
					y,
					width: Math.max(box.x + box.width, pop.x + pop.width) - x,
					height: Math.max(box.y + box.height, pop.y + pop.height) - y,
				};
			}
		} else {
			return {
				png: await message.screenshot({ animations: "disabled" }),
				width: Math.round(box.width),
			};
		}
		return {
			png: await this.page.screenshot({ clip, animations: "disabled" }),
			width: Math.round(box.width),
		};
	}

	async shootDialog(): Promise<Shot> {
		const dialog = this.page.locator(SELECTORS.dialog).last();
		await dialog.waitFor({ timeout: 30_000 });
		await this.settle(dialog);
		const box = await dialog.boundingBox();
		return {
			png: await dialog.screenshot({ animations: "disabled" }),
			width: Math.round(box?.width ?? 0),
		};
	}

	async close(): Promise<void> {
		await this.context.close();
		await this.browser.close();
	}
}

/** Opens a headed browser at the login page and saves the session once the user is in. */
export async function loginAndSaveState(webBase: string, path: string): Promise<void> {
	const browser = await chromium.launch({ headless: false });
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	const page = await context.newPage();
	await page.goto(`${webBase}/login`);
	await page.waitForURL(/\/channels\//, { timeout: 10 * 60_000 });
	await page.locator('[data-list-id="guildsnav"]').waitFor({ timeout: 60_000 });
	// The running app keeps its token out of localStorage and writes it back on unload, so close
	// the app before reading storage from a plain page on the same origin.
	await page.close({ runBeforeUnload: true });
	const probe = await context.newPage();
	await probe.goto(`${webBase}/robots.txt`);
	const signedIn = await probe.evaluate(() => Boolean(localStorage.getItem("token")));
	await context.storageState({ path });
	await browser.close();
	if (!signedIn) throw new Error("Signed in, but no session token was stored; log in again.");
}
