import { TextInputStyle, type APITextInputComponent } from "discord-api-types/v10";
import { inputFrame, TEXT, type DiscordTokenSet, type InputState } from "./tokens.js";

interface TextInputFieldProps {
	input: APITextInputComponent;
	tokens: DiscordTokenSet;
	state: InputState;
}

/** Short inputs are 40px tall; paragraphs are a 3-row textarea that grows with its value. */
export function TextInputField({ input, tokens, state }: TextInputFieldProps) {
	const paragraph = input.style === TextInputStyle.Paragraph;
	const value = input.value ?? "";
	const shown = value || input.placeholder || "";
	const textColor = value ? undefined : tokens["input-placeholder-text-default"];
	const frame = inputFrame(tokens, state);

	if (!paragraph) {
		return (
			<div
				style={{
					...frame,
					display: "flex",
					alignItems: "center",
					height: 40,
					...TEXT["body-md/normal"],
				}}
			>
				<div
					style={{
						flex: 1,
						minWidth: 0,
						paddingInline: 12,
						color: textColor,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
					}}
				>
					{shown}
					{state === "focused" && <Caret color={tokens["text-default"]} />}
				</div>
			</div>
		);
	}

	return (
		<div style={{ ...frame, ...TEXT["body-md/normal"] }}>
			<div
				style={{
					minHeight: 21 * 3,
					boxSizing: "content-box",
					padding: "12px 10px 13px",
					lineHeight: "21px",
					color: textColor,
					whiteSpace: "pre-wrap",
					overflowWrap: "anywhere",
				}}
			>
				{shown}
				{state === "focused" && <Caret color={tokens["text-default"]} />}
			</div>
		</div>
	);
}

function Caret({ color }: { color: string }) {
	return (
		<span
			aria-hidden
			style={{
				display: "inline-block",
				width: 1,
				height: "1.15em",
				marginInlineStart: 1,
				verticalAlign: "text-bottom",
				backgroundColor: color,
			}}
		/>
	);
}
