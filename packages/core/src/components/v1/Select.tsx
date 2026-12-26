import {
	ComponentType,
	SelectMenuDefaultValueType,
	type APISelectMenuComponent,
	type APISelectMenuOption,
	type APIStringSelectComponent,
} from "discord-api-types/v10";
import type React from "react";
import { decimalToHex } from "../../lib/color.js";
import { createContext, type RenderContext } from "../../lib/context.js";
import { childPath, dpPath } from "../../lib/dpPath.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { Emoji } from "../chrome/Emoji.js";
import { Icon } from "../chrome/Icon.js";
import { inputFrame, type InputState } from "../modal/tokens.js";

interface SelectProps {
	select: APISelectMenuComponent;
	theme?: DiscordTheme;
	ctx?: RenderContext;
	/** JSON path of this node in the payload, written as `data-dp-path`. */
	path?: string | undefined;
	/** Set in a modal, where the select fills its field and shows the field's focus or error state. */
	modal?: { state: InputState } | undefined;
}

/** One resolved value of an auto-populated select (user, role, mentionable, channel). */
interface Entity {
	kind: "user" | "role" | "channel";
	id: string;
	label: string;
	color?: string | undefined;
}

/** The client's placeholder when a select has none: "Make a selection" for every type. */
const DEFAULT_PLACEHOLDER = "Make a selection";
/** The gap the client leaves for its search caret to the right of a searchable select's value. */
const CARET_COLUMN = 8;
/** Visible rows before the popout scrolls: 5 for searchable (auto-populated) selects, 7 otherwise. */
const VISIBLE_ROWS = { string: 7, searchable: 5 };

function entityFor(kind: Entity["kind"], id: string, ctx: RenderContext): Entity {
	const m = ctx.message.mentions;
	if (kind === "user") return { kind, id, label: m?.users?.[id] ?? id };
	if (kind === "role") {
		const role = m?.roles?.[id];
		return { kind, id, label: role?.name ?? id, color: decimalToHex(role?.color) };
	}
	return { kind, id, label: m?.channels?.[id] ?? id };
}

function defaultEntities(select: APISelectMenuComponent, ctx: RenderContext): Entity[] {
	if (!("default_values" in select) || !select.default_values) return [];
	return select.default_values.map((v) =>
		entityFor(
			v.type === SelectMenuDefaultValueType.User
				? "user"
				: v.type === SelectMenuDefaultValueType.Role
					? "role"
					: "channel",
			v.id,
			ctx,
		),
	);
}

/** Popout rows for an open auto-populated select: the names the preview knows about, for the select's types. */
function knownEntities(select: APISelectMenuComponent, ctx: RenderContext): Entity[] {
	const m = ctx.message.mentions ?? {};
	const users = Object.keys(m.users ?? {}).map((id) => entityFor("user", id, ctx));
	const roles = Object.keys(m.roles ?? {}).map((id) => entityFor("role", id, ctx));
	const channels = Object.keys(m.channels ?? {}).map((id) => entityFor("channel", id, ctx));
	switch (select.type) {
		case ComponentType.UserSelect:
			return users;
		case ComponentType.RoleSelect:
			return roles;
		case ComponentType.MentionableSelect:
			return [...users, ...roles];
		case ComponentType.ChannelSelect:
			return channels;
		default:
			return [];
	}
}

function EntityIcon({ entity, size, ctx }: { entity: Entity; size: number; ctx: RenderContext }) {
	const box: React.CSSProperties = {
		width: size,
		height: size,
		flexShrink: 0,
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
	};
	if (entity.kind === "channel")
		return (
			<div style={{ ...box, color: ctx.t["interactive-text-default"] }}>
				<Icon name="Text" size={size} />
			</div>
		);
	if (entity.kind === "role")
		return (
			<div style={{ ...box, color: entity.color ?? ctx.t["text-muted"] }}>
				<Icon name="RoleShield" size={size} />
			</div>
		);
	return (
		<div style={{ ...box, borderRadius: "50%", backgroundColor: ctx.t["background-mod-subtle"] }} />
	);
}

