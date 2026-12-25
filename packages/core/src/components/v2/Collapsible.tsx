import type { APICollapsibleComponent, APICollapsibleItem } from "discord-api-types/v10";
import type { CSSProperties } from "react";
import { childPath, dpPath } from "../../lib/dpPath.js";
import { getDiscordTokens } from "../../tokens/discord.generated.js";
import { ChevronLargeDownIcon } from "../icons.js";
import type { V2Context } from "./context.js";
import { V2Component } from "./V2Component.js";

interface CollapsibleProps {
	component: APICollapsibleComponent;
	ctx: V2Context;
	/** Last child of its container, where the client leaves out the closing divider. */
	last: boolean;
	path?: string | undefined;
}

const clamp = (lines: number): CSSProperties => ({
	display: "-webkit-box",
	WebkitBoxOrient: "vertical",
	WebkitLineClamp: lines,
	overflow: "hidden",
});

function Item({
	item,
	ctx,
	first,
	last,
	path,
}: {
	item: APICollapsibleItem;
	ctx: V2Context;
	first: boolean;
	last: boolean;
	path: string | undefined;
}) {
	const tokens = getDiscordTokens(ctx.theme);
	const expanded = item.expanded === true;
	const components = item.components ?? [];
	return (
		<div
			{...dpPath(path)}
			style={{
				paddingTop: first ? 0 : 8,
				paddingBottom: last ? 0 : 8,
				borderBottom: last ? undefined : `1px solid ${tokens["border-subtle"]}`,
			}}
		>
			<div
				role="button"
				aria-expanded={expanded}
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 8,
					cursor: "pointer",
				}}
			>
				<div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
					<div
						style={{
							...clamp(1),
							color: tokens["text-default"],
							fontSize: 14,
							lineHeight: "18px",
							fontWeight: 500,
						}}
					>
						{item.label}
					</div>
					{item.description && (
						<div
							style={{
								...clamp(2),
								color: tokens["text-muted"],
								fontSize: 12,
								lineHeight: "16px",
							}}
						>
							{item.description}
						</div>
					)}
				</div>
				<span
					style={{
						display: "flex",
						flexShrink: 0,
						transform: expanded ? undefined : "rotate(-90deg)",
					}}
				>
					<ChevronLargeDownIcon size={18} color={tokens["icon-strong"]} />
				</span>
			</div>
			{expanded && (
				<div
					role="group"
					style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 8 }}
				>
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
			)}
		</div>
	);
}

/**
 * A group of items that open and close. On its own it is a bordered card; inside a container it
 * sits flush, with a divider before the next component. Collapsed items leave their content out.
 */
export function Collapsible({ component, ctx, last, path }: CollapsibleProps) {
	const tokens = getDiscordTokens(ctx.theme);
	const items = (component.items ?? []).map((item) => item ?? {});
	if (items.length === 0) return null;
	const border = `1px solid ${tokens["border-subtle"]}`;
	const frame: CSSProperties = ctx.inContainer
		? last
			? {}
			: { borderBottom: border, paddingBottom: 8 }
		: {
				padding: 16,
				border,
				borderRadius: 8,
				backgroundColor: tokens["background-surface-high"],
			};
	return (
		<div
			{...dpPath(path)}
			style={{ display: "flex", flexDirection: "column", minWidth: 0, ...frame }}
		>
			{items.map((item, i) => (
				<Item
					key={i}
					item={item}
					ctx={ctx}
					first={i === 0}
					last={i === items.length - 1}
					path={childPath(path, "items", i)}
				/>
			))}
		</div>
	);
}
