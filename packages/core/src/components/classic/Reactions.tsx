import type { APIReaction } from "discord-api-types/v10";
import type { RenderContext } from "../../lib/context.js";
import { Emoji } from "../chrome/Emoji.js";

/** Reaction pills under a message (`reactions_MmKct8`). `me` draws the reacted (blurple) state. */
export function Reactions({ reactions, ctx }: { reactions: APIReaction[]; ctx: RenderContext }) {
	const { t } = ctx;
	return (
		<div
			style={{
				display: "flex",
				flexWrap: "wrap",
				alignItems: "center",
				flex: "1 0 auto",
				paddingTop: "0.125rem",
				paddingBottom: "0.375rem",
				marginBottom: "-0.5rem",
			}}
		>
			{reactions.map((r, i) => {
				const me = r.me === true;
				return (
					<div
						key={i}
						style={{
							boxSizing: "border-box",
							flexShrink: 0,
							marginRight: "0.25rem",
							marginBottom: "0.25rem",
							borderRadius: "0.5rem",
							border: `0.0625rem solid ${me ? t["reaction-border-reacted-default"] : "transparent"}`,
							backgroundColor: me
								? t["reaction-background-reacted-default"]
								: t["reaction-background-default"],
						}}
					>
						<div style={{ display: "flex", alignItems: "center", padding: "0.125rem 0.375rem" }}>
							<Emoji
								emoji={r.emoji}
								size="1.25rem"
								cdnBase={ctx.cdnBase}
								style={{ margin: "0.125rem 0" }}
							/>
							<div
								style={{
									marginLeft: "0.375rem",
									minWidth: 9,
									textAlign: "center",
									fontSize: 14,
									lineHeight: "18px",
									fontWeight: 600,
									color: me ? t["reaction-text-reacted-default"] : t["text-subtle"],
								}}
							>
								{r.count}
							</div>
						</div>
					</div>
				);
			})}
		</div>
	);
}
