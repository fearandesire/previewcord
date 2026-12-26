import type React from "react";
import {
	AllowedMentionsTypes,
	type APIActionRowComponent,
	type APIComponentInMessageActionRow,
	type APIMessageTopLevelComponent,
} from "discord-api-types/v10";
import type { RenderMessage } from "../types.js";
import { parse } from "../markdown/parser.js";
import { renderMarkdown } from "../markdown/render.js";
import { getAppearanceStyles } from "../lib/appearance.js";
import { BRAND_05A, BRAND_500, createContext, type RenderContext } from "../lib/context.js";
import { childPath, dpPath, drawsText, isBareMedia, ROOT_PATH } from "../lib/dpPath.js";
import { FONT_PRIMARY } from "../lib/fonts.js";
import { formatFull, formatHeader } from "../lib/time.js";
import { AppTag, Avatar, authorColor } from "./chrome/Author.js";
import { Icon } from "./chrome/Icon.js";
import { InteractionHeader, ReplyPreview } from "./chrome/Reply.js";
import { Attachments } from "./classic/Attachments.js";
import { Poll } from "./classic/Poll.js";
import { Reactions } from "./classic/Reactions.js";
import { ActionRow } from "./v1/ActionRow.js";
import { Embeds } from "./v1/Embed.js";
import { V2Components } from "./v2/V2Component.js";

const IS_COMPONENTS_V2 = 1 << 15;
const EPHEMERAL = 1 << 6;
/** Widest a message gets when `width` is not set. */
const MAX_WIDTH = 680;
const PADDING_RIGHT = 24;

function paddingLeft(data: RenderMessage): number {
	return data.author ? 72 : 16;
}

/** The client starts a new group when the same author posts more than 7 minutes later. */
const GROUP_WINDOW_MS = 7 * 60 * 1000;

function parseTime(iso: string | null | undefined): Date | undefined {
	if (!iso) return undefined;
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? undefined : date;
}

function hasUserMention(nodes: unknown[], id: string): boolean {
	return nodes.some((raw) => {
		if (!raw || typeof raw !== "object") return false;
		const node = raw as { type?: string; id?: string; children?: unknown[]; items?: unknown[][] };
		if (node.type === "userMention" && node.id === id) return true;
		if (Array.isArray(node.children) && hasUserMention(node.children, id)) return true;
		return Array.isArray(node.items) && node.items.some((item) => hasUserMention(item, id));
	});
}

function hasEveryoneMention(nodes: unknown[]): boolean {
	return nodes.some((raw) => {
		if (!raw || typeof raw !== "object") return false;
		const node = raw as { type?: string; children?: unknown[]; items?: unknown[][] };
		if (node.type === "everyoneMention") return true;
		if (Array.isArray(node.children) && hasEveryoneMention(node.children)) return true;
		return Array.isArray(node.items) && node.items.some((item) => hasEveryoneMention(item));
	});
}

/**
 * Whether the viewer is mentioned. An explicit `mentioned` wins; otherwise only what the payload
 * makes certain: an ephemeral reply is visible only to the interaction user, so mentioning that
 * user highlights it, and @everyone/@here highlights every member unless allowed_mentions drops it.
 */
export function isMentioned(data: RenderMessage): boolean {
	if (data.mentioned !== undefined) return data.mentioned;
	if (typeof data.content !== "string") return false;
	const ephemeral = Boolean((data.flags ?? 0) & EPHEMERAL);
	const viewer = data.interaction?.user?.id;
	if (ephemeral && viewer && hasUserMention(parse(data.content), viewer)) return true;
	if (data.mention_everyone !== undefined) return data.mention_everyone;
	if (
		data.allowed_mentions?.parse &&
		!data.allowed_mentions.parse.includes(AllowedMentionsTypes.Everyone)
	)
		return false;
	if (!/@(everyone|here)\b/.test(data.content)) return false;
	return hasEveryoneMention(parse(data.content));
}

/** Whether `message` continues the group `previous` started: same author, no reply or command header, within 7 minutes. */
export function continuesGroup(
	previous: RenderMessage | undefined,
	message: RenderMessage,
): boolean {
	if (!previous?.author || !message.author) return false;
	if (message.referenced_message || message.interaction) return false;
	const a = previous.author;
	const b = message.author;
	if (a.name !== b.name || a.avatar !== b.avatar || Boolean(a.bot) !== Boolean(b.bot)) return false;
	if (Boolean((previous.flags ?? 0) & EPHEMERAL) !== Boolean((message.flags ?? 0) & EPHEMERAL))
		return false;
	const before = parseTime(previous.timestamp);
	const after = parseTime(message.timestamp);
	if (before && after) {
		const gap = after.getTime() - before.getTime();
		return gap >= 0 && gap <= GROUP_WINDOW_MS;
	}
	return true;
}

