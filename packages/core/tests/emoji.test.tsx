import { describe, expect, it } from "bun:test";
import { ButtonStyle, ComponentType } from "discord-api-types/v10";
import { renderToStaticMarkup } from "react-dom/server";
import { Message } from "../src/components/Message.js";
import { splitEmoji, twemojiName, TWEMOJI_BASE, unicodeEmojiUrl } from "../src/lib/emoji.js";
import { parse } from "../src/markdown/parser.js";
import { renderMarkdown } from "../src/markdown/render.js";
import type { RenderMessage } from "../src/types.js";

const emojiIn = (text: string) =>
	splitEmoji(text)
		.filter((p) => p.type === "emoji")
		.map((p) => p.value);
const html = (data: RenderMessage) => renderToStaticMarkup(<Message data={data} />);

describe("unicode emoji", () => {
	it("names Twemoji files like the client", () => {
		expect(twemojiName("❤️")).toBe("2764");
		expect(twemojiName("1️⃣")).toBe("31-20e3");
		expect(twemojiName("👨‍💻")).toBe("1f468-200d-1f4bb");
		expect(twemojiName("🏴‍☠️")).toBe("1f3f4-200d-2620-fe0f");
	});

	it("keeps each sequence whole", () => {
		const sequences = ["👨‍👩‍👧‍👦", "👍🏽", "🇺🇸", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "#️⃣", "🏃🏿‍♀️‍➡️", "🧑🏻‍🤝‍🧑🏿", "❤️‍🔥"];
		expect(emojiIn(sequences.join(""))).toEqual(sequences);
	});

	it("leaves what the client does not draw as text", () => {
		expect(emojiIn("© ® ™ 1 # 🇽🇽 ok 👍")).toEqual(["👍"]);
		expect(unicodeEmojiUrl("™️")).toBeUndefined();
	});

	it("draws text-style characters only in a run that holds an emoji", () => {
		expect(emojiIn("I ❤ it")).toEqual([]);
		expect(emojiIn("I ❤ it 🎉")).toEqual(["❤", "🎉"]);
		expect(emojiIn("I ❤️ it")).toEqual(["❤️"]);
	});

	it("keeps an escaped emoji as text", () => {
		expect(parse("\\👍 👍")).toEqual([
			{ type: "text", content: "👍 " },
			{ type: "unicodeEmoji", emoji: "👍" },
		]);
		expect(parse("\\❤️ x")).toEqual([{ type: "text", content: "❤️ x" }]);
	});

	it("ends a run at punctuation, a blank line or a hard break, but not at a newline", () => {
		const drawn = (source: string) =>
			parse(source).flatMap((n) => (n.type === "unicodeEmoji" ? [n.emoji] : []));
		expect(drawn("✔ Verified. Welcome! 🎉")).toEqual(["🎉"]);
		expect(drawn("➡ Read the rules - then react ✅")).toEqual(["✅"]);
		expect(drawn("❤ a\n\n🎉")).toEqual(["🎉"]);
		expect(drawn("❤ a  \n🎉")).toEqual(["🎉"]);
		expect(drawn("❤ a\n🎉")).toEqual(["❤", "🎉"]);
	});
});

describe("jumbo emoji", () => {
	const jumbo = (source: string) =>
		renderToStaticMarkup(<>{renderMarkdown(source)}</>).includes("width:3rem");
	it("applies to messages of 1 to 30 emoji and whitespace", () => {
		expect(jumbo("🎉 <:wave:123>\n🔥")).toBe(true);
		expect(jumbo("🎉".repeat(30))).toBe(true);
		expect(jumbo("🎉".repeat(31))).toBe(false);
		expect(jumbo("🎉 hi")).toBe(false);
	});
});

describe("one emoji system on every surface", () => {
	const unicode = { name: "🎉" };
	const custom = { id: "123", name: "wave", animated: true };
	const option = (value: string, emoji: typeof unicode | typeof custom) => ({
		label: value,
		value,
		emoji,
		default: value === "a",
	});
	const buttons = [unicode, custom].map((emoji, i) => ({
		type: ComponentType.Button as const,
		style: ButtonStyle.Secondary as const,
		custom_id: `b${i}`,
		emoji,
	}));
	const select = {
		type: ComponentType.StringSelect as const,
		custom_id: "s",
		options: [option("a", unicode), option("b", custom)],
	};
	const rows = [
		{ type: ComponentType.ActionRow as const, components: buttons },
		{ type: ComponentType.ActionRow as const, components: [select] },
	];
	const reaction = (emoji: { id: string | null; name: string; animated?: boolean }) => ({
		count: 1,
		count_details: { burst: 0, normal: 1 },
		me: false,
		me_burst: false,
		burst_colors: [],
		emoji,
	});
	const text = "hi 🎉 <a:wave:123>";
	const surfaces: Record<string, RenderMessage> = {
		content: { content: text },
		embed: { embeds: [{ description: text }] },
		buttons: { components: [rows[0]!] },
		"open select": { components: [rows[1]!], preview: { openSelect: "s" } },
		reactions: {
			content: "x",
			reactions: [reaction({ id: null, name: "🎉" }), reaction(custom)],
		},
		poll: {
			poll: {
				question: { text: "?" },
				answers: [
					{ answer_id: 1, poll_media: { text: "a", emoji: { id: null, name: "🎉" } } },
					{ answer_id: 2, poll_media: { text: "b", emoji: custom } },
				],
				expiry: null,
				allow_multiselect: false,
				layout_type: 1,
			},
		},
		"Components V2": {
			flags: 1 << 15,
			components: [{ type: ComponentType.TextDisplay, content: text }, ...rows],
		},
	};
	it("draws Twemoji and CDN images on every surface", () => {
		const failures: string[] = [];
		for (const [name, data] of Object.entries(surfaces)) {
			try {
				const markup = html(data);
				expect(markup).toContain(`src="${TWEMOJI_BASE}/1f389.svg" alt="🎉" data-type="emoji"`);
				expect(markup).toContain(
					'/emojis/123.webp?size=96&amp;animated=true" alt=":wave:" data-type="emoji"',
				);
			} catch (error) {
				failures.push(`${name}: ${(error as Error).message}`);
			}
		}
		expect(failures).toEqual([]);
	});
});
