import type React from "react";
import { resolveAttachmentUri } from "../../lib/attachmentUri.js";
import type { RenderContext } from "../../lib/context.js";
import { childPath, dpPath, ROOT_PATH } from "../../lib/dpPath.js";
import { FILE_ICONS, fileIconKind } from "../../lib/fileIcons.js";
import { formatFileSize } from "../../lib/fileSize.js";
import { safeUrl } from "../../lib/safeUrl.js";
import type { RenderAttachment } from "../../types.js";
import { Icon } from "../chrome/Icon.js";

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif)$/i;
const VIDEO_RE = /\.(mp4|webm|mov)$/i;
/** An attachment with its JSON path in the payload. */
interface Item {
	a: Partial<RenderAttachment>;
	path: string | undefined;
}

/** Single visual attachments fit 550×350 (`oneByOneGrid` max height 350, `visualMediaItemContainer` max width 550). */
const SINGLE_MAX = { width: 550, height: 350 };

function kind(a: Partial<RenderAttachment>): "image" | "video" | "file" {
	const type = a.content_type ?? "";
	const filename = a.filename ?? "";
	if (type.startsWith("image/") || (!type && IMAGE_RE.test(filename))) return "image";
	if (type.startsWith("video/") || (!type && VIDEO_RE.test(filename))) return "video";
	return "file";
}

/** A fitted box that shrinks with its column and keeps its shape, as the client's does. */
function responsive({ width, height }: { width: number; height: number }) {
	return { width, maxWidth: "100%", aspectRatio: `${width} / ${height}` };
}

/** Where the file can be loaded from; without a `url`, the entry of `files` with the same name. */
function source(a: Partial<RenderAttachment>, ctx: RenderContext, mode: "link" | "image") {
	const files = ctx.message.files ?? [];
	const url =
		(mode === "image" && a.proxy_url) || a.url || files.find((f) => f.name === a.filename)?.url;
	return url ? safeUrl(resolveAttachmentUri(url, files) ?? url, mode) : undefined;
}

function fit(a: Partial<RenderAttachment>, max: { width: number; height: number }) {
	if (!a.width || !a.height) return undefined;
	const scale = Math.min(1, max.width / a.width, max.height / a.height);
	return { width: Math.round(a.width * scale), height: Math.round(a.height * scale) };
}

function Spoiler({ children }: { children: React.ReactNode }) {
	return (
		<div
			style={{ position: "relative", overflow: "hidden", borderRadius: "inherit", height: "100%" }}
		>
			<div style={{ filter: "blur(44px)", height: "100%" }}>{children}</div>
			<div
				style={{
					position: "absolute",
					inset: 0,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				<span
					style={{
						padding: "8px 12px",
						borderRadius: 20,
						backgroundColor: "rgb(0 0 0 / 0.6)",
						color: "#ffffff",
						fontSize: 15,
						lineHeight: "20px",
						fontWeight: 600,
						letterSpacing: "0.04em",
						textTransform: "uppercase",
					}}
				>
					Spoiler
				</span>
			</div>
		</div>
	);
}

function Visual({
	item: { a, path },
	ctx,
	style,
	single,
}: {
	item: Item;
	ctx: RenderContext;
	style?: React.CSSProperties;
	single: boolean;
}) {
	const src = source(a, ctx, "image");
	const size = single ? fit(a, SINGLE_MAX) : undefined;
	const media =
		kind(a) === "video" ? (
			<div
				style={{
					position: "relative",
					width: "100%",
					height: "100%",
					backgroundColor: "#000000",
					display: "flex",
				}}
			>
				{src && (
					<video
						src={src}
						muted
						preload="metadata"
						style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
					/>
				)}
				<div
					style={{
						position: "absolute",
						inset: 0,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						color: "#ffffff",
					}}
				>
					<span
						style={{
							padding: 12,
							borderRadius: "50%",
							backgroundColor: "rgb(0 0 0 / 0.6)",
							display: "flex",
						}}
					>
						<Icon name="Play" size={24} />
					</span>
				</div>
			</div>
		) : (
			src && (
				<img
					src={src}
					alt={a.description ?? "Image"}
					style={{
						display: "block",
						objectFit: "cover",
						...(single
							? size
								? { ...responsive(size), height: "auto" }
								: { maxWidth: "100%", maxHeight: SINGLE_MAX.height }
							: { width: "100%", height: "100%" }),
					}}
				/>
			)
		);
	const spoiler = a.filename?.startsWith("SPOILER_");
	return (
		<div
			{...dpPath(path)}
			style={{
				position: "relative",
				overflow: "hidden",
				borderRadius: single ? 8 : 2,
				minWidth: 0,
				minHeight: 0,
				...(single && size && kind(a) === "video" ? responsive(size) : {}),
				...style,
			}}
		>
			{spoiler ? <Spoiler>{media}</Spoiler> : media}
		</div>
	);
}

/** The client's media mosaic: 1 item fits 550×350, 2 sit side by side, 3 are one tall plus two stacked, 4 are 2×2, more continue in rows of three. */
function Mosaic({ items, ctx }: { items: Item[]; ctx: RenderContext }) {
	const n = items.length;
	if (n === 1)
		return (
			<div style={{ display: "inline-block", maxWidth: "100%", width: "fit-content" }}>
				<Visual item={items[0]!} ctx={ctx} single />
			</div>
		);
	const width = 550;
	const head =
		n === 3
			? items
			: n === 2 || n === 4
				? items
				: items.slice(0, n % 3 === 1 ? 4 : n % 3 === 2 ? 2 : 3);
	const rest = items.slice(head.length);
	let top: React.ReactNode;
	if (head.length === 2)
		top = (
			<div style={{ display: "flex", gap: 4, height: 274 }}>
				{head.map((item) => (
					<Visual key={item.path} item={item} ctx={ctx} single={false} style={{ flex: 1 }} />
				))}
			</div>
		);
	else if (head.length === 3)
		top = (
			<div style={{ display: "flex", gap: 4, height: 350 }}>
				<Visual item={head[0]!} ctx={ctx} single={false} style={{ flex: 2 }} />
				<div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}>
					{head.slice(1).map((item) => (
						<Visual key={item.path} item={item} ctx={ctx} single={false} style={{ flex: 1 }} />
					))}
				</div>
			</div>
		);
	else
		top = (
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
					gridTemplateRows: "repeat(2, minmax(0, 1fr))",
					gap: 4,
					height: 350,
				}}
			>
				{head.map((item) => (
					<Visual key={item.path} item={item} ctx={ctx} single={false} />
				))}
			</div>
		);
	return (
		<div style={{ width, maxWidth: "100%", borderRadius: 8, overflow: "hidden" }}>
			{top}
			{rest.length > 0 && (
				<div
					style={{
						display: "grid",
						gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
						gap: 4,
						marginTop: 4,
					}}
				>
					{rest.map((item) => (
						<Visual
							key={item.path}
							item={item}
							ctx={ctx}
							single={false}
							style={{ aspectRatio: "1 / 1" }}
						/>
					))}
				</div>
			)}
		</div>
	);
}

