import { describe, expect, it } from "bun:test";
import { AllowedMentionsTypes, ButtonStyle, ComponentType } from "discord-api-types/v10";
import { renderToStaticMarkup } from "react-dom/server";
import { formatFileSize } from "../src/lib/fileSize.js";
import { pollTimeLeft } from "../src/components/classic/Poll.js";
import { continuesGroup, isMentioned, Message, MessageList } from "../src/components/Message.js";
import { fitMedia, groupEmbeds } from "../src/components/v1/Embed.js";
import { fileIconKind } from "../src/lib/fileIcons.js";
import {
	formatCalendar,
	formatHeader,
	formatMarkdownTimestamp,
	formatRelative,
} from "../src/lib/time.js";
import { parseAnsi } from "../src/markdown/ansi.js";
import type { RenderMessage } from "../src/types.js";

const UTC = { timeZone: "UTC" };
const author = { name: "Echo", bot: true };

describe("time formats", () => {
	const now = new Date("2026-12-21T21:00:00Z");
	it("formats calendar, header, markdown timestamp and relative times", () => {
		expect(formatCalendar(new Date("2026-12-21T19:41:00Z"), { now, ...UTC })).toBe(
			"Today at 7:41 PM",
		);
		expect(formatCalendar(new Date("2026-12-20T08:05:00Z"), { now, ...UTC })).toBe(
			"Yesterday at 8:05 AM",
		);
		expect(formatCalendar(new Date("2026-11-02T15:04:00Z"), { now, ...UTC })).toBe(
			"11/02/2026, 3:04 PM",
		);
		expect(formatHeader(new Date("2026-12-21T19:41:00Z"), { now, ...UTC })).toBe("7:41 PM");
		expect(formatHeader(new Date("2026-12-20T08:05:00Z"), { now, ...UTC })).toBe(
			"Yesterday at 8:05 AM",
		);
		expect(formatHeader(new Date("2026-11-02T15:04:00Z"), { now, ...UTC })).toBe(
			"11/02/2026, 3:04 PM",
		);
		const date = new Date("2026-12-26T16:41:00Z");
		const out = (style: string) => formatMarkdownTimestamp(date, style, { now, ...UTC });
		expect(out("t")).toBe("4:41 PM");
		expect(out("T")).toBe("4:41:00 PM");
		expect(out("d")).toBe("12/26/2026");
		expect(out("D")).toBe("December 26, 2026");
		expect(out("f")).toBe("December 26, 2026 at 4:41 PM");
		expect(out("F")).toBe("Saturday, December 26, 2026 at 4:41 PM");
		expect(out("R")).toBe("in 5 days");
		expect(formatRelative(new Date(now.getTime() - 30_000), now)).toBe("a few seconds ago");
		expect(formatRelative(new Date(now.getTime() - 50 * 60_000), now)).toBe("an hour ago");
	});
	it("defaults to UTC when no time zone is set", () => {
		const instant = new Date("2026-12-21T21:00:00Z");
		expect(formatCalendar(new Date("2026-12-21T19:41:00Z"), { now: instant })).toBe(
			"Today at 7:41 PM",
		);
		expect(formatHeader(new Date("2026-12-21T19:41:00Z"), { now: instant })).toBe("7:41 PM");
		expect(formatMarkdownTimestamp(new Date("2026-12-26T16:41:00Z"), "F", { now: instant })).toBe(
			"Saturday, December 26, 2026 at 4:41 PM",
		);
	});
	it("ignores the host time zone when formatting", () => {
		const entry = new URL("../src/lib/time.ts", import.meta.url).href;
		const proc = Bun.spawnSync(
			[
				"bun",
				"-e",
				`import { formatCalendar } from ${JSON.stringify(entry)}; console.log(formatCalendar(new Date("2026-12-21T19:41:00Z"), { now: new Date("2026-12-21T21:00:00Z") }));`,
			],
			{ env: { ...process.env, TZ: "America/New_York" } },
		);
		expect(proc.stdout.toString().trim()).toBe("Today at 7:41 PM");
	});
});

describe("message header", () => {
	const base: RenderMessage = {
		author,
		content: "x",
		timestamp: "2026-12-21T19:41:00Z",
		now: "2026-12-21T21:00:00Z",
		timeZone: "UTC",
	};
	it("shows the time alone for today and a comma-joined date otherwise", () => {
		const today = renderToStaticMarkup(<Message data={base} />);
		expect(today).toContain(">7:41 PM</time>");
		expect(today).not.toContain("Today at");
		const older = renderToStaticMarkup(
			<Message data={{ ...base, timestamp: "2026-11-02T15:04:00Z" }} />,
		);
		expect(older).toContain(">11/02/2026, 3:04 PM</time>");
	});
});

