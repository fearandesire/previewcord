import type React from "react";
import { decimalToHex } from "../../lib/color.js";
import { safeUrl } from "../../lib/safeUrl.js";
import type { RenderContext } from "../../lib/context.js";
import type { RenderAuthor } from "../../types.js";
import { Icon } from "./Icon.js";

/** Username color: the role color when set, otherwise `--text-strong`. */
export function authorColor(author: RenderAuthor, ctx: RenderContext): string {
	return (author.color ? decimalToHex(author.color) : undefined) ?? ctx.t["text-strong"];
}

export function avatarUrl(author: RenderAuthor | undefined): string | undefined {
	return safeUrl(author?.avatar, "image");
}

/** Circle avatar with Discord's `--background-mod-subtle` placeholder behind it. */
export function Avatar({
	author,
	size,
	ctx,
	style,
}: {
	author: RenderAuthor | undefined;
	size: number;
	ctx: RenderContext;
	style?: React.CSSProperties;
}) {
	const src = avatarUrl(author);
	return (
		<span
			style={{
				display: "block",
				width: size,
				height: size,
				borderRadius: "50%",
				overflow: "hidden",
				flex: "0 0 auto",
				backgroundColor: ctx.t["background-mod-subtle"],
				...style,
			}}
		>
			{src && (
				<img
					src={src}
					alt=""
					width={size}
					height={size}
					style={{ display: "block", width: size, height: size, objectFit: "cover" }}
				/>
			)}
		</span>
	);
}

/** The APP tag (`botTag` with `rem` sizing). Verified apps get the checkmark before the text. */
export function AppTag({
	verified,
	compact,
	ctx,
}: {
	verified?: boolean | undefined;
	compact?: boolean;
	ctx: RenderContext;
}) {
	return (
		<span
			style={{
				display: "inline-flex",
				alignItems: "center",
				flexShrink: 0,
				height: compact ? 15 : "0.9375rem",
				padding: "0 0.275rem",
				marginTop: compact ? 0 : "0.2em",
				borderRadius: 4,
				background: ctx.t["background-brand"],
				color: "#ffffff",
				fontSize: "0.625rem",
				textTransform: "uppercase",
				textIndent: 0,
				verticalAlign: "top",
				position: "relative",
				top: compact ? 0 : "0.1rem",
				marginLeft: "0.25rem",
			}}
		>
			{verified && (
				<Icon
					name="CheckmarkSmallBold"
					label="Verified App"
					style={{
						display: "inline",
						marginLeft: "-0.2rem",
						marginTop: "-0.02rem",
						width: "1rem",
						height: "1rem",
					}}
				/>
			)}
			<span
				style={{
					fontWeight: 600,
					fontSize: "0.8rem",
					lineHeight: "0.9375rem",
					position: "relative",
					verticalAlign: "top",
				}}
			>
				App
			</span>
		</span>
	);
}
