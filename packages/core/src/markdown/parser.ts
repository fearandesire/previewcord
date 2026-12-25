import type {
	MdNode,
	InlineNode,
	CodeBlockNode,
	BlockquoteNode,
	HeadingNode,
	SubtextNode,
	ListNode,
} from "./ast.js";
import { splitEmoji } from "../lib/emoji.js";

type Parse = (src: string) => MdNode[];

type Match = { 0: string; [group: number]: string | undefined };

type Rule = {
	regex: { exec(source: string): Match | null };
	/** Only match when the previous character is not a word character (`_italic_`). */
	wordBoundary?: boolean;
	parse(match: Match, inline: Parse, block: Parse): MdNode | MdNode[] | null;
};

const LIST_ITEM = /^( *)([-*]|\d{1,9}\.) +(\S[^\n]*)?$/;

function parseList(lines: string[], inline: Parse): ListNode[] {
	type Item = { indent: number; marker: string; text: string };
	const items: Item[] = lines.map((line) => {
		const m = LIST_ITEM.exec(line)!;
		return { indent: m[1]!.length, marker: m[2]!, text: m[3] ?? "" };
	});
	function build(slice: Item[]): ListNode {
		const base = slice[0]!;
		const ordered = /\d/.test(base.marker);
		const node: ListNode = {
			type: "list",
			ordered,
			start: ordered ? Math.min(Number.parseInt(base.marker, 10), 999_999_999) : 1,
			items: [],
		};
		let i = 0;
		while (i < slice.length) {
			const item = slice[i]!;
			const children: MdNode[] = inline(item.text);
			let j = i + 1;
			while (j < slice.length && slice[j]!.indent > base.indent) j++;
			if (j > i + 1) children.push(build(slice.slice(i + 1, j)));
			node.items.push(children);
			i = j;
		}
		return node;
	}
	const base = items[0]!.indent;
	const lists: ListNode[] = [];
	let runStart = 0;
	for (let i = 1; i <= items.length; i++) {
		const item = items[i];
		const sameKind =
			item && (item.indent > base || /\d/.test(item.marker) === /\d/.test(items[runStart]!.marker));
		if (sameKind) continue;
		lists.push(build(items.slice(runStart, i)));
		runStart = i;
	}
	return lists;
}

/**
 * Matches `^(`+)([\s\S]*?[^`])\1(?!`)` in one pass; the regex itself backtracks cubically on long runs.
 * The code closes at the first later run as long as the opening one, else the longest shorter run.
 */
const INLINE_CODE = {
	exec(source: string): Match | null {
		const open = /^`+/.exec(source)?.[0].length ?? 0;
		let ticks = 0;
		let end = 0;
		if (open > 0) {
			const runs = /`+/g;
			runs.lastIndex = open;
			for (let run = runs.exec(source); run && ticks < open; run = runs.exec(source)) {
				const length = run[0].length;
				if (length > ticks && length <= open) {
					ticks = length;
					end = run.index;
				}
			}
		}
		if (ticks === 0) return null;
		return [source.slice(0, end + ticks), source.slice(0, ticks), source.slice(ticks, end)];
	},
};