/** A chosen entity in a multi-select, built as the client builds it so it sits on the same baseline. */
function Pill({ entity, ctx }: { entity: Entity; ctx: RenderContext }) {
	return (
		<span style={{ display: "inline-flex", alignItems: "center", margin: "4px 6px 0 0" }}>
			<span style={{ display: "flex", alignItems: "center", lineHeight: "18px" }}>
				<span
					style={{
						display: "grid",
						gridTemplateAreas: '"prefix content remove"',
						gridTemplateRows: "20px",
						alignItems: "center",
						boxSizing: "border-box",
						height: 30,
						padding: "4px 8px",
						border: `1px solid ${ctx.t["control-secondary-border-default"]}`,
						borderRadius: 4,
						backgroundColor: ctx.t["background-base-low"],
						color: ctx.t["text-strong"],
						fontSize: 14,
						lineHeight: "20px",
						fontWeight: 500,
						whiteSpace: "nowrap",
					}}
				>
					<span style={{ gridArea: "content" }}>{entity.label}</span>
					<span
						style={{
							gridArea: "prefix",
							display: "block",
							width: 16,
							height: 16,
							marginRight: 8,
						}}
					>
						<EntityIcon entity={entity} size={16} ctx={ctx} />
					</span>
					<Icon
						name="XSmall"
						size={16}
						style={{ gridArea: "remove", marginLeft: 8, color: ctx.t["text-subtle"] }}
					/>
				</span>
			</span>
		</span>
	);
}

function OptionRow({
	option,
	selected,
	multi,
	ctx,
	path,
}: {
	path: string | undefined;
	option: APISelectMenuOption;
	selected: boolean;
	multi: boolean;
	ctx: RenderContext;
}) {
	return (
		<div
			{...dpPath(path)}
			role="option"
			aria-selected={selected}
			style={{
				display: "grid",
				gridTemplateColumns: "1fr auto",
				alignItems: "center",
				boxSizing: "border-box",
				padding: 8,
				borderRadius: 4,
				fontSize: 16,
				lineHeight: "20px",
				fontWeight: selected ? 500 : 400,
				color: selected ? ctx.t["interactive-text-active"] : ctx.t["text-subtle"],
				backgroundColor: selected && !multi ? ctx.t["interactive-background-selected"] : undefined,
			}}
		>
			<div style={{ display: "flex", alignItems: "center", overflow: "hidden" }}>
				{option.emoji && (
					<Emoji
						emoji={option.emoji}
						size={option.description ? 22 : 16}
						cdnBase={ctx.cdnBase}
						style={{ marginRight: 8, flexShrink: 0 }}
					/>
				)}
				<div style={{ fontSize: 14, lineHeight: "18px", overflow: "hidden" }}>
					<span
						style={{
							display: "block",
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap",
							color: ctx.t["text-strong"],
							marginBottom: option.description ? 4 : 0,
							fontWeight: 500,
						}}
					>
						{option.label}
					</span>
					{option.description && (
						<span
							style={{
								display: "block",
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap",
								color: ctx.t["interactive-text-default"],
								fontWeight: 400,
							}}
						>
							{option.description}
						</span>
					)}
				</div>
			</div>
			{multi ? (
				<span
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						boxSizing: "border-box",
						width: 20,
						height: 20,
						marginLeft: 8,
						borderRadius: 6,
						border: `1px solid ${selected ? "#5865f2" : ctx.t["border-strong"]}`,
						backgroundColor: selected ? "#5865f2" : undefined,
						color: "#ffffff",
					}}
				>
					{selected && <Icon name="CheckmarkLarge" size={14} />}
				</span>
			) : selected ? (
				<span style={{ marginLeft: 8, color: "#5865f2", display: "flex" }}>
					<Icon name="CircleCheck" size={20} />
				</span>
			) : null}
		</div>
	);
}