function Header({ data, ctx }: { data: RenderMessage; ctx: RenderContext }) {
	const author = data.author!;
	const sent = parseTime(data.timestamp);
	return (
		<h3
			style={{
				display: "block",
				margin: 0,
				fontSize: "1rem",
				fontWeight: 400,
				lineHeight: "1.375rem",
				minHeight: "1.375rem",
				color: ctx.t["text-muted"],
				whiteSpace: "break-spaces",
				position: "relative",
			}}
		>
			<span
				style={{
					fontSize: "1rem",
					fontWeight: ctx.theme === "light" ? 600 : 500,
					lineHeight: "1.375rem",
					color: authorColor(author, ctx),
					overflow: "hidden",
					verticalAlign: "baseline",
				}}
			>
				{author.name}
			</span>
			{author.bot && <AppTag verified={author.verified} ctx={ctx} />}
			{sent && (
				<time
					dateTime={sent.toISOString()}
					title={formatFull(sent, ctx.time.timeZone, ctx.time.locale)}
					style={{
						display: "inline-block",
						marginLeft: author.bot ? "0.5rem" : "0.25rem",
						height: "1.25rem",
						fontSize: "0.75rem",
						fontWeight: 500,
						lineHeight: "1.375rem",
						verticalAlign: "baseline",
						color: ctx.t["chat-text-muted"],
					}}
				>
					{formatHeader(sent, ctx.time)}
				</time>
			)}
		</h3>
	);
}

function EphemeralNotice({ ctx }: { ctx: RenderContext }) {
	return (
		<div
			style={{
				marginTop: 4,
				fontSize: 12,
				lineHeight: "16px",
				fontWeight: ctx.theme === "light" ? 500 : 400,
				color: ctx.t["text-muted"],
			}}
		>
			<span style={{ display: "inline-block", marginRight: 4, verticalAlign: "text-bottom" }}>
				<Icon name="Eye" size={16} />
			</span>
			Only you can see this •{" "}
			<span style={{ color: ctx.t["text-link"], cursor: "pointer" }}>Dismiss message</span>
		</div>
	);
}

function Accessories({
	data,
	ctx,
	ephemeral,
}: {
	data: RenderMessage;
	ctx: RenderContext;
	ephemeral: boolean;
}) {
	const isV2 = Boolean((data.flags ?? 0) & IS_COMPONENTS_V2);
	const blocks: React.ReactNode[] = [];
	if (isV2) {
		if (data.components?.length)
			blocks.push(
				<V2Components
					key="v2"
					components={data.components as APIMessageTopLevelComponent[]}
					ctx={{
						files: data.files ?? [],
						theme: ctx.theme,
						cdnBase: ctx.cdnBase,
						message: ctx,
						width: (data.width ?? MAX_WIDTH) - paddingLeft(data) - PADDING_RIGHT,
						openOverflow: data.preview?.openOverflow,
					}}
				/>,
			);
	} else {
		if (data.attachments?.length)
			blocks.push(<Attachments key="attachments" attachments={data.attachments} ctx={ctx} />);
		if (data.embeds?.length) blocks.push(<Embeds key="embeds" embeds={data.embeds} ctx={ctx} />);
		if (data.poll) blocks.push(<Poll key="poll" poll={data.poll} ctx={ctx} />);
		if (data.components?.length)
			blocks.push(
				<div
					key="rows"
					style={{ display: "flex", flexDirection: "column", rowGap: 6, width: "100%" }}
				>
					{(data.components as APIActionRowComponent<APIComponentInMessageActionRow>[]).map(
						(row, idx) => (
							<ActionRow
								key={idx}
								row={row}
								ctx={ctx}
								path={childPath(ROOT_PATH, "components", idx)}
							/>
						),
					)}
				</div>,
			);
	}
	if (data.reactions?.length)
		blocks.push(<Reactions key="reactions" reactions={data.reactions} ctx={ctx} />);
	if (ephemeral) blocks.push(<EphemeralNotice key="ephemeral" ctx={ctx} />);
	if (blocks.length === 0) return null;
	return (
		<div
			style={{
				display: "grid",
				gridAutoFlow: "row",
				gridTemplateColumns: "repeat(auto-fill, minmax(100%, 1fr))",
				rowGap: "0.25rem",
				padding: "0.125rem 0",
				minWidth: 0,
				textIndent: 0,
				position: "relative",
			}}
		>
			{blocks}
		</div>
	);
}

