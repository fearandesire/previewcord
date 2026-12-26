import { parse } from "../../markdown/parser.js";
import { SPINE_DEFAULT, type RenderContext } from "../../lib/context.js";
import type { RenderAuthor, RenderMessage } from "../../types.js";
import { renderMarkdown } from "../../markdown/render.js";
import { AppTag, Avatar, authorColor } from "./Author.js";
import { Icon } from "./Icon.js";

const REPLY_LINE = "1.125rem";

/** The curved spine from the avatar column into the reply line (`messageSpine:before`). */
function Spine({ ctx }: { ctx: RenderContext }) {
	return (
		<span
			aria-hidden
			style={{
				position: "absolute",
				boxSizing: "border-box",
				top: "50%",
				bottom: 0,
				left: -(20 + 16),
				right: "100%",
				marginLeft: -1,
				marginRight: 4,
				marginTop: -1,
				marginBottom: -2,
				borderStyle: "solid",
				borderColor: SPINE_DEFAULT[ctx.theme],
				borderWidth: "2px 0 0 2px",
				borderTopLeftRadius: 6,
			}}
		/>
	);
}

function Line({ ctx, children }: { ctx: RenderContext; children: React.ReactNode }) {
	return (
		<div
			style={{
				position: "relative",
				display: "flex",
				alignItems: "center",
				fontSize: "0.875rem",
				lineHeight: REPLY_LINE,
				height: REPLY_LINE,
				color: ctx.t["text-default"],
				marginBottom: 4,
				whiteSpace: "pre",
				userSelect: "none",
				minWidth: 0,
			}}
		>
			<Spine ctx={ctx} />
			{children}
		</div>
	);
}

function DimName({ author, ctx }: { author: RenderAuthor; ctx: RenderContext }) {
	return (
		<span
			style={{
				flexShrink: 0,
				marginRight: "0.25rem",
				opacity: 0.64,
				fontWeight: 500,
				color: authorColor(author, ctx),
			}}
		>
			{author.name}
		</span>
	);
}

/** Reply preview: 16px avatar, dimmed name, one clamped line of the replied-to content. */
export function ReplyPreview({ reply, ctx }: { reply: RenderMessage; ctx: RenderContext }) {
	const author = reply.author ?? { name: "Unknown User" };
	const preview = reply.content?.replace(/\n+/g, " ").trim();
	const hasAttachment = (reply.attachments?.length ?? 0) > 0 || (reply.embeds?.length ?? 0) > 0;
	return (
		<Line ctx={ctx}>
			<Avatar author={author} size={16} ctx={ctx} style={{ marginRight: "0.25rem" }} />
			{author.bot && <AppTag verified={author.verified} compact ctx={ctx} />}
			<DimName author={author} ctx={ctx} />
			<span style={{ display: "flex", overflow: "hidden", maxHeight: "1.25em", flex: "0 1 auto" }}>
				<span
					style={{
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
						fontStyle: preview ? undefined : "italic",
					}}
				>
					{preview && parse(preview).length > 0
						? renderMarkdown(preview, {
								theme: ctx.theme,
								cdnBase: ctx.cdnBase,
								inline: true,
								time: ctx.time,
								mentions: ctx.message.mentions,
							})
						: hasAttachment
							? "Click to see attachment"
							: "Original message was deleted"}
				</span>
			</span>
		</Line>
	);
}

/** Slash command header: "mira used play", with the command in a chip. */
export function InteractionHeader({
	interaction,
	ctx,
}: {
	interaction: NonNullable<RenderMessage["interaction"]>;
	ctx: RenderContext;
}) {
	return (
		<Line ctx={ctx}>
			<Avatar author={interaction.user} size={16} ctx={ctx} style={{ marginRight: "0.25rem" }} />
			<DimName author={interaction.user} ctx={ctx} />
			{" used "}
			<span
				style={{
					display: "inline-flex",
					alignItems: "center",
					padding: "0 2px",
					borderRadius: 3,
					backgroundColor: ctx.t["mention-background"],
					color: ctx.t["text-link"],
					fontWeight: 500,
					flexShrink: 0,
				}}
			>
				<Icon name="AppCommand" size={10} style={{ marginRight: 3 }} />
				{interaction.name.replace(/^\//, "")}
			</span>
		</Line>
	);
}
