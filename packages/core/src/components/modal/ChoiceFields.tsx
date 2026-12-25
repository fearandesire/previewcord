import type {
	APICheckboxComponent,
	APICheckboxGroupComponent,
	APIRadioGroupComponent,
} from "discord-api-types/v10";
import type { ReactNode } from "react";
import { childPath, dpPath } from "../../lib/dpPath.js";
import { CheckIcon } from "../icons.js";
import { TEXT, type DiscordTokenSet } from "./tokens.js";

const GROUP_STYLE = {
	display: "flex",
	flexDirection: "column",
	gap: 16,
	padding: "8px 0 4px",
} as const;

function Choice({
	tokens,
	indicator,
	label,
	description,
	strong,
	path,
}: {
	tokens: DiscordTokenSet;
	indicator: ReactNode;
	label: string;
	description?: string | undefined;
	strong: boolean;
	path?: string | undefined;
}) {
	return (
		<div
			{...dpPath(path)}
			style={{
				position: "relative",
				minHeight: 20,
				paddingInlineStart: 32,
				...TEXT["body-md/normal"],
			}}
		>
			<span style={{ position: "absolute", top: 0, insetInlineStart: 0, display: "flex" }}>
				{indicator}
			</span>
			<span style={{ color: strong ? tokens["text-strong"] : tokens["text-subtle"] }}>{label}</span>
			{description && (
				<div style={{ ...TEXT["body-sm/normal"], color: tokens["text-subtle"], marginTop: 4 }}>
					{description}
				</div>
			)}
		</div>
	);
}

function RadioIndicator({ tokens, selected }: { tokens: DiscordTokenSet; selected: boolean }) {
	return (
		<svg aria-hidden width={20} height={20} viewBox="0 0 40 40" style={{ overflow: "visible" }}>
			<circle
				cx={20}
				cy={20}
				r={20}
				fill={
					selected
						? tokens["radio-background-selected-default"]
						: tokens["radio-background-default"]
				}
				stroke={selected ? tokens["radio-border-selected-default"] : tokens["radio-border-default"]}
				strokeWidth={2}
			/>
			{selected && <circle cx={20} cy={20} r={8} fill={tokens["radio-thumb-background-active"]} />}
		</svg>
	);
}

function CheckboxIndicator({ tokens, checked }: { tokens: DiscordTokenSet; checked: boolean }) {
	return (
		<span
			aria-hidden
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				boxSizing: "border-box",
				width: 20,
				height: 20,
				borderRadius: 4,
				border: `1px solid ${checked ? tokens["checkbox-border-selected-default"] : tokens["checkbox-border-default"]}`,
				backgroundColor: checked
					? tokens["checkbox-background-selected-default"]
					: tokens["checkbox-background-default"],
				color: tokens["checkbox-icon-active"],
			}}
		>
			{checked && <CheckIcon size={16} />}
		</span>
	);
}

/** Radio group: one selected option (its `default`); optional groups show a "Clear selection" button once set. */
export function RadioGroupField({
	group,
	tokens,
	path,
}: {
	group: APIRadioGroupComponent;
	tokens: DiscordTokenSet;
	path?: string | undefined;
}) {
	const options = group.options ?? [];
	const selected = options.find((o) => o?.default)?.value;
	return (
		<div {...dpPath(path)}>
			<div role="radiogroup" style={GROUP_STYLE}>
				{options.map(
					(o, i) =>
						o && (
							<Choice
								key={o.value}
								tokens={tokens}
								indicator={<RadioIndicator tokens={tokens} selected={o.value === selected} />}
								label={o.label}
								description={o.description}
								path={childPath(path, "options", i)}
								strong
							/>
						),
				)}
			</div>
			{group.required === false && selected !== undefined && (
				<div
					style={{
						display: "inline-flex",
						alignItems: "center",
						marginTop: 8,
						minHeight: 30,
						padding: "3px 11px",
						borderRadius: 8,
						border: `1px solid ${tokens["control-secondary-border-default"]}`,
						backgroundColor: tokens["control-secondary-background-default"],
						color: tokens["control-secondary-text-default"],
						...TEXT["body-sm/medium"],
					}}
				>
					Clear selection
				</div>
			)}
		</div>
	);
}

export function CheckboxGroupField({
	group,
	tokens,
	path,
}: {
	group: APICheckboxGroupComponent;
	tokens: DiscordTokenSet;
	path?: string | undefined;
}) {
	return (
		<div {...dpPath(path)} role="group" style={GROUP_STYLE}>
			{(group.options ?? []).map(
				(o, i) =>
					o && (
						<Choice
							key={o.value}
							tokens={tokens}
							indicator={<CheckboxIndicator tokens={tokens} checked={o.default === true} />}
							label={o.label}
							description={o.description}
							path={childPath(path, "options", i)}
							strong
						/>
					),
			)}
		</div>
	);
}

/** A lone checkbox takes its text from the wrapping Label instead of rendering a field title. */
export function CheckboxField({
	checkbox,
	tokens,
	label,
	description,
	path,
}: {
	checkbox: APICheckboxComponent;
	tokens: DiscordTokenSet;
	label: string;
	description?: string | undefined;
	/** Path of the wrapping Label, which this field draws. */
	path?: string | undefined;
}) {
	return (
		<Choice
			tokens={tokens}
			indicator={
				<span {...dpPath(childPath(path, "component"))} style={{ display: "flex" }}>
					<CheckboxIndicator tokens={tokens} checked={checkbox.default === true} />
				</span>
			}
			path={path}
			label={label}
			description={description}
			strong
		/>
	);
}
