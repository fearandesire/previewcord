import type React from "react";
import {
	EmbedType,
	type APIEmbed,
	type APIEmbedImage,
	type APIEmbedThumbnail,
} from "discord-api-types/v10";
import { resolveAttachmentUri } from "../../lib/attachmentUri.js";
import { decimalToHex } from "../../lib/color.js";
import { createContext, type RenderContext } from "../../lib/context.js";
import {
	childPath,
	dpPath,
	drawsText,
	isBareMedia,
	MAX_EMBED_IMAGES,
	ROOT_PATH,
} from "../../lib/dpPath.js";
import { groupFields } from "../../lib/fieldLayout.js";
import { safeUrl } from "../../lib/safeUrl.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { formatCalendar } from "../../lib/time.js";
import { renderMarkdown } from "../../markdown/render.js";
import type { DraftFile } from "../../types.js";
import { Icon } from "../chrome/Icon.js";
import { MissingMedia } from "../v2/MissingMedia.js";

/** Media box limits from the client (`maxMediaWidth`/`maxMediaHeight`, thumbnails 80×80). */
const MEDIA_MAX = { width: 400, height: 300 };
/** An unfurled image or GIF link: the same box as a single uploaded image. */
const BARE_MAX = { width: 550, height: 350 };
const THUMB_MAX = { width: 80, height: 80 };

