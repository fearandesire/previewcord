import type {
	APIMediaGalleryComponent,
	APIMediaGalleryItem,
	APIUnfurledMediaItem,
} from "discord-api-types/v10";
import type { CSSProperties } from "react";
import type { DraftFile } from "../../types.js";
import { childPath, dpPath } from "../../lib/dpPath.js";
import { mediaGalleryLayout, type GalleryBlock } from "../../lib/mediaGalleryLayout.js";
import { mediaSource } from "../../lib/mediaSource.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { Media } from "./Media.js";
import { Spoiler } from "./Spoiler.js";

/** Components V2 galleries are capped at 600px wide (550px for classic attachments). */
export const GALLERY_MAX_WIDTH = 600;
const GAP = 4;

interface MediaGalleryProps {
	component: APIMediaGalleryComponent;
	files?: DraftFile[];
	theme?: DiscordTheme;
	path?: string | undefined;
}

interface ItemProps {
	item: APIMediaGalleryItem;
	files: DraftFile[];
	theme: DiscordTheme;
	path: string | undefined;
}

function Tile({ item, files, theme, path, style }: ItemProps & { style: CSSProperties }) {
	const media = (
		<Media media={item.media} files={files} theme={theme} description={item.description} />
	);
	return (
		<div
			{...dpPath(path)}
			style={{ position: "relative", minWidth: 0, minHeight: 0, overflow: "hidden", ...style }}
		>
			{item.spoiler ? (
				<Spoiler theme={theme} radius={0} style={{ width: "100%", height: "100%" }}>
					{media}
				</Spoiler>
			) : (
				media
			)}
		</div>
	);
}

/** Size of a lone video or placeholder whose real size is unknown: 16:9 at the client's width cap. */
const FALLBACK = { width: 400, height: 225 };

function SingleItem({ item, files, theme, path }: ItemProps) {
	const source: APIUnfurledMediaItem | undefined = item.media;
	const { width, height } = source ?? {};
	const sized = typeof width === "number" && typeof height === "number" && width > 0 && height > 0;
	const natural = !sized && mediaSource(item.media, files).kind === "image";
	const box = sized ? { width, height } : FALLBACK;
	const scale = Math.min(1, GALLERY_MAX_WIDTH / box.width, 350 / box.height);
	const media = (
		<Media
			media={item.media}
			files={files}
			theme={theme}
			description={item.description}
			{...(natural ? { imageStyle: { display: "block", maxWidth: "100%", maxHeight: 350 } } : {})}
		/>
	);
	const content = natural ? (
		media
	) : (
		<div
			style={{
				width: Math.round(box.width * scale),
				maxWidth: "100%",
				aspectRatio: `${box.width} / ${box.height}`,
			}}
		>
			{media}
		</div>
	);
	return (
		<div
			{...dpPath(path)}
			style={{
				display: "inline-block",
				maxWidth: "100%",
				maxHeight: 350,
				borderRadius: 8,
				overflow: "hidden",
				verticalAlign: "top",
			}}
		>
			{item.spoiler ? (
				<Spoiler theme={theme} radius={8}>
					{content}
				</Spoiler>
			) : (
				content
			)}
		</div>
	);
}

function Block({
	block,
	items,
	files,
	theme,
	path,
	first,
}: {
	block: GalleryBlock;
	items: APIMediaGalleryItem[];
	files: DraftFile[];
	theme: DiscordTheme;
	path: string | undefined;
	first: boolean;
}) {
	const props = (i: number): ItemProps => ({
		item: items[i]!,
		files,
		theme,
		path: childPath(path, "items", i),
	});
	const marginTop = first ? 0 : GAP;
	switch (block.kind) {
		case "single":
			if (!block.mosaic) return <SingleItem {...props(block.items[0]!)} />;
			return (
				<div style={{ display: "flex", width: "100%", height: 280, marginTop }}>
					<Tile {...props(block.items[0]!)} style={{ flex: 1 }} />
				</div>
			);
		case "pair":
			return (
				<div
					style={{
						display: "flex",
						gap: GAP,
						width: "100%",
						height: `min(280px, calc((100cqw - ${GAP}px) / 2))`,
						marginTop,
					}}
				>
					{block.items.map((i) => (
						<Tile key={i} {...props(i)} style={{ flex: 1 }} />
					))}
				</div>
			);
		case "featuredTrio":
			return (
				<div style={{ display: "flex", gap: GAP, width: "100%", height: 350 }}>
					<Tile {...props(block.items[0]!)} style={{ flex: 2 }} />
					<div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: GAP }}>
						{block.items.slice(1).map((i) => (
							<Tile key={i} {...props(i)} style={{ flex: 1 }} />
						))}
					</div>
				</div>
			);
		case "quad":
			return (
				<div
					style={{
						display: "grid",
						gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
						gridTemplateRows: "repeat(2, 173px)",
						gap: GAP,
						width: "100%",
					}}
				>
					{block.items.map((i) => (
						<Tile key={i} {...props(i)} style={{}} />
					))}
				</div>
			);
		case "grid":
			return (
				<div
					style={{
						display: "grid",
						gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
						gap: GAP,
						width: "100%",
						marginTop,
					}}
				>
					{block.items.map((i) => (
						<Tile key={i} {...props(i)} style={{ aspectRatio: "1 / 1" }} />
					))}
				</div>
			);
	}
}

export function MediaGallery({ component, files = [], theme = "dark", path }: MediaGalleryProps) {
	const items = (component.items ?? []).map((item) => item ?? {});
	const blocks = mediaGalleryLayout(items.length);
	if (blocks.length === 0) return null;
	const single = items.length === 1;
	return (
		<div
			{...dpPath(path)}
			style={{
				containerType: single ? undefined : "inline-size",
				width: single ? "100%" : GALLERY_MAX_WIDTH,
				maxWidth: "100%",
				borderRadius: 8,
				overflow: "hidden",
			}}
		>
			{blocks.map((block, i) => (
				<Block
					key={i}
					block={block}
					items={items}
					files={files}
					theme={theme}
					path={path}
					first={i === 0}
				/>
			))}
		</div>
	);
}