function FileCard({ item: { a, path }, ctx }: { item: Item; ctx: RenderContext }) {
	const { t } = ctx;
	const href = source(a, ctx, "link");
	const filename = a.filename ?? "file";
	return (
		<div {...dpPath(path)} style={{ width: 432, maxWidth: "100%", position: "relative" }}>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					boxSizing: "border-box",
					width: "100%",
					padding: 16,
					borderRadius: 8,
					border: `1px solid ${t["border-subtle"]}`,
					backgroundColor: t["background-surface-high"],
					boxShadow: t["shadow-low"],
				}}
			>
				<img
					src={FILE_ICONS[fileIconKind(filename, a.content_type)]}
					alt=""
					style={{ width: 30, height: 40, marginRight: 8, flexShrink: 0 }}
				/>
				<div
					style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
				>
					<div
						style={{
							color: t["text-link"],
							fontSize: 16,
							lineHeight: 1.25,
							fontWeight: ctx.theme === "light" ? 500 : 400,
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
						}}
					>
						<a href={href} style={{ color: "inherit", textDecoration: "none" }}>
							{filename}
						</a>
					</div>
					{a.size !== undefined && (
						<div
							style={{ color: t["text-muted"], fontSize: 12, lineHeight: "16px", marginRight: 8 }}
						>
							{formatFileSize(a.size)}
						</div>
					)}
				</div>
				<span style={{ color: t["interactive-text-default"], display: "flex", marginLeft: 8 }}>
					<Icon name="Download" size={24} />
				</span>
			</div>
		</div>
	);
}

/** Uploaded files: images and videos in the media mosaic, everything else as file cards below it. */
export function Attachments({
	attachments,
	ctx,
}: {
	attachments: Partial<RenderAttachment>[];
	ctx: RenderContext;
}) {
	// A video of known size keeps its player box even when nothing can load into it.
	const isVisual = ({ a }: Item) =>
		kind(a) !== "file" &&
		Boolean(source(a, ctx, "image") || (kind(a) === "video" && a.width && a.height));
	// Discord lists an uploaded file on its own only when nothing else in the message shows it.
	const shown = JSON.stringify([ctx.message.embeds, ctx.message.components]);
	const items = attachments
		.map((a, i): Item => ({ a, path: childPath(ROOT_PATH, "attachments", i) }))
		.filter(({ a }) => !shown.includes(JSON.stringify(`attachment://${a.filename}`)));
	if (items.length === 0) return null;
	const visual = items.filter(isVisual);
	const files = items.filter((item) => !isVisual(item));
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
			{visual.length > 0 && <Mosaic items={visual} ctx={ctx} />}
			{files.map((item) => (
				<FileCard key={item.path} item={item} ctx={ctx} />
			))}
		</div>
	);
}
