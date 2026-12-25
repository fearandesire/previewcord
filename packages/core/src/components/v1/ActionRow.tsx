import {
	ComponentType,
	type APIActionRowComponent,
	type APIComponentInMessageActionRow,
	type APISelectMenuComponent,
} from "discord-api-types/v10";
import { createContext, type RenderContext } from "../../lib/context.js";
import { childPath, dpPath } from "../../lib/dpPath.js";
import type { DiscordTheme } from "../../lib/theme.js";
import { Button } from "./Button.js";
import { Select } from "./Select.js";

const SELECT_TYPES = new Set([
	ComponentType.StringSelect,
	ComponentType.UserSelect,
	ComponentType.RoleSelect,
	ComponentType.MentionableSelect,
	ComponentType.ChannelSelect,
]);

interface ActionRowProps {
	row: APIActionRowComponent<APIComponentInMessageActionRow>;
	theme?: DiscordTheme;
	ctx?: RenderContext;
	/** JSON path of this node in the payload, written as `data-dp-path`. */
	path?: string | undefined;
}

export function ActionRow({ row, theme = "dark", ctx: given, path }: ActionRowProps) {
	const ctx = given ?? createContext({ theme });
	return (
		<div {...dpPath(path)} style={{ display: "flex", flexDirection: "column" }}>
			<div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
				{row.components.map((component, idx) => {
					const child = childPath(path, "components", idx);
					if (component.type === ComponentType.Button)
						return <Button key={idx} button={component} ctx={ctx} path={child} />;
					if (SELECT_TYPES.has(component.type))
						return (
							<Select
								key={idx}
								select={component as APISelectMenuComponent}
								ctx={ctx}
								path={child}
							/>
						);
					return null;
				})}
			</div>
		</div>
	);
}
