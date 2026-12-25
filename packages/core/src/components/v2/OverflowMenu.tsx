import {
	MenuActionItemStyle,
	type APIMenuActionItemComponent,
	type APIOverflowMenuComponent,
} from "discord-api-types/v10";
import { childPath, dpPath } from "../../lib/dpPath.js";
import { safeUrl } from "../../lib/safeUrl.js";
import { Emoji } from "../chrome/Emoji.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { getDiscordTokens, type DiscordTokenSet } from "../../tokens/discord.generated.js";
import { LinkExternalIcon, MoreHorizontalIcon } from "../icons.js";

/** The "..." button that opens the menu. */
export function OverflowMenuButton({ theme, open }: { theme: DiscordTheme; open: boolean }) {
	const tokens = getDiscordTokens(theme);
	return (
		<button
			type="button"
			aria-label="Additional Actions"
			aria-haspopup="menu"
			aria-expanded={open}
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				boxSizing: "border-box",
				flexShrink: 0,
				width: "var(--preview-button-height, 32px)",
				height: "var(--preview-button-height, 32px)",
				padding: 0,
				border: `1px solid ${tokens["control-secondary-border-default"]}`,
				borderRadius: "var(--preview-button-radius, 8px)",
				backgroundColor: tokens["control-secondary-background-default"],
				color: tokens["control-secondary-icon-default"],
				cursor: "pointer",
			}}
		>
			<MoreHorizontalIcon size={18} />
		</button>
	);
}

function MenuItem({
	item,
	tokens,
	cdnBase,
	path,
}: {
	item: APIMenuActionItemComponent;
	tokens: DiscordTokenSet;
	cdnBase: string;
	path: string | undefined;
}) {
	const danger = item.style === MenuActionItemStyle.Danger;
	const link = item.style === MenuActionItemStyle.Link;
	const labelColor = danger ? tokens["text-feedback-critical"] : tokens["text-strong"];
	const content = (
		<>
			{item.emoji && (
				<Emoji
					emoji={item.emoji}
					size={18}
					cdnBase={cdnBase}
					style={{ marginInlineEnd: 8, flexShrink: 0 }}
				/>
			)}
			<div style={{ flex: "1 1 auto", minWidth: 0 }}>
				<div
					style={{
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
						color: labelColor,
					}}
				>
					{item.label}
				</div>
				{item.description && (
					<div
						style={{
							marginTop: 2,
							fontSize: 12,
							lineHeight: "16px",
							fontWeight: 400,
							color: danger ? labelColor : tokens["text-muted"],
						}}
					>
						{item.description}
					</div>
				)}
			</div>
			{link && (
				<span
					style={{
						display: "flex",
						alignItems: "center",
						flexShrink: 0,
						height: 18,
						marginInlineStart: 8,
						color: tokens["interactive-text-default"],
					}}
				>
					<LinkExternalIcon size={20} />
				</span>
			)}
		</>
	);
	const style = {
		display: "flex",
		alignItems: "center",
		justifyContent: "space-between",
		boxSizing: "border-box",
		minHeight: 32,
		padding: 8,
		fontSize: 14,
		lineHeight: "18px",
		fontWeight: 500,
		textDecoration: "none",
		cursor: "pointer",
		opacity: item.disabled ? 0.5 : 1,
	} as const;
	const href = item.style === MenuActionItemStyle.Link ? safeUrl(item.url) : undefined;
	return href ? (
		<a {...dpPath(path)} role="menuitem" href={href} style={style}>
			{content}
		</a>
	) : (
		<div {...dpPath(path)} role="menuitem" aria-disabled={item.disabled || undefined} style={style}>
			{content}
		</div>
	);
}

interface OverflowMenuListProps {
	menu: APIOverflowMenuComponent;
	theme: DiscordTheme;
	cdnBase?: string | undefined;
	path?: string | undefined;
}

/** The open menu: labelled groups separated by dividers. As wide as its longest item, up to 320px. */
export function OverflowMenuList({
	menu,
	theme,
	cdnBase = "https://cdn.discordapp.com",
	path,
}: OverflowMenuListProps) {
	const tokens = getDiscordTokens(theme);
	return (
		<div
			role="menu"
			aria-label="Additional Actions"
			style={{
				boxSizing: "border-box",
				width: "max-content",
				minWidth: 144,
				maxWidth: "min(320px, 100%)",
				marginTop: 8,
				padding: 8,
				backgroundColor: tokens["background-surface-higher"],
				border: `1px solid ${tokens["border-subtle"]}`,
				borderRadius: 8,
				boxShadow: tokens["shadow-high"],
			}}
		>
			{(menu.groups ?? []).map((group, i) => {
				if (!group) return null;
				const groupPath = childPath(path, "groups", i);
				return (
					<div key={i} role="group" aria-label={group.label}>
						{i > 0 && (
							<div
								role="separator"
								style={{ margin: "8px 0", borderBottom: `1px solid ${tokens["border-subtle"]}` }}
							/>
						)}
						{group.label && (
							<div
								style={{
									padding: 8,
									color: tokens["text-muted"],
									fontSize: 14,
									lineHeight: "20px",
									fontWeight: 500,
								}}
							>
								{group.label}
							</div>
						)}
						{(group.components ?? []).map(
							(item, j) =>
								item && (
									<MenuItem
										key={j}
										item={item}
										tokens={tokens}
										cdnBase={cdnBase}
										path={childPath(groupPath, "components", j)}
									/>
								),
						)}
					</div>
				);
			})}
		</div>
	);
}