describe("mention highlight", () => {
	const base: RenderMessage = {
		author,
		content: "hi",
		timestamp: "2026-12-21T19:41:00Z",
		now: "2026-12-21T21:00:00Z",
		timeZone: "UTC",
	};
	const mentionBg = "background-color:rgb(248 163 0 / 0.078)";
	const mentionBar = "background-color:#ea9800";
	const ephemeralBg = "background-color:rgb(88 101 242 / 0.05)";
	const ephemeralBar = "background-color:#5865f2";
	it("draws the mention background and bar from an explicit flag, winning over ephemeral", () => {
		const explicit = renderToStaticMarkup(<Message data={{ ...base, mentioned: true }} />);
		expect(explicit).toContain(mentionBg);
		expect(explicit).toContain(mentionBar);
		const both = renderToStaticMarkup(<Message data={{ ...base, flags: 64, mentioned: true }} />);
		expect(both).toContain(mentionBg);
		expect(both).toContain(mentionBar);
		expect(both).not.toContain(ephemeralBg);
		expect(both).not.toContain(ephemeralBar);
		expect(both).toContain("Only you can see this");
		const ephemeral = renderToStaticMarkup(<Message data={{ ...base, flags: 64 }} />);
		expect(ephemeral).toContain(ephemeralBg);
		expect(ephemeral).toContain(ephemeralBar);
	});
	it("derives the highlight only where the payload makes it certain", () => {
		const ephemeralMention: RenderMessage = {
			...base,
			flags: 64,
			content: "Hey <@3>, this reply mentions you.",
			interaction: { name: "vis-ephemeral-mention", user: { name: "elyxirbot", id: "3" } },
		};
		expect(isMentioned(ephemeralMention)).toBe(true);
		expect(isMentioned({ ...ephemeralMention, flags: 0 })).toBe(false);
		expect(isMentioned({ ...ephemeralMention, content: "Hi `<@3>`" })).toBe(false);
		expect(isMentioned({ ...ephemeralMention, content: "```\n<@3>\n```" })).toBe(false);
		expect(isMentioned({ ...base, content: "Heads up @everyone" })).toBe(true);
		expect(isMentioned({ ...base, content: "Heads up @here" })).toBe(true);
		expect(isMentioned({ ...base, content: "hi", mention_everyone: true })).toBe(true);
		expect(isMentioned({ ...base, content: "Heads up @everyone", mention_everyone: false })).toBe(
			false,
		);
		expect(
			isMentioned({
				...base,
				content: "Heads up @everyone",
				allowed_mentions: { parse: [AllowedMentionsTypes.User] },
			}),
		).toBe(false);
		expect(isMentioned({ ...base, content: "`@everyone`" })).toBe(false);
		expect(isMentioned({ ...base, content: "Heads up @everyone", mentioned: false })).toBe(false);
	});
});

describe("interaction header", () => {
	it("draws the command as a chip with an icon and no slash", () => {
		const html = renderToStaticMarkup(
			<Message
				data={{
					author,
					content: "x",
					interaction: { name: "vis-public", user: { name: "elyxirbot" } },
				}}
			/>,
		);
		expect(html).toContain(">vis-public<");
		expect(html).not.toContain("/vis-public");
		expect(html).toContain("background-color:rgb(88 101 242 / 0.239)");
		expect(html).toContain("color:#4d96ee");
		expect(html).toMatch(/<svg[^>]*width="10"[^>]*height="10"/);
	});
});

describe("message grouping", () => {
	const at = (t: string): RenderMessage => ({ author, content: "x", timestamp: t });
	it("groups the same author within seven minutes and starts a group otherwise", () => {
		expect(continuesGroup(at("2026-12-21T10:00:00Z"), at("2026-12-21T10:07:00Z"))).toBe(true);
		expect(continuesGroup(at("2026-12-21T10:00:00Z"), at("2026-12-21T10:07:01Z"))).toBe(false);
		const prev = at("2026-12-21T10:00:00Z");
		expect(continuesGroup(prev, { ...at("2026-12-21T10:01:00Z"), author: { name: "Nova" } })).toBe(
			false,
		);
		expect(continuesGroup(prev, { ...at("2026-12-21T10:01:00Z"), referenced_message: prev })).toBe(
			false,
		);
		expect(
			continuesGroup(prev, {
				...at("2026-12-21T10:01:00Z"),
				interaction: { name: "play", user: { name: "Nova" } },
			}),
		).toBe(false);
	});
	it("draws one header per group", () => {
		const html = renderToStaticMarkup(
			<MessageList messages={[at("2026-12-21T10:00:00Z"), at("2026-12-21T10:01:00Z")]} />,
		);
		expect(html.match(/<h3/g)).toHaveLength(1);
	});
});

