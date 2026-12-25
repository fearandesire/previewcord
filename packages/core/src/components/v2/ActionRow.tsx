import {
	ComponentType,
	type APIActionRowComponent,
	type APIComponentInMessageActionRow,
	type APISelectMenuComponent,
} from "discord-api-types/v10";
import { childPath, dpPath } from "../../lib/dpPath.js";
import { Button } from "../v1/Button.js";
import { Select } from "../v1/Select.js";
import type { V2Context } from "./context.js";
import { OverflowMenuButton, OverflowMenuList } from "./OverflowMenu.js";

interface V2ActionRowProps {
	row: APIActionRowComponent<APIComponentInMessageActionRow>;
	ctx: V2Context;
	path?: string | undefined;
}

/** An action row inside a Components V2 tree: wraps its controls with an 8px gap and no outer margin. */
export function V2ActionRow({ row, ctx, path }: V2ActionRowProps) {
	const { theme, cdnBase, message, openOverflow } = ctx;
	const shared = { theme, ...(message ? { ctx: message } : {}) };
	const components = row.components ?? [];
	const controls = components.map((component, i) => {
		const at = childPath(path, "components", i);
		switch (component?.type) {
			case undefined:
				return null;
			case ComponentType.Button:
				return (
					<div key={i} {...dpPath(at)} style={{ display: "flex", maxWidth: "100%" }}>
						<Button button={component} {...shared} />
					</div>
				);
			case ComponentType.OverflowMenu:
				return (
					<div key={i} {...dpPath(at)}>
						<OverflowMenuButton theme={theme} open={at !== undefined && at === openOverflow} />
					</div>
				);
			default:
				return (
					<div key={i} {...dpPath(at)} style={{ flex: "1 1 100%", minWidth: 0, maxWidth: 400 }}>
						<Select select={component as APISelectMenuComponent} {...shared} />
					</div>
				);
		}
	});
	const openAt = components.findIndex(
		(component, i) =>
			component?.type === ComponentType.OverflowMenu &&
			openOverflow !== undefined &&
			childPath(path, "components", i) === openOverflow,
	);
	const menu = components[openAt];
	return (
		<div {...dpPath(path)}>
			<div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{controls}</div>
			{menu?.type === ComponentType.OverflowMenu && (
				// Hidden copies of the buttons before the menu line it up with its own button. They
				// shrink first, so the menu moves left instead of leaving a narrow message.
				<div style={{ display: "flex", gap: 8 }}>
					{components.slice(0, openAt).map((component, i) => (
						<div
							key={i}
							aria-hidden
							style={{
								flexShrink: 1000,
								minWidth: 0,
								height: 0,
								overflow: "hidden",
								visibility: "hidden",
							}}
						>
							{component?.type === ComponentType.Button && (
								<Button button={component} {...shared} />
							)}
							{component?.type === ComponentType.OverflowMenu && (
								<OverflowMenuButton theme={theme} open={false} />
							)}
						</div>
					))}
					<OverflowMenuList menu={menu} theme={theme} cdnBase={cdnBase} path={openOverflow} />
				</div>
			)}
		</div>
	);
}
