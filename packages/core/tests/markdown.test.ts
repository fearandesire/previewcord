import { describe, expect, it } from "bun:test";
import { parse, parseInline } from "../src/markdown/parser.js";

describe("parse — plain text", () => {
	it("returns a text node for a plain string", () => {
		expect(parse("hello")).toEqual([{ type: "text", content: "hello" }]);
	});

	it("returns an empty array for an empty string", () => {
		expect(parse("")).toEqual([]);
	});
});

describe("parse — bold/italic/underline/strike/spoiler", () => {
	it("parses **bold**", () => {
		expect(parse("**bold**")).toEqual([
			{ type: "bold", children: [{ type: "text", content: "bold" }] },
		]);
	});

	it("parses *italic*", () => {
		expect(parse("*italic*")).toEqual([
			{ type: "italic", children: [{ type: "text", content: "italic" }] },
		]);
	});

	it("parses __underline__", () => {
		expect(parse("__underline__")).toEqual([
			{ type: "underline", children: [{ type: "text", content: "underline" }] },
		]);
	});

	it("parses ~~strikethrough~~", () => {
		expect(parse("~~strike~~")).toEqual([
			{ type: "strike", children: [{ type: "text", content: "strike" }] },
		]);
	});

	it("parses ||spoiler||", () => {
		expect(parse("||secret||")).toEqual([
			{ type: "spoiler", children: [{ type: "text", content: "secret" }] },
		]);
	});

	it("parses ***bold italic***", () => {
		const result = parse("***both***");
		expect(result).toEqual([
			{
				type: "bold",
				children: [{ type: "italic", children: [{ type: "text", content: "both" }] }],
			},
		]);
	});
});

describe("parse — code", () => {
	it("parses `inline code`", () => {
		expect(parse("`code`")).toEqual([{ type: "inlineCode", code: "code" }]);
	});

	it("parses ```code block```", () => {
		expect(parse("```\nhello\n```")).toEqual([{ type: "codeBlock", language: "", code: "hello" }]);
	});

	it("parses ```ts code block with language```", () => {
		expect(parse("```ts\nconst x = 1;\n```")).toEqual([
			{ type: "codeBlock", language: "ts", code: "const x = 1;" },
		]);
	});

	it("inline code prevents inner formatting", () => {
		expect(parse("`**not bold**`")).toEqual([{ type: "inlineCode", code: "**not bold**" }]);
	});
});

describe("parse — blockquote", () => {
	it("parses > single-line blockquote", () => {
		expect(parse("> quote")).toEqual([
			{ type: "blockquote", children: [{ type: "text", content: "quote" }] },
		]);
	});

	it("parses >>> multi-line blockquote", () => {
		expect(parse(">>> line1\nline2")).toEqual([
			{
				type: "blockquote",
				children: [
					{ type: "text", content: "line1" },
					{ type: "lineBreak" },
					{ type: "text", content: "line2" },
				],
			},
		]);
	});
});

describe("parse — ATX headings", () => {
	it("parses # H1 and strips the marker", () => {
		expect(parse("# Item Offer")).toEqual([
			{ type: "heading", level: 1, children: [{ type: "text", content: "Item Offer" }] },
		]);
	});

	it("parses ## H2", () => {
		expect(parse("## Section")).toEqual([
			{ type: "heading", level: 2, children: [{ type: "text", content: "Section" }] },
		]);
	});

	it("parses ### H3", () => {
		expect(parse("### Subsection")).toEqual([
			{ type: "heading", level: 3, children: [{ type: "text", content: "Subsection" }] },
		]);
	});

	it("parses inline formatting inside a heading", () => {
		expect(parse("# Hello **world**")).toEqual([
			{
				type: "heading",
				level: 1,
				children: [
					{ type: "text", content: "Hello " },
					{ type: "bold", children: [{ type: "text", content: "world" }] },
				],
			},
		]);
	});

	it("parses a heading after a line break", () => {
		expect(parse("intro\n# Title")).toEqual([
			{ type: "text", content: "intro" },
			{ type: "lineBreak" },
			{ type: "heading", level: 1, children: [{ type: "text", content: "Title" }] },
		]);
	});

	it("does not treat a mid-line # as a heading", () => {
		expect(parse("see # Item Offer")).toEqual([{ type: "text", content: "see # Item Offer" }]);
	});

	it("does not treat #### as a heading", () => {
		expect(parse("#### too deep")).toEqual([{ type: "text", content: "#### too deep" }]);
	});

	it("does not treat #without-space as a heading", () => {
		expect(parse("#nope")).toEqual([{ type: "text", content: "#nope" }]);
	});
});

describe("parse — subtext", () => {
	it("parses -# subtext and strips the marker", () => {
		expect(parse("-# Echo · Page 1/3")).toEqual([
			{ type: "subtext", children: [{ type: "text", content: "Echo · Page 1/3" }] },
		]);
	});

	it("parses inline formatting inside subtext", () => {
		expect(parse("-# **bold** · <t:1700000000:R>")).toEqual([
			{
				type: "subtext",
				children: [
					{ type: "bold", children: [{ type: "text", content: "bold" }] },
					{ type: "text", content: " · " },
					{ type: "timestamp", unix: 1700000000, format: "R" },
				],
			},
		]);
	});

	it("parses subtext after a line break and stops at the next line", () => {
		expect(parse("body\n-# footer\nmore")).toEqual([
			{ type: "text", content: "body" },
			{ type: "lineBreak" },
			{ type: "subtext", children: [{ type: "text", content: "footer" }] },
			{ type: "lineBreak" },
			{ type: "text", content: "more" },
		]);
	});

	it("does not treat -#without-space as subtext", () => {
		expect(parse("-#nope")).toEqual([{ type: "text", content: "-#nope" }]);
	});

	it("does not treat a mid-line -# as subtext", () => {
		expect(parse("see -# footer")).toEqual([{ type: "text", content: "see -# footer" }]);
	});
});

