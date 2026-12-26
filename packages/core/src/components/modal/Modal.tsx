import {
	ComponentType,
	TextInputStyle,
	type APIComponentInLabel,
	type APIModalInteractionResponseCallbackData,
} from "discord-api-types/v10";
import type { ReactNode } from "react";
import { createContext } from "../../lib/context.js";
import { childPath, dpPath, ROOT_PATH } from "../../lib/dpPath.js";
import { safeUrl } from "../../lib/safeUrl.js";
import type { DiscordTheme } from "../../lib/theme.js";
import type { MentionNames } from "../../types.js";
import { TextDisplay } from "../v2/TextDisplay.js";
import { CheckboxField, CheckboxGroupField, RadioGroupField } from "./ChoiceFields.js";
import { ColorPickerField } from "./ColorPickerField.js";
import { Field } from "./Field.js";
import { FileUploadField } from "./FileUploadField.js";
import { CloseIcon, WarningIcon } from "../icons.js";
import { Select } from "../v1/Select.js";
import { TextInputField } from "./TextInputField.js";
import {
	modalTokens,
	TEXT,
	WARNING_BORDER,
	type DiscordTokenSet,
	type InputState,
} from "./tokens.js";

/** The app that opened the modal, shown in the header and the submission notice. */
export interface ModalApplication {
	name: string;
	/** Avatar URL (https or data:image). Without one the header shows the app's initial. */
	icon?: string;
}

/**
 * Interaction states to preview. Each key is a component `custom_id`.
 * Values come from the payload itself: text input `value`, option `default`.
 */
export interface ModalPreviewState {
	/** Draw this input with the focus ring and a caret. */
	focused?: string;
	/** Show this select's option list or color picker expanded. */
	open?: string;
	/** Validation messages, shown the way the client shows a failed submit. */
	errors?: Record<string, string>;
}

export interface ModalProps {
	modal: APIModalInteractionResponseCallbackData;
	theme?: DiscordTheme;
	application?: ModalApplication;
	state?: ModalPreviewState;
	/** Names for the users, roles and channels that selects default to, as on a message. */
	mentions?: MentionNames;
}

const FONT = '"gg sans", "Noto Sans", "Helvetica Neue", Helvetica, Arial, sans-serif';

function AppIcon({ app, tokens }: { app: ModalApplication; tokens: DiscordTokenSet }) {
	const src = safeUrl(app.icon, "image");
	const box = { width: 24, height: 24, borderRadius: "50%", flexShrink: 0 } as const;
	if (src) return <img src={src} alt="" style={{ ...box, display: "block", objectFit: "cover" }} />;
	return (
		<span
			aria-hidden
			style={{
				...box,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				backgroundColor: tokens["control-primary-background-default"],
				color: tokens["control-primary-text-default"],
				fontSize: 12,
				fontWeight: 600,
			}}
		>
			{app.name.slice(0, 1).toUpperCase()}
		</span>
	);
}

function Notice({
	tokens,
	theme,
	appName,
}: {
	tokens: DiscordTokenSet;
	theme: DiscordTheme;
	appName: string;
}) {
	return (
		<div
			style={{
				display: "flex",
				gap: 8,
				padding: 12,
				marginBottom: 16,
				borderRadius: 8,
				backgroundColor: tokens["background-feedback-mod-warning"],
				border: `1px solid ${WARNING_BORDER[theme]}`,
				...TEXT["body-sm/normal"],
				color: tokens["text-strong"],
			}}
		>
			<span
				style={{
					display: "flex",
					alignItems: "center",
					height: 18,
					flexShrink: 0,
					color: tokens["icon-feedback-warning"],
				}}
			>
				<WarningIcon size={16} />
			</span>
			<span>
				This form will be submitted to <strong style={{ fontWeight: 600 }}>{appName}</strong>. Do
				not share passwords or other sensitive information.
			</span>
		</div>
	);
}

function FooterButton({
	tokens,
	variant,
	children,
}: {
	tokens: DiscordTokenSet;
	variant: "primary" | "secondary";
	children: ReactNode;
}) {
	return (
		<div
			role="button"
			style={{
				flex: 1,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				boxSizing: "border-box",
				minHeight: 40,
				padding: "9px 15px",
				borderRadius: 8,
				border: `1px solid ${tokens[`control-${variant}-border-default`]}`,
				backgroundColor: tokens[`control-${variant}-background-default`],
				color: tokens[`control-${variant}-text-default`],
				...TEXT["body-md/medium"],
				whiteSpace: "nowrap",
			}}
		>
			{children}
		</div>
	);
}

function inputState(customId: string, state: ModalPreviewState): InputState {
	if (state.errors?.[customId]) return "error";
	return state.focused === customId ? "focused" : "default";
}

