export {
	renderMessageToHtml,
	renderMessageToPng,
	renderModalToHtml,
	renderModalToPng,
	screenshotHtml,
	screenshotHtmlParts,
} from "./render.js";
export type { HtmlOptions, RenderModal, RenderOptions, RenderWarning } from "./render.js";

export {
	discoverFontFaces,
	downloadFonts,
	extractFontFaces,
	FONT_DIR_ENV,
	FONT_FAMILIES,
	FONT_ORIGIN,
	FONT_ORIGIN_ENV,
	FontDownloadError,
	fontCacheDir,
	fontCacheStatus,
	fontRemoveHint,
	loadCachedFontCss,
	stylesheetUrls,
} from "./fonts.js";
export type {
	CachedFontFace,
	DownloadFontsOptions,
	DownloadFontsResult,
	FontCachePathOptions,
	FontCacheStatus,
	FontErrorCode,
	FontFace,
	FontFamily,
	FontManifest,
} from "./fonts.js";

export { diffPngs } from "./diff.js";
export type { PngDiff, Rect } from "./diff.js";

export {
	BrowserDepsMissingError,
	BrowserNotFoundError,
	closeBrowser,
	findSystemBrowser,
	getBrowser,
	installBrowser,
} from "./browser.js";
export type { BrowserOptions } from "./browser.js";