describe("parse — mentions", () => {
	it("parses <@userid>", () => {
		expect(parse("<@123456>")).toEqual([{ type: "userMention", id: "123456" }]);
	});

	it("parses <@!userid> (legacy)", () => {
		expect(parse("<@!789>")).toEqual([{ type: "userMention", id: "789" }]);
	});

	it("parses <@&roleid>", () => {
		expect(parse("<@&111>")).toEqual([{ type: "roleMention", id: "111" }]);
	});

	it("parses <#channelid>", () => {
		expect(parse("<#222>")).toEqual([{ type: "channelMention", id: "222" }]);
	});

	it("parses @everyone", () => {
		expect(parse("@everyone")).toEqual([{ type: "everyoneMention", variant: "everyone" }]);
	});

	it("parses @here", () => {
		expect(parse("@here")).toEqual([{ type: "everyoneMention", variant: "here" }]);
	});
});

describe("parse — custom emoji", () => {
	it("parses <:name:id>", () => {
		expect(parse("<:wave:123>")).toEqual([
			{ type: "customEmoji", animated: false, name: "wave", id: "123" },
		]);
	});

	it("parses <a:name:id> (animated)", () => {
		expect(parse("<a:wave:456>")).toEqual([
			{ type: "customEmoji", animated: true, name: "wave", id: "456" },
		]);
	});
});

describe("parse — timestamps", () => {
	it("parses <t:unix> (default format)", () => {
		expect(parse("<t:1700000000>")).toEqual([{ type: "timestamp", unix: 1700000000, format: "f" }]);
	});

	it("parses <t:unix:R> (relative)", () => {
		expect(parse("<t:1700000000:R>")).toEqual([
			{ type: "timestamp", unix: 1700000000, format: "R" },
		]);
	});

	it("keeps an out-of-range timestamp as raw text", () => {
		expect(parse("<t:99999999999999999:R>")).toEqual([
			{ type: "text", content: "<t:99999999999999999:R>" },
		]);
	});
});

describe("parse — links", () => {
	it("parses [masked link](url)", () => {
		expect(parse("[click here](https://example.com)")).toEqual([
			{ type: "maskedLink", text: "click here", url: "https://example.com" },
		]);
	});

	it("parses a long run of unclosed brackets in roughly linear time", () => {
		const source = "[".repeat(100_000);
		const start = performance.now();
		expect(parse(source)).toEqual([{ type: "text", content: source }]);
		expect(performance.now() - start).toBeLessThan(1_000);
	});

	it("parses bare autolink", () => {
		expect(parse("https://example.com")).toEqual([
			{ type: "autolink", url: "https://example.com" },
		]);
	});
});

describe("parse — mixed content", () => {
	it("parses text before and after bold", () => {
		expect(parse("hello **world** ok")).toEqual([
			{ type: "text", content: "hello " },
			{ type: "bold", children: [{ type: "text", content: "world" }] },
			{ type: "text", content: " ok" },
		]);
	});

	it("parses line break between words", () => {
		expect(parse("a\nb")).toEqual([
			{ type: "text", content: "a" },
			{ type: "lineBreak" },
			{ type: "text", content: "b" },
		]);
	});
});

describe("parse — registered command mentions", () => {
	it("parses a command and its subcommand without displaying the ID", () => {
		expect(parse("</gamestate run:123456789012345678>")).toEqual([
			{ type: "commandMention", name: "gamestate run", id: "123456789012345678" },
		]);
	});
	it("keeps incomplete mentions as literal text", () => {
		expect(parse("</setaskings:not-an-id>")).toEqual([
			{ type: "text", content: "</setaskings:not-an-id>" },
		]);
	});
});

describe("parse — hostile input", () => {
	it("matches inline code exactly like the client's regex", () => {
		const client = /^(`+)([\s\S]*?[^`])\1(?!`)/;
		const alphabet = ["`", "`", "a", " "];
		for (let n = 0; n < 4 ** 8; n++) {
			let source = "`";
			for (let i = 0, rest = n; i < 8; i++, rest = Math.floor(rest / 4))
				source += alphabet[rest % 4];
			const m = client.exec(source);
			const first = parseInline(source)[0];
			if (!m) {
				if (first?.type === "inlineCode") throw new Error(`${JSON.stringify(source)} is not code`);
				continue;
			}
			const code = m[1]!.length > 1 ? m[2]!.trim() : m[2]!;
			if (first?.type !== "inlineCode" || first.code !== code)
				throw new Error(`${JSON.stringify(source)}: ${JSON.stringify(first)}`);
		}
	});
	it("parses a long run of backticks quickly", () => {
		const start = performance.now();
		parse("`".repeat(4096));
		parse("`a``b```".repeat(500));
		expect(performance.now() - start).toBeLessThan(1000);
	});
	it("does not nest quotes, so repeated markers cannot overflow the stack", () => {
		expect(parse("> > a")).toEqual([
			{ type: "blockquote", children: [{ type: "text", content: "> a" }] },
		]);
		expect(parse("> ".repeat(2000))).toHaveLength(1);
	});
});