function Control({
	component,
	tokens,
	state,
	path,
	theme,
	mentions,
}: {
	theme: DiscordTheme;
	mentions?: MentionNames | undefined;
	component: APIComponentInLabel;
	tokens: DiscordTokenSet;
	state: ModalPreviewState;
	path: string | undefined;
}) {
	const s = inputState(component.custom_id, state);
	switch (component.type) {
		case ComponentType.TextInput:
			return (
				<div {...dpPath(path)}>
					<TextInputField input={component} tokens={tokens} state={s} />
				</div>
			);
		case ComponentType.StringSelect:
		case ComponentType.UserSelect:
		case ComponentType.RoleSelect:
		case ComponentType.MentionableSelect:
		case ComponentType.ChannelSelect:
			return (
				<Select
					select={component}
					ctx={createContext({
						theme,
						...(mentions && { mentions }),
						...(state.open === component.custom_id && {
							preview: { openSelect: component.custom_id },
						}),
					})}
					modal={{ state: s }}
					path={path}
				/>
			);
		case ComponentType.FileUpload:
			return (
				<div {...dpPath(path)}>
					<FileUploadField upload={component} tokens={tokens} state={s} />
				</div>
			);
		case ComponentType.ColorPicker:
			return (
				<div {...dpPath(path)}>
					<ColorPickerField
						picker={component}
						tokens={tokens}
						state={s}
						open={state.open === component.custom_id}
					/>
				</div>
			);
		case ComponentType.RadioGroup:
			return <RadioGroupField group={component} tokens={tokens} path={path} />;
		case ComponentType.CheckboxGroup:
			return <CheckboxGroupField group={component} tokens={tokens} path={path} />;
		default:
			return null;
	}
}

/**
 * A static mockup of the modal the client opens for an interaction's MODAL
 * response: header with the app icon, title and close button, the submission
 * notice, every component the API allows in a modal, and Cancel/Submit.
 */
export function Modal({ modal, theme = "dark", application, state = {}, mentions }: ModalProps) {
	const tokens = modalTokens(theme);
	const app = application ?? { name: "Application" };

	const rows = (modal.components ?? []).map((row, i) => {
		const path = childPath(ROOT_PATH, "components", i);
		switch (row?.type) {
			case ComponentType.TextDisplay:
				return <TextDisplay key={i} component={row} theme={theme} path={path} />;
			case ComponentType.ActionRow: {
				const input = row.components?.[0];
				if (!input) return null;
				const padded = input.style !== TextInputStyle.Paragraph;
				return (
					<div key={i} {...dpPath(path)} style={padded ? { paddingTop: 4 } : undefined}>
						<Field
							tokens={tokens}
							label={input.label}
							required={input.required !== false}
							error={state.errors?.[input.custom_id]}
							path={childPath(path, "components", 0)}
						>
							<TextInputField
								input={input}
								tokens={tokens}
								state={inputState(input.custom_id, state)}
							/>
						</Field>
					</div>
				);
			}
			case ComponentType.Label: {
				// Drafts can hold a label before its component is chosen.
				const child: typeof row.component | undefined = row.component;
				if (!child)
					return (
						<Field
							key={i}
							tokens={tokens}
							label={row.label}
							description={row.description}
							path={path}
						>
							{null}
						</Field>
					);
				if (child.type === ComponentType.Checkbox) {
					return (
						<CheckboxField
							key={i}
							checkbox={child}
							tokens={tokens}
							label={row.label}
							description={row.description}
							path={path}
						/>
					);
				}
				const required = "required" in child ? child.required !== false : true;
				const padded =
					child.type === ComponentType.TextInput && child.style !== TextInputStyle.Paragraph;
				return (
					<Field
						key={i}
						tokens={tokens}
						label={row.label}
						description={row.description}
						required={required}
						error={state.errors?.[child.custom_id]}
						padded={padded}
						path={path}
					>
						<Control
							theme={theme}
							mentions={mentions}
							component={child}
							tokens={tokens}
							state={state}
							path={childPath(path, "component")}
						/>
					</Field>
				);
			}
			default:
				return null;
		}
	});

	return (
		<div
			role="dialog"
			aria-label={modal.title}
			style={{
				boxSizing: "border-box",
				display: "flex",
				flexDirection: "column",
				width: 480,
				maxWidth: "100%",
				padding: "8px 0 16px",
				backgroundColor: tokens["background-surface-high"],
				border: `1px solid ${tokens["border-subtle"]}`,
				borderRadius: 12,
				boxShadow: tokens["shadow-high"],
				color: tokens["text-default"],
				fontFamily: FONT,
				textAlign: "start",
			}}
		>
			<header style={{ display: "flex", alignItems: "stretch", padding: "16px 24px 24px" }}>
				<div
					style={{ display: "flex", flexShrink: 0, margin: "-16px 0 0 -16px", paddingRight: 12 }}
				>
					<div style={{ alignSelf: "flex-end", marginInlineStart: 16, marginBottom: 3 }}>
						<AppIcon app={app} tokens={tokens} />
					</div>
				</div>
				<h1
					{...dpPath(childPath(ROOT_PATH, "title"))}
					style={{
						flex: 1,
						minWidth: 0,
						margin: 0,
						...TEXT["heading-xl/semibold"],
						color: tokens["text-strong"],
						overflowWrap: "anywhere",
					}}
				>
					{modal.title}
				</h1>
				<div style={{ display: "flex", flexShrink: 0, margin: "-16px -16px 0 0", paddingLeft: 12 }}>
					<span
						aria-label="Close"
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							boxSizing: "border-box",
							width: 40,
							height: 40,
							border: "1px solid transparent",
							borderRadius: 8,
							color: tokens["icon-subtle"],
						}}
					>
						<CloseIcon size={20} />
					</span>
				</div>
			</header>
			<div style={{ padding: "0 24px" }}>
				<Notice tokens={tokens} theme={theme} appName={app.name} />
				<div style={{ display: "flex", flexDirection: "column", gap: 24 }}>{rows}</div>
			</div>
			<footer style={{ display: "flex", gap: 8, padding: "24px 24px 8px" }}>
				<FooterButton tokens={tokens} variant="secondary">
					Cancel
				</FooterButton>
				<FooterButton tokens={tokens} variant="primary">
					Submit
				</FooterButton>
			</footer>
		</div>
	);
}
