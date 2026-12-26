/**
 * Timestamp formatting that mirrors the Discord client's en-US (moment.js) and en-GB formats.
 * `now` pins "Today"/"Yesterday" and relative times so renders are reproducible.
 */
export interface TimeOptions {
	now?: Date;
	timeZone?: string;
	locale?: TimeLocale;
}

/** The client languages whose date and time formats are drawn. */
export type TimeLocale = "en-US" | "en-GB";

const LOCALE: TimeLocale = "en-US";
const DEFAULT_TIME_ZONE = "UTC";

function parts(date: Date, timeZone: string | undefined = DEFAULT_TIME_ZONE) {
	const formatter = new Intl.DateTimeFormat(LOCALE, {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		timeZone,
	});
	const p = Object.fromEntries(formatter.formatToParts(date).map((x) => [x.type, x.value]));
	return { y: Number(p.year), m: Number(p.month), d: Number(p.day) };
}

function dayNumber(date: Date, timeZone: string | undefined = DEFAULT_TIME_ZONE): number {
	const { y, m, d } = parts(date, timeZone);
	return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function fmt(
	date: Date,
	options: Intl.DateTimeFormatOptions,
	timeZone: string | undefined = DEFAULT_TIME_ZONE,
	locale: TimeLocale = LOCALE,
): string {
	return new Intl.DateTimeFormat(locale === "en-GB" ? locale : LOCALE, { ...options, timeZone })
		.format(date)
		.replace(/\u202f/g, " ");
}

/** The client pads the hour in 24-hour locales ("05:46") but not in 12-hour ones ("5:46 AM"). */
const hour = (locale: TimeLocale | undefined) => (locale === "en-GB" ? "2-digit" : "numeric");

/** moment `LT`: 9:41 PM */
export const formatLT = (date: Date, tz?: string, locale?: TimeLocale) =>
	fmt(date, { hour: hour(locale), minute: "2-digit" }, tz, locale);
/** moment `LTS`: 9:41:30 PM */
export const formatLTS = (date: Date, tz?: string, locale?: TimeLocale) =>
	fmt(date, { hour: hour(locale), minute: "2-digit", second: "2-digit" }, tz, locale);
/** moment `L`: 12/21/2026 */
export const formatL = (date: Date, tz?: string, locale?: TimeLocale) =>
	fmt(date, { month: "2-digit", day: "2-digit", year: "numeric" }, tz, locale);
/** moment `LL`: December 21, 2026 */
export const formatLL = (date: Date, tz?: string, locale?: TimeLocale) =>
	fmt(date, { month: "long", day: "numeric", year: "numeric" }, tz, locale);

/** Embed footer time: "Today at 9:41 PM", "Yesterday at …" or "12/19/2026, 9:41 PM". */
export function formatCalendar(
	date: Date,
	{ now = new Date(), timeZone, locale }: TimeOptions = {},
): string {
	const diff = dayNumber(date, timeZone) - dayNumber(now, timeZone);
	const time = formatLT(date, timeZone, locale);
	if (diff === 0) return `Today at ${time}`;
	if (diff === -1) return `Yesterday at ${time}`;
	if (diff === 1) return `Tomorrow at ${time}`;
	return `${formatL(date, timeZone, locale)}, ${time}`;
}

/** Message header time: "9:41 PM" today, "Yesterday at 9:41 PM", else "12/19/2026, 9:41 PM". */
export function formatHeader(
	date: Date,
	{ now = new Date(), timeZone, locale }: TimeOptions = {},
): string {
	const diff = dayNumber(date, timeZone) - dayNumber(now, timeZone);
	const time = formatLT(date, timeZone, locale);
	if (diff === 0) return time;
	if (diff === -1) return `Yesterday at ${time}`;
	return `${formatL(date, timeZone, locale)}, ${time}`;
}

/** moment `fromNow()` thresholds and wording. */
export function formatRelative(date: Date, now: Date = new Date()): string {
	const seconds = (date.getTime() - now.getTime()) / 1000;
	const abs = Math.abs(seconds);
	const minutes = abs / 60;
	const hours = minutes / 60;
	const days = hours / 24;
	const months = days / 30.4375;
	const years = days / 365.25;
	let text: string;
	if (abs < 45) text = "a few seconds";
	else if (abs < 90) text = "a minute";
	else if (minutes < 45) text = `${Math.round(minutes)} minutes`;
	else if (minutes < 90) text = "an hour";
	else if (hours < 22) text = `${Math.round(hours)} hours`;
	else if (hours < 36) text = "a day";
	else if (days < 26) text = `${Math.round(days)} days`;
	else if (days < 46) text = "a month";
	else if (days < 320) text = `${Math.round(months)} months`;
	else if (days < 548) text = "a year";
	else text = `${Math.round(years)} years`;
	return seconds > 0 ? `in ${text}` : `${text} ago`;
}

/** `<t:unix:style>` markdown timestamps, matching the client's en-US output. */
export function formatMarkdownTimestamp(
	date: Date,
	style: string,
	{ now = new Date(), timeZone, locale }: TimeOptions = {},
): string {
	switch (style) {
		case "t":
			return formatLT(date, timeZone, locale);
		case "T":
			return formatLTS(date, timeZone, locale);
		case "d":
			return formatL(date, timeZone, locale);
		case "D":
			return formatLL(date, timeZone, locale);
		case "F":
			return `${fmt(date, { weekday: "long" }, timeZone, locale)}, ${formatLL(date, timeZone, locale)} at ${formatLT(date, timeZone, locale)}`;
		case "R":
			return formatRelative(date, now);
		default:
			return `${formatLL(date, timeZone, locale)} at ${formatLT(date, timeZone, locale)}`;
	}
}

/** Full tooltip-style date used in `title` attributes: "Sunday, December 21, 2026 at 9:41 PM". */
export function formatFull(date: Date, timeZone?: string, locale?: TimeLocale): string {
	return formatMarkdownTimestamp(date, "F", {
		...(timeZone ? { timeZone } : {}),
		...(locale ? { locale } : {}),
	});
}