// Block rules only fire at line start (Discord line-anchored syntax).
const QUOTED_BLOCK_RULES: Rule[] = [
	// ```lang\ncode``` — a language tag needs a newline after it, otherwise it is code.
	{
		regex: /^```(?:([\w+#.-]+)?\n)?([\s\S]*?)```/,
		parse(m): CodeBlockNode | null {
			const code = (m[2] ?? "").replace(/^\n+/, "").trimEnd();
			if (!code && !m[1]) return null;
			return { type: "codeBlock", language: (m[1] ?? "").toLowerCase(), code };
		},
	},
	// # / ## / ### headings (one+ spaces after hashes; max three levels)
	{
		regex: /^(#{1,3})[ \t]+(\S[^\n]*)/,
		parse(m, inline): HeadingNode {
			const level = (m[1] ?? "#").length as 1 | 2 | 3;
			return { type: "heading", level, children: inline(m[2] ?? "") as InlineNode[] };
		},
	},
	// -# subtext (one+ spaces after marker; single line)
	{
		regex: /^-#[ \t]+(\S[^\n]*)/,
		parse(m, inline): SubtextNode {
			return { type: "subtext", children: inline(m[1] ?? "") as InlineNode[] };
		},
	},
	// - item / * item / 1. item, with indented nesting
	{
		regex: /^ *(?:[-*]|\d{1,9}\.) +\S[^\n]*(?:\n *(?:[-*]|\d{1,9}\.) +\S[^\n]*)*/,
		parse(m, inline): ListNode[] {
			return parseList(m[0].split("\n"), inline);
		},
	},
];

/** Quotes do not nest in the client: a "> " inside a quote is text. */
const BLOCK_RULES: Rule[] = [
	...QUOTED_BLOCK_RULES,
	// >>> rest-of-message blockquote
	{
		regex: /^>>> ([\s\S]+)/,
		parse(m, _inline, block): BlockquoteNode {
			return { type: "blockquote", children: block(m[1] ?? "") };
		},
	},
	// consecutive "> " lines form one blockquote
	{
		regex: /^> [^\n]*(?:\n> [^\n]*)*/,
		parse(m, _inline, block): BlockquoteNode {
			const body = m[0].split("\n").map((line) => line.slice(2));
			return { type: "blockquote", children: block(body.join("\n")) };
		},
	},
];

const INLINE_RULES: Rule[] = [
	// \* escapes markdown punctuation
	{
		regex: /^\\([^0-9A-Za-z\s])/u,
		parse(m) {
			return { type: "text", content: m[1] ?? "" };
		},
	},
	// ``code with ` inside`` and `code` (before bold/italic so backticks win)
	{
		regex: INLINE_CODE,
		parse(m) {
			const code = m[2] ?? "";
			return { type: "inlineCode", code: m[1]!.length > 1 ? code.trim() : code };
		},
	},
	// [text](url) or [text](<url>) masked link, with an optional "title"
	{
		regex: /^\[([^\]]{1,512})\]\(<?(https?:\/\/[^\s)>]{1,2048})>?(?: +"[^"]*")?\)/,
		parse(m) {
			return { type: "maskedLink", text: m[1] ?? "", url: m[2] ?? "" };
		},
	},
	// <https://url> autolink without embed
	{
		regex: /^<(https?:\/\/[^\s>]+)>/,
		parse(m) {
			return { type: "autolink", url: m[1] ?? "" };
		},
	},
	// <t:unix:format> timestamp
	{
		regex: /^<t:(-?\d{1,17})(?::([tTdDfFR]))?>/,
		parse(m) {
			const unix = Number(m[1]);
			if (Number.isNaN(new Date(unix * 1000).getTime())) {
				return { type: "text", content: m[0] };
			}
			return { type: "timestamp", unix, format: m[2] ?? "f" };
		},
	},
	// <a:name:id> animated custom emoji
	{
		regex: /^<a:(\w{1,32}):(\d{1,20})>/,
		parse(m) {
			return { type: "customEmoji", animated: true, name: m[1] ?? "", id: m[2] ?? "" };
		},
	},
	// <:name:id> static custom emoji
	{
		regex: /^<:(\w{1,32}):(\d{1,20})>/,
		parse(m) {
			return { type: "customEmoji", animated: false, name: m[1] ?? "", id: m[2] ?? "" };
		},
	},
	// </command [subcommand group] [subcommand]:id> registered command mention
	{
		regex: /^<\/([^:<>\n]+):(\d+)>/,
		parse(m) {
			return { type: "commandMention", name: m[1] ?? "", id: m[2] ?? "" };
		},
	},
	// <@&id> role mention (before user mention so <@& is not split)
	{
		regex: /^<@&(\d+)>/,
		parse(m) {
			return { type: "roleMention", id: m[1] ?? "" };
		},
	},
	// <@!id> or <@id> user mention
	{
		regex: /^<@!?(\d+)>/,
		parse(m) {
			return { type: "userMention", id: m[1] ?? "" };
		},
	},
	// <#id> channel mention
	{
		regex: /^<#(\d+)>/,
		parse(m) {
			return { type: "channelMention", id: m[1] ?? "" };
		},
	},
	// @everyone / @here
	{
		regex: /^@(everyone|here)\b/,
		parse(m) {
			return { type: "everyoneMention", variant: (m[1] ?? "everyone") as "everyone" | "here" };
		},
	},
	// https?:// autolink; trailing punctuation stays text, like the client
	{
		regex: /^https?:\/\/[^\s<]+[^<.,:;"')\]\s]/,
		parse(m) {
			return { type: "autolink", url: m[0] };
		},
	},
	// ***bold+italic*** (must be before ** and *)
	{
		regex: /^\*\*\*(?=\S)([\s\S]+?)\*\*\*(?!\*)/,
		parse(m, inline) {
			return {
				type: "bold",
				children: [{ type: "italic", children: inline(m[1] ?? "") as InlineNode[] }],
			};
		},
	},
	// **bold**
	{
		regex: /^\*\*(?=\S)([\s\S]+?)\*\*(?!\*)/,
		parse(m, inline) {
			return { type: "bold", children: inline(m[1] ?? "") as InlineNode[] };
		},
	},
	// *italic*
	{
		regex: /^\*(?=\S)((?:\*\*|[^*\n])+?)\*(?!\*)/,
		parse(m, inline) {
			return { type: "italic", children: inline(m[1] ?? "") as InlineNode[] };
		},
	},
	// ___underline+italic___ (must be before __ and _)
	{
		regex: /^___([\s\S]+?)___(?!_)/,
		parse(m, inline) {
			return {
				type: "underline",
				children: [{ type: "italic", children: inline(m[1] ?? "") as InlineNode[] }],
			};
		},
	},
	// __underline__
	{
		regex: /^__([\s\S]+?)__(?!_)/,
		parse(m, inline) {
			return { type: "underline", children: inline(m[1] ?? "") as InlineNode[] };
		},
	},
	// _italic_ only between word boundaries, so snake_case stays text
	{
		regex: /^_((?:__|\\[\s\S]|[^\\_\n])+?)_(?![\p{L}\p{N}_])/u,
		wordBoundary: true,
		parse(m, inline) {
			return { type: "italic", children: inline(m[1] ?? "") as InlineNode[] };
		},
	},
	// ~~strikethrough~~
	{
		regex: /^~~([\s\S]+?)~~(?!~)/,
		parse(m, inline) {
			return { type: "strike", children: inline(m[1] ?? "") as InlineNode[] };
		},
	},
	// ||spoiler||
	{
		regex: /^\|\|([\s\S]+?)\|\|/,
		parse(m, inline) {
			return { type: "spoiler", children: inline(m[1] ?? "") as InlineNode[] };
		},
	},
];

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** Characters that can start a rule; any other character is plain text, which keeps long runs linear. */
const RULE_START = /[\\`[<@h*_~|>#\-\d ]/;

/**
 * The client's text rule ends a run before punctuation, a blank line or a hard break, and looks for
 * emoji in each run on its own: in "\u2764 Thanks! \u{1F389}" the heart stays text.
 */
const TEXT_RUN = /[\s\S]+?(?=[^0-9A-Za-z\s\u00c0-\uffff]|\n\n|(?<! ) {2,}\n|$)/g;

function runRules(source: string, blockRules: Rule[], inline: Parse, block: Parse): MdNode[] {
	const nodes: MdNode[] = [];
	let text = "";
	let pos = 0;
	let atLineStart = true;

	const pushText = (value: string) => {
		value.split("\n").forEach((line, i) => {
			if (i > 0) nodes.push({ type: "lineBreak" });
			const last = nodes[nodes.length - 1];
			if (last?.type === "text") last.content += line;
			else if (line) nodes.push({ type: "text", content: line });
		});
	};
	const flushText = () => {
		for (const run of text.match(TEXT_RUN) ?? []) {
			for (const part of splitEmoji(run)) {
				if (part.type === "emoji") nodes.push({ type: "unicodeEmoji", emoji: part.value });
				else pushText(part.value);
			}
		}
		text = "";
	};

	while (pos < source.length) {
		const ch = String.fromCodePoint(source.codePointAt(pos)!);
		let matched = false;
		if (RULE_START.test(ch)) {
			const remaining = source.slice(pos);
			const rules: Rule[] = atLineStart ? [...blockRules, ...INLINE_RULES] : INLINE_RULES;
			for (const rule of rules) {
				if (rule.wordBoundary && pos > 0 && WORD_CHAR.test(source[pos - 1]!)) continue;
				const m: Match | null = rule.regex.exec(remaining);
				if (!m) continue;
				const result: MdNode | MdNode[] | null = rule.parse(m, inline, block);
				if (result === null) continue;
				const added: MdNode[] = Array.isArray(result) ? result : [result];
				flushText();
				for (const node of added) {
					// Escaped characters stay text, so they never join a run that is searched for emoji.
					if (node.type === "text") pushText(node.content);
					else nodes.push(node);
				}
				pos += m[0].length;
				atLineStart = false;
				matched = true;
				break;
			}
		}
		if (!matched) {
			const code = source.codePointAt(pos)!;
			const width = code > 0xffff ? 2 : 1;
			text += source.slice(pos, pos + width);
			pos += width;
			atLineStart = ch === "\n";
		}
	}

	flushText();
	return nodes;
}

/** Parse Discord markdown into an AST. Handles block + inline rules. */
export function parse(source: string): MdNode[] {
	return runRules(source, BLOCK_RULES, parseInline, parseQuoted);
}

function parseQuoted(source: string): MdNode[] {
	return runRules(source, QUOTED_BLOCK_RULES, parseInline, parseQuoted);
}

/** Parse only inline nodes (used for nested content like bold body). */
export function parseInline(source: string): InlineNode[] {
	return runRules(source, [], parseInline, parse) as InlineNode[];
}