/** One message row in cozy mode: header, content and accessories, or just the body when it continues a group. */
function MessageItem({
	data,
	groupStart,
	first,
}: {
	data: RenderMessage;
	groupStart: boolean;
	first: boolean;
}) {
	const ctx = createContext(data);
	const ephemeral = Boolean((data.flags ?? 0) & EPHEMERAL);
	const mentioned = isMentioned(data);
	const hasAvatarColumn = Boolean(data.author);
	const showHeader = groupStart && hasAvatarColumn;
	const edited = parseTime(data.edited_timestamp);
	// A message that is only the link of an image or GIF shows the media without the link.
	const only = data.embeds?.length === 1 ? data.embeds[0] : undefined;
	const content =
		only &&
		isBareMedia(only) &&
		only.url &&
		typeof data.content === "string" &&
		data.content.trim() === only.url
			? undefined
			: typeof data.content === "string"
				? data.content.trim()
				: data.content;
	return (
		<div
			style={{
				position: "relative",
				minHeight: showHeader ? "2.75rem" : "1.375rem",
				marginTop: groupStart && !first ? "1.0625rem" : 0,
				padding: `0.125rem ${PADDING_RIGHT}px 0.125rem ${paddingLeft(data)}px`,
				backgroundColor: mentioned
					? ctx.t["message-mentioned-background-default"]
					: ephemeral
						? BRAND_05A
						: undefined,
				wordWrap: "break-word",
			}}
		>
			{(mentioned || ephemeral) && (
				<div
					aria-hidden
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						left: 0,
						width: 2,
						backgroundColor: mentioned ? ctx.t["text-feedback-warning"] : BRAND_500,
					}}
				/>
			)}
			{showHeader && data.referenced_message && (
				<ReplyPreview reply={data.referenced_message} ctx={ctx} />
			)}
			{showHeader && !data.referenced_message && data.interaction && (
				<InteractionHeader interaction={data.interaction} ctx={ctx} />
			)}
			{showHeader && (
				<Avatar
					author={data.author}
					size={40}
					ctx={ctx}
					style={{ position: "absolute", left: 16, marginTop: 2, zIndex: 1 }}
				/>
			)}
			{showHeader && <Header data={data} ctx={ctx} />}
			{(content || edited) && (
				<div
					{...dpPath(drawsText(content) ? childPath(ROOT_PATH, "content") : undefined)}
					style={{
						fontSize: "1rem",
						lineHeight: "1.375rem",
						whiteSpace: "break-spaces",
						wordWrap: "break-word",
						color: ctx.t["text-default"],
						fontWeight: ctx.theme === "light" ? 500 : 400,
						position: "relative",
						textIndent: 0,
					}}
				>
					{content &&
						renderMarkdown(content, {
							theme: ctx.theme,
							cdnBase: ctx.cdnBase,
							time: ctx.time,
							mentions: data.mentions,
						})}
					{edited && (
						<span
							title={formatFull(edited, ctx.time.timeZone, ctx.time.locale)}
							style={{
								display: "inline-block",
								verticalAlign: "top",
								marginTop: 1,
								marginLeft: "0.25rem",
								fontSize: "0.625rem",
								fontWeight: 400,
								lineHeight: "20px",
								color: ctx.t["chat-text-muted"],
								userSelect: "none",
							}}
						>
							(edited)
						</span>
					)}
				</div>
			)}
			<Accessories data={data} ctx={ctx} ephemeral={ephemeral} />
		</div>
	);
}

interface MessageListProps {
	messages: RenderMessage[];
}

/** Several messages in one channel view, grouped the way the client groups them. Theme and width come from the first message. */
export function MessageList({ messages }: MessageListProps) {
	const head = messages[0];
	if (!head) return null;
	const theme = head.theme ?? "dark";
	const ctx = createContext(head);
	return (
		<div
			style={{
				...getAppearanceStyles(head.appearance, theme),
				backgroundColor: ctx.t["background-base-lower"],
				color: ctx.t["text-default"],
				fontFamily: FONT_PRIMARY,
				fontSize: 16,
				lineHeight: 1,
				padding: "8px 0",
				width: head.width,
				maxWidth: head.width ? "100%" : MAX_WIDTH,
				boxSizing: "border-box",
				textRendering: "optimizeLegibility",
			}}
		>
			{messages.map((message, i) => {
				const groupStart = !continuesGroup(messages[i - 1], message);
				return (
					<MessageItem
						key={i}
						data={{
							...message,
							theme,
							...(head.width === undefined ? {} : { width: head.width }),
							...((message.cdnBase ?? head.cdnBase)
								? { cdnBase: (message.cdnBase ?? head.cdnBase)! }
								: {}),
						}}
						groupStart={groupStart}
						first={i === 0}
					/>
				);
			})}
		</div>
	);
}

interface MessageProps {
	data: RenderMessage;
}

export function Message({ data }: MessageProps) {
	return <MessageList messages={[data]} />;
}
