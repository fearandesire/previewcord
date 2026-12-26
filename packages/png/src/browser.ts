import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type { Browser } from "playwright-core";

let browser: Browser | undefined;
let launching: Promise<Browser> | undefined;

export interface BrowserOptions {
	/** Download Playwright's headless Chromium shell when no browser is found (about 270 MB, once). */
	installBrowser?: boolean;
	/** Called with progress text while a browser downloads. */
	onInstall?: (message: string) => void;
}

/** Thrown when no Chromium-family browser is available and `installBrowser` is off. */
export class BrowserNotFoundError extends Error {
	readonly code = "BROWSER_NOT_FOUND";
	constructor() {
		super(
			"No Chromium browser found. Set PREVIEWCORD_CHROME to a Chrome, Chromium or Edge binary, " +
				"install Google Chrome, or run `npx playwright-core install --only-shell chromium` " +
				"(add --with-deps on bare Linux for system libraries and fonts).",
		);
		this.name = "BrowserNotFoundError";
	}
}

/** Thrown when Chromium cannot start because the machine lacks system libraries (bare Linux). */
export class BrowserDepsMissingError extends Error {
	readonly code = "BROWSER_DEPS_MISSING";
	constructor(cause: Error) {
		const library = /error while loading shared libraries: ([^:]+):/.exec(cause.message)?.[1];
		super(
			`Chromium cannot start: system libraries are missing${library ? ` (${library})` : ""}. ` +
				"On Debian or Ubuntu, run: npx -y playwright install-deps chromium",
			{ cause },
		);
		this.name = "BrowserDepsMissingError";
	}
}

const programFiles = process.env.PROGRAMFILES ?? "C:\\Program Files";
const programFilesX86 = process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)";

const SYSTEM_BROWSERS: Record<string, string[]> = {
	linux: [
		"/usr/bin/google-chrome-stable",
		"/usr/bin/google-chrome",
		"/usr/bin/chromium",
		"/usr/bin/chromium-browser",
		"/snap/bin/chromium",
		"/usr/bin/microsoft-edge",
	],
	darwin: [
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		"/Applications/Chromium.app/Contents/MacOS/Chromium",
		"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
		join(homedir(), "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
	],
	win32: [
		join(programFiles, "Google\\Chrome\\Application\\chrome.exe"),
		join(programFilesX86, "Google\\Chrome\\Application\\chrome.exe"),
		join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
		join(programFilesX86, "Microsoft\\Edge\\Application\\msedge.exe"),
	],
};

/**
 * An explicitly configured or system-installed browser binary, if any:
 * PREVIEWCORD_CHROME / PLAYWRIGHT_EXECUTABLE_PATH, then a standard Chrome, Chromium or Edge path.
 */
export function findSystemBrowser(): string | undefined {
	const override = process.env.PREVIEWCORD_CHROME || process.env.PLAYWRIGHT_EXECUTABLE_PATH;
	if (override) return override;
	return (SYSTEM_BROWSERS[process.platform] ?? []).find((path) => existsSync(path));
}

/** Download Playwright's headless Chromium shell into the Playwright cache. */
export async function installBrowser(onInstall?: (message: string) => void): Promise<void> {
	const pkg = createRequire(import.meta.url).resolve("playwright-core/package.json");
	onInstall?.("No browser found; downloading headless Chromium once (about 270 MB)...");
	await promisify(execFile)(
		process.execPath,
		[join(dirname(pkg), "cli.js"), "install", "--only-shell", "chromium"],
		{ maxBuffer: 16 * 1024 * 1024 },
	);
}

function isMissingExecutable(error: unknown): boolean {
	return error instanceof Error && /Executable doesn't exist/i.test(error.message);
}

function isMissingLibrary(error: unknown): error is Error {
	return (
		error instanceof Error &&
		/error while loading shared libraries|missing dependencies to run browsers/i.test(error.message)
	);
}

/**
 * Text settings that otherwise follow the host's fontconfig and the Chromium build, so the same
 * message would get other glyph widths and colour fringes on another machine.
 */
const TEXT_RENDERING_ARGS = ["--font-render-hinting=none", "--disable-lcd-text"];

async function launch(options: BrowserOptions): Promise<Browser> {
	const { chromium } = await import("playwright-core");
	const settings = {
		args: TEXT_RENDERING_ARGS,
		chromiumSandbox: process.env.PREVIEWCORD_SANDBOX === "1",
	};
	const override = process.env.PREVIEWCORD_CHROME || process.env.PLAYWRIGHT_EXECUTABLE_PATH;
	if (override) return chromium.launch({ ...settings, executablePath: override });
	// ADR 0010: a Playwright-managed Chromium, then a system browser, then a one-time download.
	try {
		return await chromium.launch(settings);
	} catch (error) {
		if (!isMissingExecutable(error)) throw error;
	}
	const system = findSystemBrowser();
	if (system) return chromium.launch({ ...settings, executablePath: system });
	if (!options.installBrowser) throw new BrowserNotFoundError();
	await installBrowser(options.onInstall);
	return chromium.launch(settings);
}

/**
 * Launch (or reuse) Chromium for PNG screenshots.
 * Chromium's sandbox is off, as in Playwright's default, because Ubuntu 23.10+
 * and root containers cannot start it. `PREVIEWCORD_SANDBOX=1` turns it on.
 */
export async function getBrowser(options: BrowserOptions = {}): Promise<Browser> {
	if (browser?.isConnected()) return browser;
	launching ??= launch(options)
		.catch((error: unknown) => {
			throw isMissingLibrary(error) ? new BrowserDepsMissingError(error) : error;
		})
		.finally(() => {
			launching = undefined;
		});
	browser = await launching;
	return browser;
}

export async function closeBrowser(): Promise<void> {
	const current = browser;
	browser = undefined;
	await current?.close();
}