function EntityRow({
	entity,
	selected,
	ctx,
}: {
	entity: Entity;
	selected: boolean;
	ctx: RenderContext;
}) {
	return (
		<div
			role="option"
			aria-selected={selected}
			style={{
				display: "grid",
				gridTemplateColumns: "auto 1fr auto",
				alignItems: "center",
				gap: 8,
				padding: 8,
				borderRadius: 4,
				fontSize: 16,
				lineHeight: "20px",
				fontWeight: selected ? 500 : 400,
				color: selected ? ctx.t["interactive-text-active"] : ctx.t["text-default"],
				backgroundColor: selected ? ctx.t["interactive-background-selected"] : undefined,
			}}
		>
			<EntityIcon entity={entity} size={24} ctx={ctx} />
			<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
				{entity.label}
			</span>
			{selected ? (
				<span style={{ color: "#5865f2", display: "flex" }}>
					<Icon name="CircleCheck" size={20} />
				</span>
			) : (
				<span />
			)}
		</div>
	);
}

export function Select({ select, theme = "dark", ctx: given, path, modal }: SelectProps) {
	const ctx = given ?? createContext({ theme });
	const { t } = ctx;
	const disabled = select.disabled === true;
	const open = !disabled && ctx.message.preview?.openSelect === select.custom_id;
	const multi = (select.max_values ?? 1) > 1;
	const isString = select.type === ComponentType.StringSelect;
	const options = isString
		? ((select as APIStringSelectComponent).options ?? []).filter(Boolean)
		: [];
	const chosen = options.filter((o) => o.default);
	const entities = isString ? [] : defaultEntities(select, ctx);
	const hasValue = isString ? chosen.length > 0 : entities.length > 0;

	// User, role, mentionable and channel selects are searchable, and the client lays those out differently.
	const showPlaceholder = !hasValue || (open && !isString);
	// An empty multi-select in a modal already has the pills layout, with the placeholder where the pills go.
	const emptyPills = modal !== undefined && !hasValue && !isString && multi && !open;
	const pills = emptyPills || (!showPlaceholder && !isString && multi);
	const ellipsis: React.CSSProperties = {
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
		minWidth: 0,
	};
	// The value's own box, without the frame's padding: margins keep it the size the client's is.
	const area: React.CSSProperties = isString
		? { minWidth: 0 }
		: {
				gridArea: "1 / 1 / 2 / 3",
				minWidth: 0,
				margin: pills
					? "0 42px 6px 6px"
					: `8px ${(hasValue && !multi ? 62 : 42) + CARET_COLUMN}px 8px 12px`,
			};

	let value: React.ReactNode;
	if (emptyPills) {
		value = (
			<span style={{ ...area, display: "block", overflow: "hidden", lineHeight: "16px" }}>
				<span
					style={{
						display: "inline-block",
						height: 32,
						margin: "4px 0 0 4px",
						color: t["input-placeholder-text-default"],
						fontWeight: 400,
						lineHeight: "32px",
						verticalAlign: "top",
					}}
				>
					{select.placeholder ?? DEFAULT_PLACEHOLDER}
				</span>
			</span>
		);
	} else if (showPlaceholder) {
		value = (
			<span
				style={{
					...area,
					...ellipsis,
					...(isString
						? { color: t["text-subtle"] }
						: {
								color: t["input-placeholder-text-default"],
								fontWeight: 400,
								lineHeight: "normal",
							}),
				}}
			>
				{select.placeholder ?? DEFAULT_PLACEHOLDER}
			</span>
		);
	} else if (isString && multi) {
		value = (
			<span style={{ ...area, display: "flex", flexWrap: "wrap", gap: 4 }}>
				{chosen.map((o) => (
					<span
						key={o.value}
						style={{
							display: "flex",
							alignItems: "center",
							boxSizing: "border-box",
							height: 32,
							maxWidth: "100%",
							padding: "6px 8px",
							borderRadius: 3,
							backgroundColor: t["background-base-low"],
							color: t["text-strong"],
							lineHeight: "20px",
						}}
					>
						{o.emoji && (
							<Emoji
								emoji={o.emoji}
								size={16}
								cdnBase={ctx.cdnBase}
								style={{ marginRight: 8, flexShrink: 0 }}
							/>
						)}
						<span style={ellipsis}>{o.label}</span>
					</span>
				))}
			</span>
		);
	} else if (isString) {
		const o = chosen[0]!;
		value = (
			<span style={{ ...area, display: "flex", alignItems: "center", lineHeight: "20px" }}>
				{o.emoji && (
					<Emoji
						emoji={o.emoji}
						size={22}
						cdnBase={ctx.cdnBase}
						style={{ marginRight: 8, flexShrink: 0 }}
					/>
				)}
				<span style={ellipsis}>{o.label}</span>
			</span>
		);
	} else if (multi) {
		value = (
			<span style={{ ...area, display: "block", overflow: "hidden", lineHeight: "16px" }}>
				{entities.map((e) => (
					<Pill key={e.id} entity={e} ctx={ctx} />
				))}
				{/* The client's empty search input follows the pills and decides where the line wraps. */}
				<input
					aria-hidden
					readOnly
					tabIndex={-1}
					style={{
						display: "inline-block",
						boxSizing: "border-box",
						width: 56.0625,
						height: 32,
						margin: "4px 0 0 4px",
						padding: 0,
						border: 0,
						fontFamily: "inherit",
						fontSize: 16,
						lineHeight: "normal",
						opacity: 0,
					}}
				/>
			</span>
		);
	} else {
		const e = entities[0]!;
		value = (
			<span style={{ ...area, display: "flex", alignItems: "center", gap: 8 }}>
				<EntityIcon entity={e} size={24} ctx={ctx} />
				<span style={{ ...ellipsis, fontWeight: 400, lineHeight: "normal" }}>{e.label}</span>
			</span>
		);
	}

	const rows = isString ? options : knownEntities(select, ctx);
	const visible = isString ? VISIBLE_ROWS.string : VISIBLE_ROWS.searchable;

	return (
		<div
			{...dpPath(path)}
			style={{ width: modal ? "100%" : 400, maxWidth: "100%", position: "relative" }}
		>
			<div
				role="combobox"
				aria-expanded={open}
				aria-disabled={disabled || undefined}
				style={{
					display: "grid",
					gridTemplateColumns: "1fr auto",
					alignItems: "center",
					gap: isString ? 8 : 4,
					boxSizing: "border-box",
					minHeight: 40,
					padding: isString ? "8px 8px 8px 12px" : 0,
					backgroundColor: t["input-background-default"],
					border: `1px solid ${open ? t["input-border-active"] : t["input-border-default"]}`,
					borderRadius: 8,
					color: t["text-default"],
					fontSize: 16,
					lineHeight: "16px",
					fontWeight: 500,
					cursor: disabled ? "not-allowed" : "pointer",
					opacity: disabled ? 0.5 : 1,
					...(modal && inputFrame(t, open && modal.state === "default" ? "focused" : modal.state)),
				}}
			>
				{value}
				<span
					style={{
						display: "flex",
						alignItems: "center",
						gap: 4,
						color: t["input-text-default"],
						alignSelf: "center",
						...(isString ? {} : { gridArea: "1 / 2", marginRight: 8 }),
					}}
				>
					{hasValue && !multi && !isString && <Icon name="XSmall" size={16} />}
					<Icon
						name="ChevronSmallDown"
						size={18}
						style={{
							...(isString ? {} : { position: "relative", top: -1.5 }),
							...(open ? { transform: "rotate(180deg)" } : {}),
						}}
					/>
				</span>
			</div>
			{open && (
				<div
					role="listbox"
					style={{
						boxSizing: "border-box",
						marginTop: 8,
						padding: 4,
						backgroundColor: t["background-surface-higher"],
						border: `1px solid ${t["border-subtle"]}`,
						borderRadius: 8,
						boxShadow: t["shadow-high"],
						maxHeight: visible * (isString ? 50 : 40) + 8,
						overflow: "hidden",
					}}
				>
					{rows.length === 0 ? (
						<div
							style={{
								display: "flex",
								justifyContent: "center",
								padding: 12,
								fontSize: 14,
								color: t["text-muted"],
							}}
						>
							No results found
						</div>
					) : isString ? (
						(rows as APISelectMenuOption[]).map((o, i) => (
							<OptionRow
								key={o.value}
								option={o}
								selected={o.default === true}
								multi={multi}
								ctx={ctx}
								path={childPath(path, "options", i)}
							/>
						))
					) : (
						(rows as Entity[]).map((e) => (
							<EntityRow
								key={e.kind + e.id}
								entity={e}
								selected={entities.some((d) => d.id === e.id)}
								ctx={ctx}
							/>
						))
					)}
				</div>
			)}
		</div>
	);
}