describe("embeds", () => {
	it("fits media inside the client's box without upscaling", () => {
		expect(fitMedia(1600, 900, { width: 400, height: 300 })).toEqual({ width: 400, height: 225 });
		expect(fitMedia(100, 50, { width: 400, height: 300 })).toEqual({ width: 100, height: 50 });
		expect(fitMedia(undefined, 50, { width: 400, height: 300 })).toBeUndefined();
	});
	it("merges same-url image embeds into one gallery", () => {
		const url = "https://example.com";
		const groups = groupEmbeds([
			{ url, title: "A", image: { url: "https://a.test/1.png" } },
			{ url, image: { url: "https://a.test/2.png" } },
			{ url: "https://other.test", image: { url: "https://a.test/3.png" } },
		]);
		expect(groups.map((g) => g.images.length)).toEqual([2, 1]);
	});
	it("joins an embed footer timestamp with a comma", () => {
		const html = renderToStaticMarkup(
			<Message
				data={{
					embeds: [{ title: "x", timestamp: "2025-12-06T05:46:40.000Z" }],
					now: "2026-12-21T21:00:00Z",
					timeZone: "UTC",
				}}
			/>,
		);
		expect(html).toContain("12/06/2025, 5:46 AM");
	});
	it("treats color 0xFFFFFF as no color", () => {
		const html = renderToStaticMarkup(
			<Message data={{ embeds: [{ title: "x", color: 0xffffff }] }} />,
		);
		expect(html).not.toContain("#ffffff");
	});
});

describe("components", () => {
	it("labels premium buttons from preview SKU data, else Product Unavailable", () => {
		const premium = (sku_id: string): RenderMessage => ({
			preview: { skus: { "1": { name: "Plus", price: "$4.99" } } },
			components: [
				{
					type: ComponentType.ActionRow,
					components: [{ type: ComponentType.Button, style: ButtonStyle.Premium, sku_id }],
				},
			],
		});
		expect(renderToStaticMarkup(<Message data={premium("1")} />)).toContain("Plus - $4.99");
		expect(renderToStaticMarkup(<Message data={premium("2")} />)).toContain("Product Unavailable");
	});
	it("opens only the select named in preview.openSelect", () => {
		const data: RenderMessage = {
			preview: { openSelect: "a" },
			components: [
				{
					type: ComponentType.ActionRow,
					components: [
						{
							type: ComponentType.StringSelect,
							custom_id: "a",
							options: [{ label: "Only option", value: "1" }],
						},
					],
				},
				{
					type: ComponentType.ActionRow,
					components: [{ type: ComponentType.UserSelect, custom_id: "b" }],
				},
			],
		};
		const html = renderToStaticMarkup(<Message data={data} />);
		expect(html.match(/role="listbox"/g)).toHaveLength(1);
		expect(html).toContain("Only option");
		expect(html).toContain("Make a selection");
	});
});

describe("chrome helpers", () => {
	it("formats file sizes, picks file icons, counts poll time and parses ANSI", () => {
		expect(formatFileSize(512)).toBe("512 bytes");
		expect(formatFileSize(2_483_021)).toBe("2.37 MB");
		expect(fileIconKind("report.pdf")).toBe("acrobat");
		expect(fileIconKind("bot.ts")).toBe("code");
		expect(fileIconKind("x.bin", "video/mp4")).toBe("video");
		expect(fileIconKind("x.bin")).toBe("unknown");
		const now = new Date("2026-12-21T00:00:00Z");
		const later = (ms: number) => new Date(now.getTime() + ms);
		expect(pollTimeLeft(later(3 * 86_400_000), now)).toBe("3d left");
		expect(pollTimeLeft(later(22 * 3_600_000), now)).toBe("22h left");
		expect(pollTimeLeft(later(30_000), now)).toBe("< 1m left");
		expect(pollTimeLeft(later(-1), now)).toBeUndefined();
		const spans = parseAnsi("\u001b[1;31mred\u001b[0m plain");
		expect(spans.map((s) => s.text)).toEqual(["red", " plain"]);
	});
});

