import type React from "react";
import { getDiscordTokens, type DiscordTokenSet } from "../tokens/discord.generated.js";
import { decimalToHex } from "../lib/color.js";
import { SPINE_DEFAULT } from "../lib/context.js";
import { FONT_CODE, FONT_PRIMARY } from "../lib/fonts.js";
import { Emoji } from "../components/chrome/Emoji.js";
import type { AnyEmoji } from "../lib/emoji.js";
import { safeUrl } from "../lib/safeUrl.js";
import type { DiscordTheme, DiscordTokens } from "../lib/theme.js";
import { formatFull, formatMarkdownTimestamp, type TimeOptions } from "../lib/time.js";
import type { MentionNames } from "../types.js";
import { Icon } from "../components/chrome/Icon.js";
import { parse } from "./parser.js";
import { highlight, type HighlightToken } from "./highlight.js";
import { parseAnsi } from "./ansi.js";
import type { MdNode, ListNode } from "./ast.js";

export interface RenderOptions {
	cdnBase?: string;
	theme?: DiscordTheme;
	/** "message" is chat text (16px, 22px emoji, jumbo emoji); "embed" is embed text (14px, 18px emoji). */
	variant?: "message" | "embed";
	/** Leave out the space above a leading heading and below a trailing one, as Text Displays do. */
	flush?: boolean;
	/** One line of text with block syntax flattened, as in reply previews. */
	inline?: boolean;
	/** The text sits inside a link, so links in it draw as plain text. */
	insideLink?: boolean;
	time?: TimeOptions;
	mentions?: MentionNames | undefined;
	/** @deprecated Ignored; colors come from the Discord token source. */
	tokens?: DiscordTokens;
	/** @deprecated Ignored. */
	styles?: unknown;
}

interface Ctx {
	t: DiscordTokenSet;
	theme: DiscordTheme;
	cdnBase: string;
	variant: "message" | "embed";
	flush: boolean;
	inline: boolean;
	insideLink: boolean;
	jumbo: boolean;
	time: TimeOptions;
	mentions: MentionNames;
}

/** Discord's hljs theme: scope → token name, checked innermost scope first. */
const HLJS_COLORS: [RegExp, string][] = [
	[/^hljs-(keyword|doctag|template-tag|template-variable)$/, "text-code-keyword"],
	[/^hljs-(type|built_in)$/, "text-code-type"],
	[/^hljs-title$/, "text-code-title"],
	[
		/^hljs-(literal|params|selector-attr|selector-class|selector-id|variable)$/,
		"text-code-variable",
	],
	[/^hljs-(attr|attribute)$/, "text-code-attribute"],
	[/^hljs-meta$/, "text-code-decorator"],
	[/^hljs-property$/, "text-code-property"],
	[/^hljs-number$/, "text-code-number"],
	[/^hljs-operator$/, "text-code-operator"],
	[/^hljs-string$/, "text-code-string"],
	[/^hljs-regexp$/, "text-code-regexp"],
	[/^hljs-symbol$/, "text-code-builtin"],
	[/^hljs-(code|comment|formula)$/, "text-code-comment"],
	[/^hljs-(name|quote|selector-pseudo|selector-tag)$/, "text-code-tag"],
	[/^hljs-subst$/, "text-code"],
	[/^hljs-section$/, "text-code-section"],
	[/^hljs-bullet$/, "text-code-bullet"],
	[/^hljs-(emphasis|strong)$/, "text-code"],
	[/^hljs-link$/, "text-code-link"],
	[/^hljs-addition$/, "text-code-addition"],
	[/^hljs-deletion$/, "text-code-deletion"],
];

function tokenStyle(token: HighlightToken, t: DiscordTokenSet): React.CSSProperties | undefined {
	const style: React.CSSProperties = {};
	for (let i = token.scopes.length - 1; i >= 0 && !style.color; i--) {
		const scope = token.scopes[i]!;
		for (const [re, name] of HLJS_COLORS) {
			if (re.test(scope)) {
				style.color = t[name as keyof DiscordTokenSet];
				break;
			}
		}
	}
	if (token.scopes.includes("hljs-section") || token.scopes.includes("hljs-strong"))
		style.fontWeight = 700;
	if (token.scopes.includes("hljs-emphasis")) style.fontStyle = "italic";
	if (token.scopes.includes("hljs-link")) style.textDecoration = "underline";
	if (token.scopes.includes("hljs-addition")) style.backgroundColor = t["background-code-addition"];
	if (token.scopes.includes("hljs-deletion")) style.backgroundColor = t["background-code-deletion"];
	return Object.keys(style).length ? style : undefined;
}