/** Scale `width`×`height` down to fit the box, keeping the aspect ratio (the client's `fit`). */
export function fitMedia(
	width: number | undefined,
	height: number | undefined,
	max: { width: number; height: number },
): { width: number; height: number } | undefined {
	if (!width || !height) return undefined;
	const scale = Math.min(1, max.width / width, max.height / height);
	return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

type Media = APIEmbedImage | APIEmbedThumbnail;

/** An image of an embed, with the payload index of the embed it came from. */
interface GroupImage {
	media: Media;
	index: number;
}

/** An embed plus the extra images Discord merges into it (embeds sharing one `url`). */
export interface EmbedGroup {
	embed: APIEmbed;
	/** Index of `embed` in the payload. */
	index: number;
	images: GroupImage[];
}

/** The client shows one embed per `url`: a later embed with the same `url` only adds its image, and the rest of it is dropped. */
export function groupEmbeds(embeds: APIEmbed[]): EmbedGroup[] {
	const groups: EmbedGroup[] = [];
	const byUrl = new Map<string, EmbedGroup>();
	embeds.forEach((embed, index) => {
		const image = embed.image ? [{ media: embed.image, index }] : [];
		const mergeUrl = isBareMedia(embed) ? undefined : embed.url;
		const first = mergeUrl ? byUrl.get(mergeUrl) : undefined;
		if (first) {
			first.images.push(...image);
			return;
		}
		const group = { embed, index, images: image };
		groups.push(group);
		if (mergeUrl) byUrl.set(mergeUrl, group);
	});
	return groups;
}

function mediaUrl(url: string | undefined, files: DraftFile[]): string | undefined {
	return url ? safeUrl(resolveAttachmentUri(url, files) ?? url, "image") : undefined;
}

const MARGIN: React.CSSProperties = { marginTop: 8, minWidth: 0 };

function Img({
	src,
	media,
	max,
	radius,
	path,
	theme,
}: {
	path?: string | undefined;
	theme: DiscordTheme;
	src: string;
	media: Media;
	max: { width: number; height: number };
	radius: number;
}) {
	const size = fitMedia(media.width, media.height, max);
	// An `attachment://` name with no uploaded file, drawn as Components V2 draws it.
	if (src.startsWith("attachment:")) {
		const compact = max.width <= 100;
		const box = size ?? (compact ? max : { width: Math.min(400, max.width), height: 225 });
		return (
			<div {...dpPath(path)} style={{ ...box, borderRadius: radius, overflow: "hidden" }}>
				<MissingMedia url={src} theme={theme} compact={compact} />
			</div>
		);
	}
	return (
		<img
			{...dpPath(path)}
			src={src}
			alt={("description" in media && (media as { description?: string }).description) || "Image"}
			style={{
				display: "block",
				borderRadius: radius,
				objectFit: "fill",
				...(size
					? { width: size.width, height: size.height }
					: {
							maxWidth: max.width > 100 ? `min(${max.width}px, 100%)` : max.width,
							maxHeight: max.height,
						}),
			}}
		/>
	);
}

/** Two to four images in one embed: the client's mosaic layouts. */
function Gallery({
	images,
	theme,
}: {
	images: { src: string; path: string | undefined }[];
	theme: DiscordTheme;
}) {
	const cell = ({ src, path }: (typeof images)[number], i: number, style: React.CSSProperties) => (
		<div
			key={i}
			{...dpPath(path)}
			style={{ position: "relative", minWidth: 0, minHeight: 0, overflow: "hidden", ...style }}
		>
			{src.startsWith("attachment:") ? (
				<MissingMedia url={src} theme={theme} />
			) : (
				<img
					src={src}
					alt="Image"
					style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
				/>
			)}
		</div>
	);
	const n = Math.min(images.length, MAX_EMBED_IMAGES);
	const shown = images.slice(0, n);
	const cellStyle: React.CSSProperties =
		n === 2 ? { aspectRatio: "1 / 1" } : n === 4 ? { aspectRatio: "273 / 173" } : {};
	const layout: React.CSSProperties =
		n === 3
			? {
					gridTemplateColumns: "2fr 1fr",
					gridTemplateRows: "1fr 1fr",
					gridTemplateAreas: '"a b" "a c"',
					height: 350,
				}
			: { gridTemplateColumns: "1fr 1fr" };
	return (
		<div
			style={{
				display: "grid",
				gap: 4,
				borderRadius: 4,
				overflow: "hidden",
				width: "100%",
				...layout,
			}}
		>
			{shown.map((image, i) => cell(image, i, cellStyle))}
		</div>
	);
}

function VideoPoster({
	src,
	media,
	path,
	theme,
}: {
	src: string;
	media: Media;
	path: string | undefined;
	theme: DiscordTheme;
}) {
	// No frame to play over: the play buttons would only cover the placeholder.
	if (src.startsWith("attachment:"))
		return <Img src={src} media={media} max={MEDIA_MAX} radius={4} theme={theme} path={path} />;
	return (
		<div {...dpPath(path)} style={{ position: "relative", display: "flex" }}>
			<Img src={src} media={media} max={MEDIA_MAX} radius={4} theme={theme} />
			<div
				style={{
					position: "absolute",
					inset: 0,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				<div
					style={{
						display: "flex",
						gap: 12,
						padding: 12,
						borderRadius: 24,
						backgroundColor: "rgb(0 0 0 / 0.6)",
						color: "#ffffff",
					}}
				>
					<Icon name="Play" size={24} />
					<Icon name="WindowLaunch" size={24} />
				</div>
			</div>
		</div>
	);
}

interface EmbedProps {
	embed: APIEmbed;
	/** Extra gallery images merged from sibling embeds with the same `url`. */
	images?: GroupImage[];
	files?: DraftFile[];
	theme?: DiscordTheme;
	cdnBase?: string | undefined;
	ctx?: RenderContext;
	/** JSON path of this node in the payload, written as `data-dp-path`. */
	path?: string | undefined;
	/** Path of another embed of the same message, for the images merged from it. */
	pathOf?: ((index: number) => string | undefined) | undefined;
}

export function Embed({
	embed,
	images,
	files,
	theme = "dark",
	cdnBase,
	ctx: given,
	path,
	pathOf = () => path,
}: EmbedProps) {
	const ctx =
		given ?? createContext({ theme, ...(cdnBase ? { cdnBase } : {}), ...(files ? { files } : {}) });
	const draftFiles = files ?? ctx.message.files ?? [];
	const { t } = ctx;
	const md = (source: string, inline = false, insideLink = false) =>
		renderMarkdown(source, {
			theme: ctx.theme,
			cdnBase: ctx.cdnBase,
			variant: "embed",
			inline,
			insideLink,
			time: ctx.time,
			mentions: ctx.message.mentions,
		});

	const color =
		embed.color == null || embed.color === 0xffffff ? undefined : decimalToHex(embed.color);
	const thumbUrl = mediaUrl(embed.thumbnail?.url, draftFiles);
	if (isBareMedia(embed)) {
		const media =
			embed.type === EmbedType.Image
				? (embed.image ?? embed.thumbnail)
				: (embed.thumbnail ?? embed.image);
		const src = mediaUrl(media?.url, draftFiles);
		if (media && src)
			return (
				<Img src={src} media={media} max={BARE_MAX} radius={8} path={path} theme={ctx.theme} />
			);
		const box = media ?? embed.video;
		return (
			<div
				{...dpPath(path)}
				role="img"
				aria-label={embed.type === EmbedType.Image ? "Image" : "GIF"}
				style={{
					...(fitMedia(box?.width, box?.height, BARE_MAX) ?? { width: 400, height: 225 }),
					maxWidth: "100%",
					borderRadius: 8,
					backgroundColor: t["background-surface-high"],
				}}
			/>
		);
	}
	const gallery = (images ?? (embed.image ? [{ media: embed.image, index: 0 }] : [])).flatMap(
		({ media, index }) => {
			const src = mediaUrl(media.url, draftFiles);
			return src ? [{ src, media, path: childPath(pathOf(index), "image") }] : [];
		},
	);
	const single = gallery.length === 1 ? gallery[0] : undefined;
	const hasVideo = Boolean(embed.video?.url && thumbUrl);
	const showThumb = Boolean(thumbUrl) && !hasVideo;
	const authorIcon = mediaUrl(embed.author?.icon_url, draftFiles);
	const authorUrl = safeUrl(embed.author?.url);
	const titleUrl = safeUrl(embed.url);
	const providerUrl = safeUrl(embed.provider?.url);
	const footerIcon = mediaUrl(embed.footer?.icon_url, draftFiles);
	const sent = embed.timestamp ? new Date(embed.timestamp) : undefined;
	const timestamp = sent && !Number.isNaN(sent.getTime()) ? formatCalendar(sent, ctx.time) : null;

	const fitted = single ? fitMedia(single.media.width, single.media.height, MEDIA_MAX) : undefined;
	const videoFit = hasVideo
		? fitMedia(
				embed.video?.width ?? embed.thumbnail?.width,
				embed.video?.height ?? embed.thumbnail?.height,
				MEDIA_MAX,
			)
		: undefined;
	const mediaWidth = videoFit?.width ?? fitted?.width;
	const maxWidth =
		gallery.length > 1 || (single && !fitted)
			? MEDIA_MAX.width + 32
			: mediaWidth && (videoFit || mediaWidth >= 300)
				? mediaWidth + 32
				: undefined;

	const fields = embed.fields ?? [];
	const rows = groupFields(fields);
	const rowStarts = rows.map((_, r) => rows.slice(0, r).flat().length);

	return (
		<article
			{...dpPath(path)}
			style={{
				display: "grid",
				boxSizing: "border-box",
				position: "relative",
				// A gallery asks for more width than an embed has, so it always fills the embed.
				width: gallery.length > 1 ? maxWidth : undefined,
				maxWidth: gallery.length > 1 ? "100%" : (maxWidth ?? "max-content"),
				justifySelf: "start",
				alignSelf: "start",
				borderRadius: 4,
				backgroundColor: t["background-surface-high"],
				border: `1px solid ${t["border-subtle"]}`,
				borderLeft: `4px solid ${color ?? t["border-normal"]}`,
				fontSize: "1rem",
				lineHeight: "1.375rem",
				whiteSpace: "break-spaces",
				wordWrap: "break-word",
				color: t["text-default"],
				fontWeight: ctx.theme === "light" ? 500 : 400,
			}}
		>
			<div style={{ maxWidth: 516 }}>
				<div
					style={{
						display: "grid",
						gridTemplateColumns: showThumb ? "minmax(0, 1fr) min-content" : "auto",
						gridTemplateRows: "auto",
						overflow: "hidden",
						padding: "0.125rem 1rem 1rem 0.75rem",
					}}
				>
					{embed.provider?.name && (
						<div
							{...dpPath(childPath(path, "provider"))}
							style={{
								...MARGIN,
								gridColumn: "1 / 1",
								fontSize: 12,
								lineHeight: "16px",
								fontWeight: ctx.theme === "light" ? 500 : 400,
							}}
						>
							{providerUrl ? (
								<a
									href={providerUrl}
									style={{ color: t["interactive-text-default"], textDecoration: "none" }}
								>
									{embed.provider.name}
								</a>
							) : (
								<span>{embed.provider.name}</span>
							)}
						</div>
					)}
					{embed.author?.name && (
						<div
							{...dpPath(childPath(path, "author"))}
							style={{ ...MARGIN, display: "flex", alignItems: "center", gridColumn: "1 / 1" }}
						>
							{authorIcon && (
								<img
									src={authorIcon}
									alt=""
									style={{
										width: 24,
										height: 24,
										marginRight: 8,
										borderRadius: "50%",
										objectFit: "contain",
										flex: "none",
									}}
								/>
							)}
							{authorUrl ? (
								<a
									href={authorUrl}
									style={{
										flex: 1,
										minWidth: 0,
										fontSize: "0.875rem",
										fontWeight: ctx.theme === "light" ? 500 : 600,
										color: t["text-strong"],
										textDecoration: "none",
									}}
								>
									{embed.author.name}
								</a>
							) : (
								<span
									style={{
										flex: 1,
										minWidth: 0,
										fontSize: "0.875rem",
										fontWeight: ctx.theme === "light" ? 500 : 600,
										color: t["text-strong"],
									}}
								>
									{embed.author.name}
								</span>
							)}
						</div>
					)}
					{drawsText(embed.title) && (
						<div
							{...dpPath(childPath(path, "title"))}
							style={{
								...MARGIN,
								display: "inline-block",
								gridColumn: "1 / 1",
								fontSize: "1rem",
								fontWeight: 600,
								color: t["text-strong"],
							}}
						>
							{titleUrl ? (
								<a href={titleUrl} style={{ color: t["text-link"], textDecoration: "none" }}>
									{md(embed.title, true, true)}
								</a>
							) : (
								md(embed.title, true)
							)}
						</div>
					)}
					{drawsText(embed.description) && (
						<div
							{...dpPath(childPath(path, "description"))}
							style={{
								...MARGIN,
								gridColumn: "1 / 1",
								fontSize: 14,
								lineHeight: "18px",
								whiteSpace: "pre-line",
								color: t["text-default"],
							}}
						>
							{md(embed.description)}
						</div>
					)}
					{rows.length > 0 && (
						<div
							style={{ display: "grid", gridColumn: "1 / 1", marginTop: 8, gap: 8, minWidth: 0 }}
						>
							{rows.flatMap((row, r) =>
								row.map((field, i) => {
									const span = 12 / row.length;
									return (
										<div
											key={`${r}-${i}`}
											{...dpPath(childPath(path, "fields", rowStarts[r]! + i))}
											style={{
												minWidth: 0,
												fontSize: 14,
												lineHeight: "18px",
												gridColumn: `${i * span + 1} / ${i * span + span + 1}`,
											}}
										>
											<div
												style={{
													marginBottom: 2,
													minWidth: 0,
													fontWeight: 600,
													color: t["text-strong"],
												}}
											>
												{md(field.name, true)}
											</div>
											<div
												style={{
													minWidth: 0,
													whiteSpace: "pre-line",
													color: t["text-default"],
													fontWeight: 400,
												}}
											>
												{md(field.value)}
											</div>
										</div>
									);
								}),
							)}
						</div>
					)}
					{(gallery.length > 0 || hasVideo) && (
						<div
							style={{
								gridColumn: showThumb ? "1 / 3" : "1 / 1",
								marginTop: 16,
								borderRadius: 4,
								contain: "paint",
								minWidth: 0,
							}}
						>
							{hasVideo && thumbUrl ? (
								<VideoPoster
									theme={ctx.theme}
									src={thumbUrl}
									media={embed.thumbnail!}
									path={childPath(path, "video")}
								/>
							) : single ? (
								<Img
									theme={ctx.theme}
									src={single.src}
									media={single.media}
									max={MEDIA_MAX}
									radius={4}
									path={single.path}
								/>
							) : (
								<Gallery images={gallery} theme={ctx.theme} />
							)}
						</div>
					)}
					{showThumb && thumbUrl && embed.thumbnail && (
						<div
							style={{
								gridColumn: "2 / 2",
								gridRow: "1 / 8",
								justifySelf: "end",
								marginLeft: 16,
								marginTop: 8,
								flexShrink: 0,
							}}
						>
							<Img
								theme={ctx.theme}
								src={thumbUrl}
								media={embed.thumbnail}
								max={THUMB_MAX}
								radius={4}
								path={childPath(path, "thumbnail")}
							/>
						</div>
					)}
					{(embed.footer?.text || timestamp) && (
						<div
							{...dpPath(embed.footer?.text ? childPath(path, "footer") : undefined)}
							style={{
								...MARGIN,
								display: "flex",
								alignItems: "center",
								gridColumn: showThumb ? "1 / 3" : "1 / 1",
							}}
						>
							{embed.footer?.text && footerIcon && (
								<img
									src={footerIcon}
									alt=""
									style={{
										width: 20,
										height: 20,
										marginRight: 8,
										borderRadius: "50%",
										objectFit: "contain",
									}}
								/>
							)}
							<span
								style={{
									fontSize: 12,
									lineHeight: "16px",
									fontWeight: 500,
									color: t["text-default"],
								}}
							>
								{embed.footer?.text}
								{embed.footer?.text && timestamp && (
									<span style={{ display: "inline-block", margin: "0 4px", fontWeight: 500 }}>
										•
									</span>
								)}
								{timestamp && <span {...dpPath(childPath(path, "timestamp"))}>{timestamp}</span>}
							</span>
						</div>
					)}
				</div>
			</div>
		</article>
	);
}

/** A message's embeds, with same-URL image embeds merged into galleries. */
export function Embeds({ embeds, ctx }: { embeds: APIEmbed[]; ctx: RenderContext }) {
	const embedPath = (index: number) => childPath(ROOT_PATH, "embeds", index);
	return (
		<>
			{groupEmbeds(embeds).map((group) => (
				<Embed
					key={group.index}
					embed={group.embed}
					images={group.images}
					ctx={ctx}
					path={embedPath(group.index)}
					pathOf={embedPath}
				/>
			))}
		</>
	);
}
