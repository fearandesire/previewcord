import type { APIFileComponent } from "discord-api-types/v10";
import type { RenderContext } from "../../lib/context.js";
import type { DraftFile } from "../../types.js";
import { resolveAttachmentUri } from "../../lib/attachmentUri.js";
import { dpPath } from "../../lib/dpPath.js";
import { formatFileSize } from "../../lib/fileSize.js";
import { safeUrl } from "../../lib/safeUrl.js";
import { getDiscordTokens, type DiscordTokenSet } from "../../tokens/discord.generated.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { Spoiler } from "./Spoiler.js";

interface FileProps {
	component: APIFileComponent;
	files?: DraftFile[];
	theme?: DiscordTheme;
	message?: RenderContext | undefined;
	path?: string | undefined;
}

function FileIcon({ theme, tokens }: { theme: DiscordTheme; tokens: DiscordTokenSet }) {
	const page =
		theme === "dark" ? "#f3f3f4" : theme === "light" ? "#e3e5e8" : tokens["text-default"];
	const fold = theme === "dark" ? "#c5c6ca" : theme === "light" ? "#b5bac1" : tokens["text-subtle"];
	const lines = theme === "dark" ? "#a4a5ab" : theme === "light" ? "#949ba4" : tokens["text-muted"];
	return (
		<svg
			aria-hidden
			width="30"
			height="40"
			viewBox="0 0 30 40"
			style={{ flexShrink: 0, marginInlineEnd: 8 }}
		>
			<path d="M3 0h17l10 10v27a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z" fill={page} />
			<path d="M20 0l10 10h-7a3 3 0 0 1-3-3V0z" fill={fold} />
			<rect x="6" y="18" width="18" height="2" rx="1" fill={lines} />
			<rect x="6" y="24" width="18" height="2" rx="1" fill={lines} />
			<rect x="6" y="30" width="12" height="2" rx="1" fill={lines} />
		</svg>
	);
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
			<FileIcon theme={theme} tokens={tokens} />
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