function renderEmoji(emoji: AnyEmoji, key: React.Key, ctx: Ctx): React.ReactNode {
	const size = ctx.jumbo ? "3rem" : ctx.variant === "embed" ? "18px" : "1.375em";
	return (
		<Emoji
			key={key}
			emoji={emoji}
			size={size}
			cdnBase={ctx.cdnBase}
			style={{
				display: "inline",
				verticalAlign: "bottom",
				minHeight: ctx.jumbo ? size : undefined,
			}}
		/>
	);
}

const SPOILER_STYLE = (t: DiscordTokenSet): React.CSSProperties => ({
	backgroundColor: t["spoiler-hidden-background"],
	color: "transparent",
	borderRadius: 4,
	padding: "0 2px",
	WebkitBoxDecorationBreak: "clone",
	boxDecorationBreak: "clone",
});

function mentionStyle(ctx: Ctx, color?: number): React.CSSProperties {
	const hex = color ? decimalToHex(color) : undefined;
	return {
		backgroundColor: hex ? `${hex}1a` : ctx.t["mention-background"],
		color: hex ?? ctx.t["mention-foreground"],
		borderRadius: 3,
		padding: "0 2px",
		fontWeight: 500,
		unicodeBidi: "plaintext",
	};
}

function HashIcon() {
	return (
		<Icon
			name="Text"
			style={{
				display: "inline",
				width: "1em",
				height: "1em",
				marginBottom: "0.2rem",
				marginRight: 4,
				verticalAlign: "middle",
			}}
		/>
	);
}

function CodeBlock({ node, ctx }: { node: Extract<MdNode, { type: "codeBlock" }>; ctx: Ctx }) {
	const { t } = ctx;
	let body: React.ReactNode = node.code;
	if (node.language === "ansi") {
		body = parseAnsi(node.code).map((span, i) => (
			<span key={i} style={span.style(t)}>
				{span.text}
			</span>
		));
	} else {
		const tokens = highlight(node.code, node.language);
		if (tokens)
			body = tokens.map((token, i) => {
				const style = tokenStyle(token, t);
				return style ? (
					<span key={i} style={style}>
						{token.text}
					</span>
				) : (
					token.text
				);
			});
	}
	return (
		<pre
			style={{
				maxWidth: ctx.variant === "embed" ? "100%" : "90%",
				marginTop: 6,
				borderRadius: 4,
				fontFamily: FONT_CODE,
				fontSize: "0.75rem",
				lineHeight: "1rem",
				whiteSpace: "pre-wrap",
				backgroundClip: "border-box",
				boxSizing: "border-box",
			}}
		>
			<code
				style={{
					display: "block",
					overflowX: "auto",
					padding: "0.5em",
					borderRadius: 4,
					backgroundColor: t["background-code"],
					border: `1px solid ${t["border-normal"]}`,
					color: t["text-code"],
					fontFamily: FONT_CODE,
					fontSize: "0.875rem",
					lineHeight: "1.125rem",
					whiteSpace: "pre-wrap",
					textIndent: 0,
				}}
			>
				{body}
			</code>
		</pre>
	);
}

function List({ node, ctx, depth }: { node: ListNode; ctx: Ctx; depth: number }) {
	const Tag = node.ordered ? "ol" : "ul";
	const last = node.start + node.items.length - 1;
	return (
		<Tag
			start={node.ordered && node.start !== 1 ? node.start : undefined}
			style={{
				listStylePosition: "outside",
				listStyleType: node.ordered ? "decimal" : depth > 0 ? "circle" : "disc",
				margin: depth > 0 ? "4px 0 0 16px" : "4px 0 0 16px",
				marginLeft: node.ordered ? `calc(0.4em + ${String(last).length} * 0.6em)` : 16,
				marginBottom: depth > 0 ? 0 : undefined,
				padding: 0,
			}}
		>
			{node.items.map((item, i) => (
				<li key={i} style={{ marginBottom: 4, whiteSpace: "break-spaces" }}>
					{renderNodes(item, ctx, depth + 1)}
				</li>
			))}
		</Tag>
	);
}

