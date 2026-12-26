import { describe, expect, it } from "bun:test";
import { parse, parseInline } from "../src/markdown/parser.js";

function checkAll<T>(cases: Array<[string, T, unknown]>, run: (input: T) => unknown) {
	const failures: string[] = [];
	for (const [name, input, expected] of cases) {
		try {
			expect(run(input)).toEqual(expected);
		} catch (error) {
			failures.push(`${name}: ${(error as Error).message}`);
		}
	}
	expect(failures).toEqual([]);
}

describe("parse — plain text", () => {
	it("returns a text node for a plain string and an empty array for an empty string", () => {
		checkAll(
			[
				["plain", "hello", [{ type: "text", content: "hello" }]],
				["empty", "", []],
			],
			parse,
		);
	});
});

describe("parse — bold/italic/underline/strike/spoiler", () => {
	it("parses every inline style", () => {
		checkAll(
			[
				["**bold**", "**bold**", [{ type: "bold", children: [{ type: "text", content: "bold" }] }]],
				[
					"*italic*",
					"*italic*",
					[{ type: "italic", children: [{ type: "text", content: "italic" }] }],
				],
				[
					"__underline__",
					"__underline__",
					[{ type: "underline", children: [{ type: "text", content: "underline" }] }],
				],
				[
					"~~strike~~",
					"~~strike~~",
					[{ type: "strike", children: [{ type: "text", content: "strike" }] }],
				],
				[
					"||spoiler||",
					"||secret||",
					[{ type: "spoiler", children: [{ type: "text", content: "secret" }] }],
				],
				[
					"***bold italic***",
					"***both***",
					[
						{
							type: "bold",
							children: [{ type: "italic", children: [{ type: "text", content: "both" }] }],
						},
					],
				],
			],
			parse,
		);
	});
});

describe("parse — code", () => {
	it("parses inline code and fenced code blocks", () => {
		checkAll(
			[
				["`code`", "`code`", [{ type: "inlineCode", code: "code" }]],
				[
					"```code block```",
					"```\nhello\n```",
					[{ type: "codeBlock", language: "", code: "hello" }],
				],
				[
					"```ts code block with language```",
					"```ts\nconst x = 1;\n```",
					[{ type: "codeBlock", language: "ts", code: "const x = 1;" }],
				],
				[
					"inline code prevents inner formatting",
					"`**not bold**`",
					[{ type: "inlineCode", code: "**not bold**" }],
				],
			],
			parse,
		);
	});
});

describe("parse — blockquote", () => {
	it("parses single-line and multi-line blockquotes", () => {
		checkAll(
			[
				[
					"> single-line blockquote",
					"> quote",
					[{ type: "blockquote", children: [{ type: "text", content: "quote" }] }],
				],
				[
					">>> multi-line blockquote",
					">>> line1\nline2",
					[
						{
							type: "blockquote",
							children: [
								{ type: "text", content: "line1" },
								{ type: "lineBreak" },
								{ type: "text", content: "line2" },
							],
						},
					],
				],
			],
			parse,
		);
	});
});

describe("parse — ATX headings", () => {
	it("parses headings and leaves non-headings as text", () => {
		checkAll(
			[
				[
					"# H1",
					"# Item Offer",
					[{ type: "heading", level: 1, children: [{ type: "text", content: "Item Offer" }] }],
				],
				[
					"## H2",
					"## Section",
					[{ type: "heading", level: 2, children: [{ type: "text", content: "Section" }] }],
				],
				[
					"### H3",
					"### Subsection",
					[{ type: "heading", level: 3, children: [{ type: "text", content: "Subsection" }] }],
				],
				[
					"inline formatting inside a heading",
					"# Hello **world**",
					[
						{
							type: "heading",
							level: 1,
							children: [
								{ type: "text", content: "Hello " },
								{ type: "bold", children: [{ type: "text", content: "world" }] },
							],
						},
					],
				],
				[
					"heading after a line break",
					"intro\n# Title",
					[
						{ type: "text", content: "intro" },
						{ type: "lineBreak" },
						{ type: "heading", level: 1, children: [{ type: "text", content: "Title" }] },
					],
				],
				["mid-line #", "see # Item Offer", [{ type: "text", content: "see # Item Offer" }]],
				["#### too deep", "#### too deep", [{ type: "text", content: "#### too deep" }]],
				["#without-space", "#nope", [{ type: "text", content: "#nope" }]],
			],
			parse,
		);
	});
});

