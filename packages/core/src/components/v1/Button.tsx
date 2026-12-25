import { ButtonStyle, type APIButtonComponent } from "discord-api-types/v10";
import type React from "react";
import { createContext, type RenderContext } from "../../lib/context.js";
import { dpPath } from "../../lib/dpPath.js";
import { safeUrl } from "../../lib/safeUrl.js";
import type { DiscordTheme } from "../../lib/theme.js";
import type { DiscordTokenSet } from "../../tokens/discord.generated.js";
import { Emoji } from "../chrome/Emoji.js";
import { Icon } from "../chrome/Icon.js";

interface ButtonProps {
	button: APIButtonComponent;
	theme?: DiscordTheme;
	ctx?: RenderContext;
	/** JSON path of this node in the payload, written as `data-dp-path`. */
	path?: string | undefined;
}

/** `appearance: "refresh"` overrides size, radius and primary/secondary colors through `--preview-button-*` variables.
 * The client maps component styles onto its Button colors: PRIMARY/PREMIUM → BRAND, SUCCESS → GREEN, DANGER → RED, else PRIMARY (grey). */
function colors(style: ButtonStyle, t: DiscordTokenSet): React.CSSProperties {
	switch (style) {
		case ButtonStyle.Primary:
		case ButtonStyle.Premium:
			return {
				backgroundColor: `var(--preview-button-primary, ${t["control-primary-background-default"]})`,
				borderColor: t["control-primary-border-default"],
				color: t["control-primary-text-default"],
			};
		case ButtonStyle.Success:
			return {
				backgroundColor: t["control-connected-background-default"],
				borderColor: t["control-connected-border-default"],
				color: "#ffffff",
			};
		case ButtonStyle.Danger:
			return {
				backgroundColor: t["control-critical-primary-background-default"],
				borderColor: t["control-critical-primary-border-default"],
				color: "#ffffff",
			};
		default:
			return {
				backgroundColor: `var(--preview-button-secondary, ${t["control-secondary-background-default"]})`,
				borderColor: `var(--preview-button-border-color, ${t["border-muted"]})`,
				color: `var(--preview-button-secondary-text, ${t["control-secondary-text-default"]})`,
			};
	}
}

export function Button({ button, theme = "dark", ctx: given, path }: ButtonProps) {
	const ctx = given ?? createContext({ theme });
	const premium = button.style === ButtonStyle.Premium;
	const sku = premium ? ctx.message.preview?.skus?.[button.sku_id] : undefined;
	const disabled = button.disabled === true || (premium && !sku);
	const label = premium
		? sku
			? `${sku.name} - ${sku.price}`
			: "Product Unavailable"
		: "label" in button
			? (button.label ?? "")
			: "";
	const emoji = "emoji" in button ? button.emoji : undefined;
	const isLink = button.style === ButtonStyle.Link;
	const href = isLink ? safeUrl(button.url) : undefined;

	const style: React.CSSProperties = {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		boxSizing: "border-box",
		position: "relative",
		height: "var(--preview-button-height, 32px)",
		minHeight: "var(--preview-button-height, 32px)",
		minWidth: 60,
		width: "auto",
		padding: "3px 11px",
		border: "1px solid",
		borderRadius: "var(--preview-button-radius, 8px)",
		fontFamily: "inherit",
		fontSize: "var(--preview-button-font-size, 14px)",
		fontWeight: 500,
		lineHeight: "18px",
		textDecoration: "none",
		userSelect: "none",
		cursor: disabled ? "not-allowed" : "pointer",
		opacity: disabled ? 0.5 : 1,
		maxWidth: "100%",
		...colors(button.style, ctx.t),
	};

	const content = (
		<div
			style={{
				display: "flex",
				flexDirection: "row",
				alignItems: "center",
				justifyContent: "center",
				margin: "auto",
				minWidth: 32,
				overflow: "hidden",
				whiteSpace: "nowrap",
			}}
		>
			{premium && (
				<div style={{ display: "flex", alignItems: "center", marginRight: 4 }}>
					<Icon name="Shop" size={16} color="#ffffff" />
				</div>
			)}
			{emoji && (
				<Emoji
					emoji={emoji}
					size="1.375em"
					cdnBase={ctx.cdnBase}
					style={label ? { flexShrink: 0, marginRight: 4 } : { flexShrink: 0 }}
				/>
			)}
			{label && (
				<div style={{ flexShrink: 1, overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
			)}
			{isLink && <Icon name="WindowLaunch" size={16} style={{ marginLeft: 8 }} />}
		</div>
	);

	if (href)
		return (
			<a
				{...dpPath(path)}
				href={href}
				role="link"
				aria-disabled={disabled || undefined}
				style={style}
			>
				{content}
			</a>
		);
	return (
		<button {...dpPath(path)} type="button" disabled={disabled} style={style}>
			{content}
		</button>
	);
}