const HEADING_SIZE = { 1: "1.5rem", 2: "1.25rem", 3: "1rem" } as const;

function renderNode(
	node: MdNode,
	key: number,
	ctx: Ctx,
	depth: number,
	first: boolean,
	last = false,
): React.ReactNode {
	const { t } = ctx;
	switch (node.type) {
		case "text":
			return node.content;

		case "lineBreak":
			return ctx.inline ? " " : <br key={key} />;

		case "bold":
			return <strong key={key}>{renderNodes(node.children, ctx, depth)}</strong>;

		case "italic":
			return <em key={key}>{renderNodes(node.children, ctx, depth)}</em>;

		case "underline":
			return (
				<span key={key} style={{ textDecoration: "underline" }}>
					{renderNodes(node.children, ctx, depth)}
				</span>
			);

		case "strike":
			return <s key={key}>{renderNodes(node.children, ctx, depth)}</s>;

		case "spoiler":
			return (
				<span key={key} aria-label="Spoiler" style={SPOILER_STYLE(t)}>
					<span style={{ opacity: 0 }}>{renderNodes(node.children, ctx, depth)}</span>
				</span>
			);

		case "inlineCode":
			return (
				<code
					key={key}
					style={{
						backgroundColor: t["background-code"],
						border: `1px solid ${t["border-normal"]}`,
						borderRadius: 4,
						fontFamily: FONT_CODE,
						fontSize: "85%",
						lineHeight: "1.125rem",
						margin: "-0.2em 0",
						padding: "0 0.2em",
						whiteSpace: "pre-wrap",
						textIndent: 0,
					}}
				>
					{node.code}
				</code>
			);

		case "codeBlock":
			if (ctx.inline) return <code key={key}>{node.code.replace(/\n/g, " ")}</code>;
			return <CodeBlock key={key} node={node} ctx={ctx} />;

		case "blockquote":
			if (ctx.inline) return renderNodes(node.children, ctx, depth);
			return (
				<div key={key} style={{ display: "flex", margin: "4px 0" }}>
					<div
						style={{
							width: 4,
							minWidth: 4,
							borderRadius: 4,
							backgroundColor: SPINE_DEFAULT[ctx.theme],
						}}
					/>
					<blockquote
						style={{
							margin: 0,
							padding: "0 8px 0 12px",
							boxSizing: "border-box",
							maxWidth: ctx.variant === "embed" ? "100%" : "90%",
							textIndent: 0,
							color: t["text-subtle"],
						}}
					>
						{renderNodes(node.children, { ...ctx, flush: false }, depth)}
					</blockquote>
				</div>
			);

		case "heading": {
			if (ctx.inline) return <strong key={key}>{renderNodes(node.children, ctx, depth)}</strong>;
			const Tag = `h${node.level}` as "h1" | "h2" | "h3";
			const top = first ? (ctx.flush ? 0 : node.level === 3 ? 4 : 8) : 16;
			const bottom = last && ctx.flush ? 0 : 8;
			return (
				<Tag
					key={key}
					style={{
						fontSize: HEADING_SIZE[node.level],
						fontWeight: 600,
						lineHeight: "1.375em",
						margin: `${top}px 0 ${bottom}px`,
						fontFamily: FONT_PRIMARY,
						color: t["text-strong"],
					}}
				>
					{renderNodes(node.children, ctx, depth)}
				</Tag>
			);
		}

		case "subtext":
			if (ctx.inline) return renderNodes(node.children, ctx, depth);
			return (
				<small
					key={key}
					style={{
						display: "block",
						color: t["text-subtle"],
						fontSize: "0.875rem",
						lineHeight: "1.20313rem",
					}}
				>
					{renderNodes(node.children, ctx, depth)}
				</small>
			);

		case "list":
			if (ctx.inline)
				return node.items.map((item, i) => <span key={i}>• {renderNodes(item, ctx, depth)} </span>);
			return <List key={key} node={node} ctx={ctx} depth={depth} />;

		case "maskedLink":
		case "autolink": {
			const href = safeUrl(node.url);
			const label =
				node.type === "maskedLink"
					? renderNodes(
							parse(node.text).filter((n) => n.type !== "lineBreak"),
							{ ...ctx, insideLink: true },
							depth,
						)
					: node.url;
			if (ctx.insideLink) return <span key={key}>{label}</span>;
			return (
				<a
					key={key}
					href={href}
					style={{ color: t["text-link"], textDecoration: "none", wordBreak: "break-word" }}
				>
					{label}
				</a>
			);
		}

		case "commandMention":
			return (
				<span key={key} style={mentionStyle(ctx)}>
					/{node.name}
				</span>
			);

		case "userMention": {
			const name = ctx.mentions.users?.[node.id];
			return (
				<span key={key} style={mentionStyle(ctx)}>
					@{name ?? "unknown-user"}
				</span>
			);
		}

		case "roleMention": {
			const role = ctx.mentions.roles?.[node.id];
			return (
				<span key={key} style={mentionStyle(ctx, role?.color)}>
					@{role?.name ?? "unknown-role"}
				</span>
			);
		}

		case "channelMention": {
			const name = ctx.mentions.channels?.[node.id];
			return (
				<span key={key} style={mentionStyle(ctx)}>
					<HashIcon />
					{name ?? "unknown"}
				</span>
			);
		}

		case "everyoneMention":
			return (
				<span key={key} style={mentionStyle(ctx)}>
					@{node.variant}
				</span>
			);

		case "customEmoji":
			return renderEmoji(node, key, ctx);

		case "unicodeEmoji":
			return renderEmoji({ name: node.emoji }, key, ctx);

		case "timestamp": {
			const date = new Date(node.unix * 1000);
			return (
				<span
					key={key}
					title={formatFull(date, ctx.time.timeZone, ctx.time.locale)}
					style={{
						backgroundColor: t["background-mod-normal"],
						borderRadius: 3,
						padding: "0 2px",
					}}
				>
					{formatMarkdownTimestamp(date, node.format, ctx.time)}
				</span>
			);
		}
	}
}

