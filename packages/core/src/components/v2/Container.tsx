import type { APIContainerComponent } from "discord-api-types/v10";
import { decimalToHex } from "../../lib/color.js";
import { childPath, dpPath } from "../../lib/dpPath.js";
import { getDiscordTokens } from "../../tokens/discord.generated.js";
import type { RenderContext } from "../../lib/context.js";
import type { DiscordTheme } from "../../lib/theme.js";
import type { DraftFile } from "../../types.js";
import type { V2Context } from "./context.js";
import { Spoiler } from "./Spoiler.js";
import { V2Component } from "./V2Component.js";

interface ContainerProps {
	component: APIContainerComponent;
	files?: DraftFile[];
	theme?: DiscordTheme;
	cdnBase?: string | undefined;
	/** The message's names, times, SKUs and preview state. */
	message?: RenderContext | undefined;
	width?: number | undefined;
	openOverflow?: string | undefined;
	path?: string | undefined;
}

export function Container({
	component,
	files = [],
	theme = "dark",
	cdnBase,
	message,
	width,
	openOverflow,
	path,
}: ContainerProps) {
	const ctx: V2Context = { files, theme, cdnBase, message, width, openOverflow, inContainer: true };
	const components = component.components ?? [];
	const tokens = getDiscordTokens(ctx.theme);
	const accent = decimalToHex(component.accent_color);
	if (components.length === 0) return null;
	const box = (
		<div
			{...(component.spoiler ? {} : dpPath(path))}
			style={{
				position: "relative",
				display: "flex",
				flexDirection: "column",
				gap: 8,
				padding: 16,
				backgroundColor: tokens["background-surface-high"],
				border: `1px solid ${tokens["border-subtle"]}`,
				borderRadius: 8,
				overflow: "hidden",
				minWidth: 0,
			}}
		>
			{accent && (
				<div
					aria-hidden
					style={{
						position: "absolute",
						top: 0,
						insetInlineStart: 0,
						width: 4,
						height: "100%",
						backgroundColor: accent,
					}}
				/>
			)}
			{components.map((child, i) => (
				<V2Component
					key={i}
					component={child}
					ctx={ctx}
					last={i === components.length - 1}
					path={childPath(path, "components", i)}
				/>
			))}
		</div>
	);
	return component.spoiler ? (
		<Spoiler theme={theme} path={path}>
			{box}
		</Spoiler>
	) : (
		box
	);
}