describe("embed media", () => {
	it("resolves attachment:// in author and footer icons", () => {
		const icon = "data:image/png;base64,AAAA";
		const html = renderToStaticMarkup(
			<Message
				data={{
					author,
					files: [{ name: "icon.png", url: icon }],
					embeds: [
						{
							author: { name: "Nova", icon_url: "attachment://icon.png" },
							footer: { text: "Footer", icon_url: "attachment://icon.png" },
						},
					],
				}}
			/>,
		);
		expect(html.split(`src="${icon}"`)).toHaveLength(3);
		expect(html).not.toContain("attachment://");
	});
});

describe("create-request payloads", () => {
	const html = (data: RenderMessage) => renderToStaticMarkup(<Message data={data} />);

	it("draws an attachment that has only a filename, linked when files holds it", () => {
		const attachments = [{ id: "0", filename: "report.pdf" }];
		const bare = html({ content: "Report", attachments });
		expect(bare).toContain("report.pdf");
		expect(bare).not.toContain("href=");
		const files = [{ name: "report.pdf", url: "https://cdn.test/report.pdf" }];
		expect(html({ attachments, files })).toContain('href="https://cdn.test/report.pdf"');
	});
	it("draws an image attachment from files, or as a file card without a source", () => {
		const attachments = [{ id: "0", filename: "chart.png" }];
		const files = [{ name: "chart.png", url: "https://cdn.test/chart.png" }];
		expect(html({ attachments, files })).toContain('src="https://cdn.test/chart.png"');
		expect(html({ attachments })).toContain("chart.png");
	});
	it("keeps the player box of a video whose source cannot be embedded", () => {
		const url = "data:video/mp4;base64,AAAA";
		const video = { id: "0", filename: "clip.mp4", url, width: 320, height: 180 };
		expect(html({ attachments: [video] })).toContain(
			"width:320px;max-width:100%;aspect-ratio:320 / 180",
		);
	});
	it("does not list an attachment an embed already shows", () => {
		const out = html({
			embeds: [{ title: "Chart", image: { url: "attachment://chart.png" } }],
			attachments: [
				{ id: "0", filename: "chart.png" },
				{ id: "1", filename: "notes.txt" },
			],
			files: [{ name: "chart.png", url: "https://cdn.test/chart.png" }],
		});
		expect(out.match(/<img[^>]*src="https:\/\/cdn\.test\/chart\.png"/g)).toHaveLength(1);
		expect(out).toContain("notes.txt");
	});
	it("shows the time left of a poll sent with a duration", () => {
		const out = html({
			poll: {
				question: { text: "Lunch?" },
				answers: [{ poll_media: { text: "Ramen" } }, { poll_media: { text: "Tacos" } }],
				duration: 72,
				results: {},
			},
		});
		expect(out).toContain("3d left");
		expect(out).toContain("Tacos");
	});
});

describe("same-url embeds", () => {
	const url = "https://example.com";
	const image = { url: "https://a.test/1.png", width: 400, height: 200 };
	it("draws one merged image at its own size, not in the four-image grid", () => {
		const out = renderToStaticMarkup(
			<Message
				data={{
					embeds: [
						{ url, title: "First" },
						{ url, image },
					],
				}}
			/>,
		);
		expect(out).toContain("width:400px;height:200px");
		expect(out).not.toContain("height:350px");
	});
	it("shows one embed per url, like the client, and drops what later ones add besides an image", () => {
		const groups = groupEmbeds([
			{ url, title: "A", image },
			{ url: "https://other.test", title: "B" },
			{ url, title: "C", image },
			{ url, title: "D" },
		]);
		expect(groups.map((g) => [g.embed.title, g.images.length])).toEqual([
			["A", 2],
			["B", 0],
		]);
	});
	it("draws no media box for a video without a usable thumbnail", () => {
		const out = renderToStaticMarkup(
			<Message
				data={{
					embeds: [
						{ title: "x", video: { url: "https://a.test/v.mp4" }, thumbnail: { url: "nope" } },
					],
				}}
			/>,
		);
		expect(out).not.toContain("height:350px");
	});
});

it("never puts a link inside a link", () => {
	const nested = (data: RenderMessage) =>
		/<a [^>]*>(?:(?!<\/a>).)*<a /.test(renderToStaticMarkup(<Message data={data} />));
	expect(nested({ content: "[x https://c.test y](https://d.test)" })).toBe(false);
	expect(nested({ embeds: [{ url: "https://d.test", title: "see https://c.test" }] })).toBe(false);
});