const BLOCK_TYPES = new Set(["heading", "subtext", "blockquote", "codeBlock", "list"]);

function renderNodes(nodes: MdNode[], ctx: Ctx, depth = 0): React.ReactNode {
	return nodes.map((n, i) => {
		// Block nodes already end their line: the newline after one is not an extra blank line.
		const previous = nodes[i - 1];
		if (n.type === "lineBreak" && previous && BLOCK_TYPES.has(previous.type)) return null;
		const top = depth === 0;
		return renderNode(n, i, ctx, depth, top && i === 0, top && i === nodes.length - 1);
	});
}

/** Discord enlarges emoji when a message holds only emoji (at most 30) and whitespace. */
export function isJumbo(nodes: MdNode[]): boolean {
	let count = 0;
	for (const n of nodes) {
		if (n.type === "customEmoji" || n.type === "unicodeEmoji") count++;
		else if (n.type === "lineBreak") continue;
		else if (n.type === "text" && n.content.trim() === "") continue;
		else return false;
	}
	return count > 0 && count <= 30;
}

function makeCtx(nodes: MdNode[], opts: RenderOptions): Ctx {
	const theme = opts.theme ?? "dark";
	const variant = opts.variant ?? "message";
	const inline = opts.inline ?? false;
	return {
		t: getDiscordTokens(theme),
		theme,
		cdnBase: opts.cdnBase ?? "https://cdn.discordapp.com",
		variant,
		flush: opts.flush ?? false,
		inline,
		insideLink: opts.insideLink ?? false,
		jumbo: variant === "message" && !inline && isJumbo(nodes),
		time: opts.time ?? {},
		mentions: opts.mentions ?? {},
	};
}

/** Render a Discord markdown string to a React fragment. */
export function renderMarkdown(source: string, opts: RenderOptions = {}): React.ReactNode {
	const nodes = parse(source);
	return <>{renderNodes(nodes, makeCtx(nodes, opts))}</>;
}

/** Render pre-parsed AST nodes to a React fragment. */
export function renderAst(nodes: MdNode[], opts: RenderOptions = {}): React.ReactNode {
	return <>{renderNodes(nodes, makeCtx(nodes, opts))}</>;
}
