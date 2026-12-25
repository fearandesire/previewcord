import {
	ButtonStyle,
	ComponentType,
	type APIButtonComponent,
	type APIOverflowMenuComponent,
	type APISectionComponent,
	type APITextDisplayComponent,
	type APIThumbnailComponent,
} from "discord-api-types/v10";
import type { RenderContext } from "../../lib/context.js";
import type { DiscordTheme } from "../../lib/theme.js";
import type { DraftFile } from "../../types.js";
import type { ReactNode } from "react";
import { childPath, dpPath } from "../../lib/dpPath.js";
import { MAX_ROW_WIDTH } from "../../lib/layoutWidth.js";
import { Button } from "../v1/Button.js";
import { displayText, TextDisplay } from "./TextDisplay.js";
import { OverflowMenuButton, OverflowMenuList } from "./OverflowMenu.js";
import { Thumbnail, thumbnailPixels } from "./Thumbnail.js";

interface SectionProps {
	component: APISectionComponent;
	files?: DraftFile[];
	theme?: DiscordTheme;
	cdnBase?: string | undefined;
	/** The message's names, times, SKUs and preview state. */
	message?: RenderContext | undefined;
	/** Text size of the section's text displays; "reduced" inside containers. */
	size?: "default" | "reduced";
	/** Whether responsive thumbnails use their larger size. */
	wide?: boolean;
	/** Widest the section can get, in CSS pixels. */
	maxWidth?: number;
	openOverflow?: string | undefined;
	path?: string | undefined;
}

/** Approximate gg sans advance width per character, as a fraction of the font size. */
const CHAR_WIDTH = 0.5;
/** Gap between the text and its accessory. */
const GAP = 12;

function plainText(markdown: string): string {
	return markdown.replace(/[*_~`|>#]|-#|\[([^\]]*)\]\([^)]*\)/g, "$1").trim();
}

function accessoryWidth(
	accessory: APIButtonComponent | APIOverflowMenuComponent | APIThumbnailComponent,
	wide: boolean,
): number {
	if (accessory.type === ComponentType.Thumbnail) return thumbnailPixels(accessory.size, wide);
	if (accessory.type === ComponentType.OverflowMenu) return 32;
	const premium = accessory.style === ButtonStyle.Premium;
	const label =
		"label" in accessory ? (accessory.label ?? "") : premium ? "Product Unavailable" : "";
	const emoji = "emoji" in accessory && accessory.emoji ? 24 : 0;
	const icon = accessory.style === ButtonStyle.Link || premium ? 24 : 0;
	return Math.max(60, label.length * 14 * 0.55 + 24 + emoji + icon);
}

/** True when no line of text, by estimate, is long enough to reach under the accessory. */
function linesFit(texts: APITextDisplayComponent[], room: number, fontSize: number): boolean {
	return texts.every((t) =>
		displayText(t)
			.split("\n")
			.every((line) => {
				const scale = /^#{1,3} /.test(line) ? 1.5 : 1;
				return plainText(line).length * fontSize * scale * CHAR_WIDTH <= room;
			}),
	);
}

/**
 * The client sizes a section to its longest line plus the accessory, up to the
 * width available, and floats the accessory so that longer text wraps under it.
 * Text no taller than a button is centered beside it. Static HTML cannot
 * measure text, so an estimate picks between two layouts that draw the same
 * picture: a two-column row while every line fits, and a full-width float.
 */
export function Section({
	component,
	files = [],
	theme = "dark",
	cdnBase,
	message,
	size = "default",
	wide = true,
	maxWidth = MAX_ROW_WIDTH,
	openOverflow,
	path,
}: SectionProps) {
	// The API requires an accessory, but drafts and older payloads omit it.
	const accessory: APISectionComponent["accessory"] | undefined = component.accessory;
	const fontSize = size === "reduced" ? 14 : 16;
	const children = (component.components ?? []).map((child) => child ?? {});
	const texts = (spanning: boolean) =>
		children.map((child, i) => (
			<div
				key={i}
				{...dpPath(childPath(path, "components", i))}
				style={{
					marginTop: i === 0 ? 0 : 4,
					...(spanning && {
						display: "grid",
						gridColumn: "1 / -1",
						gridTemplateColumns: "subgrid",
					}),
				}}
			>
				<TextDisplay
					component={child}
					theme={theme}
					cdnBase={cdnBase}
					message={message}
					size={size}
				/>
			</div>
		));
	const at = childPath(path, "accessory");
	const fits =
		accessory != null &&
		linesFit(children, maxWidth - accessoryWidth(accessory, wide) - GAP, fontSize);
	// Each text spans the section, as in the client, but its content keeps to the first column, so the
	// section's width still counts the text plus the accessory.
	const row = (alignItems: "center" | "start", control: ReactNode) => (
		<div
			style={{
				display: "grid",
				gridTemplateColumns: "minmax(0, 1fr) auto",
				columnGap: GAP,
				alignItems,
			}}
		>
			<div style={{ display: "grid", gridArea: "1 / 1 / 2 / 3", gridTemplateColumns: "subgrid" }}>
				{texts(true)}
			</div>
			<div style={{ gridArea: "1 / 2", display: "flex" }}>{control}</div>
		</div>
	);
	const floated = (control: ReactNode, minHeight?: number) => (
		<div style={{ display: "flow-root" }}>
			<div aria-hidden style={{ width: maxWidth, maxWidth: "100%", height: 0 }} />
			<div
				style={{
					float: "right",
					marginInlineStart: GAP,
					maxWidth: `calc(50% - ${GAP}px)`,
					minHeight,
				}}
			>
				{control}
			</div>
			{texts(false)}
		</div>
	);

	switch (accessory?.type) {
		case ComponentType.Thumbnail: {
			const pixels = thumbnailPixels(accessory.size, wide);
			const thumbnail = (
				<Thumbnail component={accessory} files={files} theme={theme} wide={wide} path={at} />
			);
			return (
				<div {...dpPath(path)}>{fits ? row("start", thumbnail) : floated(thumbnail, pixels)}</div>
			);
		}
		case ComponentType.Button:
		case ComponentType.OverflowMenu: {
			const open = at !== undefined && at === openOverflow;
			const oneLine = children.length === 1 && !displayText(children[0]!).includes("\n");
			const control = (
				<div {...dpPath(at)} style={{ display: "flex", flexShrink: 0 }}>
					{accessory.type === ComponentType.Button ? (
						<Button button={accessory} theme={theme} {...(message ? { ctx: message } : {})} />
					) : (
						<OverflowMenuButton theme={theme} open={open} />
					)}
				</div>
			);
			return (
				<div {...dpPath(path)}>
					{fits ? row(oneLine ? "center" : "start", control) : floated(control)}
					{open && accessory.type === ComponentType.OverflowMenu && (
						<div style={{ display: "flex", justifyContent: "flex-end" }}>
							<OverflowMenuList menu={accessory} theme={theme} cdnBase={cdnBase} path={at} />
						</div>
					)}
				</div>
			);
		}
		default:
			return <div {...dpPath(path)}>{texts(false)}</div>;
	}
}