describe("parse — subtext", () => {
	it("parses subtext and leaves non-subtext as text", () => {
		checkAll(
			[
				[
					"-# subtext",
					"-# Echo · Page 1/3",
					[{ type: "subtext", children: [{ type: "text", content: "Echo · Page 1/3" }] }],
				],
				[
					"inline formatting inside subtext",
					"-# **bold** · <t:1700000000:R>",
					[
						{
							type: "subtext",
							children: [
								{ type: "bold", children: [{ type: "text", content: "bold" }] },
								{ type: "text", content: " · " },
								{ type: "timestamp", unix: 1700000000, format: "R" },
							],
						},
					],
				],
				[
					"subtext after a line break and stops at the next line",
					"body\n-# footer\nmore",
					[
						{ type: "text", content: "body" },
						{ type: "lineBreak" },
						{ type: "subtext", children: [{ type: "text", content: "footer" }] },
						{ type: "lineBreak" },
						{ type: "text", content: "more" },
					],
				],
				["-#without-space", "-#nope", [{ type: "text", content: "-#nope" }]],
				["mid-line -#", "see -# footer", [{ type: "text", content: "see -# footer" }]],
			],
			parse,
		);
	});
});

describe("parse — mentions", () => {
	it("parses every mention form", () => {
		checkAll(
			[
				["<@userid>", "<@123456>", [{ type: "userMention", id: "123456" }]],
				["<@!userid> (legacy)", "<@!789>", [{ type: "userMention", id: "789" }]],
				["<@&roleid>", "<@&111>", [{ type: "roleMention", id: "111" }]],
				["<#channelid>", "<#222>", [{ type: "channelMention", id: "222" }]],
				["@everyone", "@everyone", [{ type: "everyoneMention", variant: "everyone" }]],
				["@here", "@here", [{ type: "everyoneMention", variant: "here" }]],
			],
			parse,
		);
	});
});

describe("parse — custom emoji", () => {
	it("parses static and animated custom emoji", () => {
		checkAll(
			[
				[
					"<:name:id>",
					"<:wave:123>",
					[{ type: "customEmoji", animated: false, name: "wave", id: "123" }],
				],
				[
					"<a:name:id> (animated)",
					"<a:wave:456>",
					[{ type: "customEmoji", animated: true, name: "wave", id: "456" }],
				],
			],
			parse,
		);
	});
});

describe("parse — timestamps", () => {
	it("parses timestamp formats and keeps out-of-range timestamps as text", () => {
		checkAll(
			[
				[
					"<t:unix> (default format)",
					"<t:1700000000>",
					[{ type: "timestamp", unix: 1700000000, format: "f" }],
				],
				[
					"<t:unix:R> (relative)",
					"<t:1700000000:R>",
					[{ type: "timestamp", unix: 1700000000, format: "R" }],
				],
				[
					"out-of-range timestamp",
					"<t:99999999999999999:R>",
					[{ type: "text", content: "<t:99999999999999999:R>" }],
				],
			],
			parse,
		);
	});
});

describe("parse — links", () => {
	it("parses masked links and bare autolinks", () => {
		checkAll(
			[
				[
					"[masked link](url)",
					"[click here](https://example.com)",
					[{ type: "maskedLink", text: "click here", url: "https://example.com" }],
				],
				[
					"bare autolink",
					"https://example.com",
					[{ type: "autolink", url: "https://example.com" }],
				],
			],
			parse,
		);
	});
});

describe("parse — mixed content", () => {
	it("parses text around formatting and line breaks", () => {
		checkAll(
			[
				[
					"text before and after bold",
					"hello **world** ok",
					[
						{ type: "text", content: "hello " },
						{ type: "bold", children: [{ type: "text", content: "world" }] },
						{ type: "text", content: " ok" },
					],
				],
				[
					"line break between words",
					"a\nb",
					[{ type: "text", content: "a" }, { type: "lineBreak" }, { type: "text", content: "b" }],
				],
			],
			parse,
		);
	});
});

describe("parse — registered command mentions", () => {
	it("parses a command mention and keeps incomplete mentions as text", () => {
		checkAll(
			[
				[
					"command and subcommand",
					"</gamestate run:123456789012345678>",
					[{ type: "commandMention", name: "gamestate run", id: "123456789012345678" }],
				],
				[
					"incomplete mention",
					"</setaskings:not-an-id>",
					[{ type: "text", content: "</setaskings:not-an-id>" }],
				],
			],
			parse,
		);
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
	it("parses long runs of brackets and backticks quickly", () => {
		const start = performance.now();
		const source = "[".repeat(100_000);
		expect(parse(source)).toEqual([{ type: "text", content: source }]);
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

describe("parse — lists", () => {
	it("keeps a bullet list followed directly by a numbered list as one list", () => {
		const nodes = parse("- one\n- two\n  - nested\n1. Numbered\n2. Second");
		expect(nodes).toHaveLength(1);
		const list = nodes[0]!;
		expect(list.type).toBe("list");
		if (list.type !== "list") return;
		expect(list.ordered).toBe(false);
		expect(list.items).toHaveLength(4);
		expect(list.items[1]).toEqual([
			{ type: "text", content: "two" },
			{
				type: "list",
				ordered: false,
				start: 1,
				items: [[{ type: "text", content: "nested" }]],
			},
		]);
	});
	it("takes orderedness from the first item", () => {
		const nodes = parse("1. one\n- two");
		expect(nodes).toHaveLength(1);
		expect(nodes[0]).toMatchObject({ type: "list", ordered: true, start: 1 });
	});
});
