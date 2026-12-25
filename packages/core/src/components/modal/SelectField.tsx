import {
	ComponentType,
	type APISelectMenuComponent,
	type APISelectMenuOption,
} from "discord-api-types/v10";
import { DEFAULT_CDN } from "../../lib/context.js";
import { Emoji } from "../chrome/Emoji.js";
import { CheckIcon, ChevronLargeDownIcon } from "../icons.js";
import { inputFrame, TEXT, type DiscordTokenSet, type InputState } from "./tokens.js";

interface SelectFieldProps {
	select: APISelectMenuComponent;
	tokens: DiscordTokenSet;
	state: InputState;
	open: boolean;
}

const DEFAULT_PLACEHOLDER = "Make a selection";

function OptionEmoji({ option, size }: { option: APISelectMenuOption; size: number }) {
	if (!option.emoji) return null;
	return (
		<Emoji
			emoji={option.emoji}
			size={size}
			cdnBase={DEFAULT_CDN}
			style={{ marginInlineEnd: 8, flexShrink: 0 }}
		/>
	);
}

/**
 * The client's select in a modal: a full-width 40px input frame showing the
 * placeholder or the chosen options, and (when open) the option list below it.
 * User, role, mentionable and channel selects show their placeholder, since
 * resolving default_values needs guild data the preview does not have.
 */
export function SelectField({ select, tokens, state, open }: SelectFieldProps) {
	const options =
		select.type === ComponentType.StringSelect ? (select.options ?? []).filter(Boolean) : [];
	const chosen = options.filter((o) => o.default);
	const multi = (select.max_values ?? 1) > 1;
	const placeholder = select.placeholder ?? DEFAULT_PLACEHOLDER;
	const frameState: InputState = open && state === "default" ? "focused" : state;

	return (
		<div style={{ position: "relative", width: "100%", opacity: select.disabled ? 0.5 : 1 }}>
			<div
				style={{
					...inputFrame(tokens, frameState),
					display: "flex",
					alignItems: "center",
					gap: 8,
					minHeight: 40,
					padding: "8px 10px 8px 12px",
					...TEXT["body-md/medium"],
				}}
			>
				<div
					style={{
						flex: 1,
						minWidth: 0,
						display: "flex",
						flexWrap: "wrap",
						alignItems: "center",
						gap: 4,
					}}
				>
					{chosen.length === 0 ? (
						<span
							style={{
								color: tokens["text-subtle"],
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap",
							}}
						>
							{placeholder}
						</span>
					) : multi ? (
						chosen.map((o) => (
							<span
								key={o.value}
								style={{
									display: "inline-flex",
									alignItems: "center",
									height: 20,
									padding: "0 6px",
									borderRadius: 3,
									backgroundColor: tokens["background-base-low"],
									color: tokens["interactive-text-active"],
									...TEXT["body-sm/medium"],
								}}
							>
								<OptionEmoji option={o} size={16} />
								{o.label}
							</span>
						))
					) : (
						<span
							style={{
								display: "flex",
								alignItems: "center",
								minWidth: 0,
								color: tokens["text-default"],
							}}
						>
							<OptionEmoji option={chosen[0]!} size={20} />
							<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
								{chosen[0]!.label}
							</span>
						</span>
					)}
				</div>
				<span
					style={{
						display: "flex",
						color: tokens["icon-strong"],
						transform: open ? "rotate(180deg)" : undefined,
					}}
				>
					<ChevronLargeDownIcon size={20} />
				</span>
			</div>
			{open && (
				<div
					role="listbox"
					style={{
						marginTop: 8,
						backgroundColor: tokens["background-surface-higher"],
						border: `1px solid ${tokens["border-subtle"]}`,
						borderRadius: 8,
						overflow: "hidden",
						boxShadow: tokens["shadow-high"],
					}}
				>
					{options.length === 0 ? (
						<div style={{ padding: 12, color: tokens["text-muted"], ...TEXT["body-md/normal"] }}>
							No results found
						</div>
					) : (
						options.slice(0, 25).map((o) => {
							const selected = chosen.includes(o);
							return (
								<div
									key={o.value}
									role="option"
									aria-selected={selected}
									style={{
										display: "flex",
										alignItems: "center",
										gap: 8,
										padding: 8,
										margin: 4,
										borderRadius: 4,
										backgroundColor: selected
											? tokens["interactive-background-selected"]
											: undefined,
									}}
								>
									<OptionEmoji option={o} size={20} />
									<div style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: "18px" }}>
										<strong
											style={{
												display: "block",
												fontWeight: 500,
												color: tokens["text-strong"],
												overflow: "hidden",
												textOverflow: "ellipsis",
												whiteSpace: "nowrap",
											}}
										>
											{o.label}
										</strong>
										{o.description && (
											<span
												style={{
													display: "block",
													color: tokens["interactive-text-default"],
													overflow: "hidden",
													textOverflow: "ellipsis",
													whiteSpace: "nowrap",
												}}
											>
												{o.description}
											</span>
										)}
									</div>
									{selected && (
										<span style={{ display: "flex", color: tokens["text-brand"] }}>
											<CheckIcon size={20} />
										</span>
									)}
								</div>
							);
						})
					)}
				</div>
			)}
		</div>
	);
}
