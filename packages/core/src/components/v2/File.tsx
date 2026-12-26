import type { APIFileComponent } from "discord-api-types/v10";
import type { RenderContext } from "../../lib/context.js";
import type { DraftFile } from "../../types.js";
import { resolveAttachmentUri } from "../../lib/attachmentUri.js";
import { dpPath } from "../../lib/dpPath.js";
import { FILE_ICONS, fileIconKind } from "../../lib/fileIcons.js";
import { formatFileSize } from "../../lib/fileSize.js";
import { safeUrl } from "../../lib/safeUrl.js";
import { getDiscordTokens } from "../../tokens/discord.generated.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { Spoiler } from "./Spoiler.js";

interface FileProps {
	component: APIFileComponent;
	files?: DraftFile[];
	theme?: DiscordTheme;
	message?: RenderContext | undefined;
	path?: string | undefined;
}

export function File({ component, files = [], theme = "dark", message, path }: FileProps) {
	const tokens = getDiscordTokens(theme);
	const file: APIFileComponent["file"] | undefined = component.file;
	const raw = file?.url ?? "";
	const resolved = resolveAttachmentUri(raw, files) ?? raw;
	const url = safeUrl(resolved);
	const filename =
		component.name ??
		(raw.startsWith("attachment://")
			? raw.slice("attachment://".length)
			: (resolved.split("/").pop() ?? "file"));
	const attachment = message?.message.attachments?.find((a) => a.filename === filename);
	const size = component.size ?? attachment?.size;

	const card = (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				boxSizing: "border-box",
				width: "100%",
				padding: 16,
				backgroundColor: tokens["background-surface-high"],
				border: `1px solid ${tokens["border-subtle"]}`,
				borderRadius: 8,
				boxShadow: tokens["shadow-low"],
			}}
		>
			<img
				src={FILE_ICONS[fileIconKind(filename, attachment?.content_type)]}
				alt=""
				style={{ width: 30, height: 40, flexShrink: 0, marginInlineEnd: 8 }}
			/>
			<div style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
				<div
					style={{
						color: tokens["text-link"],
						fontSize: 16,
						lineHeight: 1.25,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
					}}
				>
					<a href={url} style={{ color: "inherit", textDecoration: "none" }}>
						{filename}
					</a>
				</div>
				{size !== undefined && (
					<div style={{ color: tokens["text-muted"], fontSize: 12, lineHeight: "16px" }}>
						{formatFileSize(size)}
					</div>
				)}
			</div>
		</div>
	);

	return (
		<div {...dpPath(path)} style={{ width: 432, maxWidth: "100%" }}>
			{component.spoiler ? (
				<Spoiler theme={theme}>
					<div style={{ opacity: 0 }}>{card}</div>
				</Spoiler>
			) : (
				card
			)}
		</div>
	);
}
