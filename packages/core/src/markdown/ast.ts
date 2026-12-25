export type TextNode = { type: "text"; content: string };
export type BoldNode = { type: "bold"; children: InlineNode[] };
export type ItalicNode = { type: "italic"; children: InlineNode[] };
export type UnderlineNode = { type: "underline"; children: InlineNode[] };
export type StrikeNode = { type: "strike"; children: InlineNode[] };
export type SpoilerNode = { type: "spoiler"; children: InlineNode[] };
export type InlineCodeNode = { type: "inlineCode"; code: string };
export type CodeBlockNode = { type: "codeBlock"; language: string; code: string };
/** `> ` lines or `>>> ` rest-of-message. Children may hold headings, lists and code blocks. */
export type BlockquoteNode = { type: "blockquote"; children: MdNode[] };
/** ATX heading (`#` / `##` / `###`) — Discord supports three levels only. */
export type HeadingNode = { type: "heading"; level: 1 | 2 | 3; children: InlineNode[] };
/** Subtext (`-# `) — small, muted line. */
export type SubtextNode = { type: "subtext"; children: InlineNode[] };
/** `[text](url)`; `text` is parsed as inline markdown when rendered. */
export type MaskedLinkNode = { type: "maskedLink"; text: string; url: string };
export type AutolinkNode = { type: "autolink"; url: string };
export type CommandMentionNode = { type: "commandMention"; name: string; id: string };
export type UserMentionNode = { type: "userMention"; id: string };
export type RoleMentionNode = { type: "roleMention"; id: string };
export type ChannelMentionNode = { type: "channelMention"; id: string };
export type EveryoneMentionNode = { type: "everyoneMention"; variant: "everyone" | "here" };
export type CustomEmojiNode = { type: "customEmoji"; animated: boolean; name: string; id: string };
export type UnicodeEmojiNode = { type: "unicodeEmoji"; emoji: string };
export type TimestampNode = { type: "timestamp"; unix: number; format: string };
export type LineBreakNode = { type: "lineBreak" };

export type InlineNode =
	| TextNode
	| BoldNode
	| ItalicNode
	| UnderlineNode
	| StrikeNode
	| SpoilerNode
	| InlineCodeNode
	| MaskedLinkNode
	| AutolinkNode
	| CommandMentionNode
	| UserMentionNode
	| RoleMentionNode
	| ChannelMentionNode
	| EveryoneMentionNode
	| CustomEmojiNode
	| UnicodeEmojiNode
	| TimestampNode
	| LineBreakNode;

/** `- item` / `1. item` lists; each item is a list of nodes and may contain a nested list. */
export type ListNode = { type: "list"; ordered: boolean; start: number; items: MdNode[][] };

export type BlockNode =
	| CodeBlockNode
	| BlockquoteNode
	| HeadingNode
	| SubtextNode
	| ListNode
	| InlineNode;
export type MdNode = BlockNode;
