import { existsSync } from "node:fs";
import {
	BrowserDepsMissingError,
	BrowserNotFoundError,
	closeBrowser,
	findSystemBrowser,
	fontCacheStatus,
	getBrowser,
} from "@previewcord/png";

export interface DoctorReport {
	ok: boolean;
	command: "doctor";
	node: {
		version: string;
		required: string;
		ok: boolean;
		fix: string | null;
	};
	browser: {
		found: boolean;
		path: string | null;
		error: string | null;
		fix: string | null;
	};
	fonts: {
		cached: boolean;
		dir: string;
		faces: number;
		bytes: number;
		fetchedAt: string | null;
		fix: string | null;
	};
	missing: Array<{
		check: "node" | "browser" | "fonts";
		essential: boolean;
		message: string;
		fix: string | null;
	}>;
	durationMs: number;
}

const REQUIRED_NODE = ">=20.19";
const BROWSER_FIX = "npx -y playwright-core install --only-shell chromium";
const BROWSER_DEPS_FIX = "npx -y playwright install-deps chromium";
const FONTS_FIX = "previewcord fonts";

function nodeSupported(version: string): boolean {
	const match = /^v?(\d+)\.(\d+)/.exec(version);
	if (!match) return false;
	const major = Number(match[1]);
	const minor = Number(match[2]);
	return major > 20 || (major === 20 && minor >= 19);
}

async function checkBrowser(): Promise<DoctorReport["browser"]> {
	const override = process.env.PREVIEWCORD_CHROME || process.env.PLAYWRIGHT_EXECUTABLE_PATH;
	const overrideName = process.env.PREVIEWCORD_CHROME
		? "PREVIEWCORD_CHROME"
		: "PLAYWRIGHT_EXECUTABLE_PATH";
	if (override && !existsSync(override)) {
		return {
			found: false,
			path: override,
			error: `${overrideName} points to "${override}", which does not exist.`,
			fix: "unset PREVIEWCORD_CHROME (or point it at a Chrome, Chromium or Edge binary)",
		};
	}
	const system = findSystemBrowser();
	try {
		await getBrowser({ installBrowser: false });
		return {
			found: true,
			path: override ?? system ?? null,
			error: null,
			fix: null,
		};
	} catch (error) {
		if (error instanceof BrowserNotFoundError) {
			return {
				found: false,
				path: null,
				error: error.message,
				fix: BROWSER_FIX,
			};
		}
		if (error instanceof BrowserDepsMissingError) {
			return {
				found: false,
				path: override ?? system ?? null,
				error: error.message,
				fix: BROWSER_DEPS_FIX,
			};
		}
		return {
			found: false,
			path: override ?? system ?? null,
			error: error instanceof Error ? error.message : String(error),
			fix: BROWSER_FIX,
		};
	} finally {
		await closeBrowser().catch(() => undefined);
	}
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KiB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export async function runDoctor(): Promise<DoctorReport> {
	const started = performance.now();
	const nodeVersion = process.version;
	const nodeOk = nodeSupported(nodeVersion);
	const nodeFix = nodeOk ? null : "Install Node.js 20.19 or newer: https://nodejs.org";
	const browser = await checkBrowser();
	const fontState = await fontCacheStatus();
	const fonts: DoctorReport["fonts"] = {
		cached: fontState.cached,
		dir: fontState.dir,
		faces: fontState.faces,
		bytes: fontState.bytes,
		fetchedAt: fontState.fetchedAt,
		fix: fontState.cached ? null : FONTS_FIX,
	};
	const missing: DoctorReport["missing"] = [];
	if (!nodeOk) {
		missing.push({
			check: "node",
			essential: true,
			message: `Node ${nodeVersion} is older than ${REQUIRED_NODE}.`,
			fix: nodeFix,
		});
	}
	if (!browser.found) {
		missing.push({
			check: "browser",
			essential: true,
			message: browser.error ?? "No Chromium browser found.",
			fix: browser.fix,
		});
	}
	if (!fonts.cached) {
		missing.push({
			check: "fonts",
			essential: false,
			message: "Discord's gg sans and gg mono are not cached; previews use fallback fonts.",
			fix: fonts.fix,
		});
	}
	return {
		ok: nodeOk && browser.found,
		command: "doctor",
		node: {
			version: nodeVersion,
			required: REQUIRED_NODE,
			ok: nodeOk,
			fix: nodeFix,
		},
		browser,
		fonts,
		missing,
		durationMs: Math.round(performance.now() - started),
	};
}

export function formatDoctor(report: DoctorReport): string {
	const lines: string[] = [];
	lines.push(
		`Node     ${report.node.version} (needs ${report.node.required}): ${report.node.ok ? "ok" : "too old"}`,
	);
	if (report.node.fix) lines.push(`  fix: ${report.node.fix}`);
	if (report.browser.found) {
		lines.push(
			`Browser  found${report.browser.path ? ` (${report.browser.path})` : " (Playwright browser cache)"}`,
		);
	} else {
		lines.push(`Browser  not usable: ${report.browser.error ?? "no Chromium browser found"}`);
		if (report.browser.fix) lines.push(`  fix: ${report.browser.fix}`);
	}
	if (report.fonts.cached) {
		lines.push(
			`Fonts    cached (${report.fonts.faces} face(s), ${formatBytes(report.fonts.bytes)}) in ${report.fonts.dir}`,
		);
	} else {
		lines.push(
			`Fonts    not cached in ${report.fonts.dir} (optional; previews use fallback fonts)`,
		);
		if (report.fonts.fix) lines.push(`  fix: ${report.fonts.fix}`);
	}
	lines.push(report.ok ? "Ready." : "Missing required setup; run the fix command(s) above.");
	return lines.join("\n");
}
