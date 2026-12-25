import {
	ComponentType,
	type APIActionRowComponent,
	type APIComponentInContainer,
	type APIComponentInMessageActionRow,
	type APIMessageTopLevelComponent,
} from "discord-api-types/v10";
import { childPath, ROOT_PATH } from "../../lib/dpPath.js";
import { isWideLayout, MAX_ROW_WIDTH, maxRowWidth } from "../../lib/layoutWidth.js";
import { V2ActionRow } from "./ActionRow.js";
import { Collapsible } from "./Collapsible.js";
import { Container } from "./Container.js";
import type { V2Context } from "./context.js";
import { File } from "./File.js";
import { MediaGallery } from "./MediaGallery.js";
import { Section } from "./Section.js";
import { Separator } from "./Separator.js";
import { TextDisplay } from "./TextDisplay.js";

interface V2ComponentProps {
	component: APIMessageTopLevelComponent | APIComponentInContainer;
	ctx: V2Context;
	/** Last among its siblings. */
	last: boolean;
	path?: string | undefined;
}

/** Renders one node of a Components V2 message tree. Unknown types render nothing. */
export function V2Component({ component, ctx, last, path }: V2ComponentProps) {
	const { files, theme, cdnBase, message, inContainer, width, openOverflow } = ctx;
	const size = inContainer ? "reduced" : "default";
	switch (component?.type) {
		case ComponentType.Container:
			return inContainer ? null : (
				<Container
					component={component}
					files={files}
					theme={theme}
					cdnBase={cdnBase}
					message={message}
					width={width}
					openOverflow={openOverflow}
					path={path}
				/>
			);
		case ComponentType.Section:
			return (
				<Section
					component={component}
					files={files}
					theme={theme}
					cdnBase={cdnBase}
					message={message}
					size={size}
					wide={isWideLayout(width, inContainer)}
					maxWidth={maxRowWidth(width, inContainer)}
					openOverflow={openOverflow}
					path={path}
				/>
			);
		case ComponentType.TextDisplay:
			return (
				<TextDisplay
					component={component}
					theme={theme}
					cdnBase={cdnBase}
					message={message}
					size={size}
					path={path}
				/>
			);
		case ComponentType.MediaGallery:
			return <MediaGallery component={component} files={files} theme={theme} path={path} />;
		case ComponentType.File:
			return (
				<File component={component} files={files} theme={theme} message={message} path={path} />
			);
		case ComponentType.Separator:
			return <Separator component={component} theme={theme} path={path} />;
		case ComponentType.ActionRow:
			return (
				<V2ActionRow
					row={component as APIActionRowComponent<APIComponentInMessageActionRow>}
					ctx={ctx}
					path={path}
				/>
			);
		case ComponentType.Collapsible:
			return <Collapsible component={component} ctx={ctx} last={last} path={path} />;
		default:
			return null;
	}
}

interface V2ComponentsProps {
	components: APIMessageTopLevelComponent[];
	ctx: Omit<V2Context, "inContainer">;
}

/** The top-level Components V2 stack: 8px between rows, at most 600px wide, hugging its content. */
export function V2Components({ components, ctx }: V2ComponentsProps) {
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				alignItems: "stretch",
				rowGap: 8,
				width: "fit-content",
				maxWidth: `min(${MAX_ROW_WIDTH}px, 100%)`,
			}}
		>
			{components.map((child, i) => (
				<V2Component
					key={i}
					component={child}
					ctx={{ ...ctx, inContainer: false }}
					last={i === components.length - 1}
					path={childPath(ROOT_PATH, "components", i)}
				/>
			))}
		</div>
	);
}
