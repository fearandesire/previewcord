import type { ReactNode } from "react";
import { dpPath } from "../../lib/dpPath.js";
import { TEXT, type DiscordTokenSet } from "./tokens.js";

interface FieldProps {
	tokens: DiscordTokenSet;
	label?: string | undefined;
	description?: string | undefined;
	required?: boolean | undefined;
	error?: string | undefined;
	children: ReactNode;
	/** Single-line text inputs sit in a field with 4px above them. */
	padded?: boolean | undefined;
	path?: string | undefined;
}

/**
 * A labelled form field (Label component, or a legacy text input's own label):
 * a 16px title with a red asterisk when required, an optional description,
 * then the control. A validation error turns the title red and appends the message.
 */
export function Field({
	tokens,
	label,
	description,
	required,
	error,
	children,
	padded,
	path,
}: FieldProps) {
	return (
		<div {...dpPath(path)} style={padded ? { paddingTop: 4 } : undefined}>
			{label !== undefined && (
				<div
					style={{
						...TEXT["body-md/medium"],
						color: error ? tokens["text-feedback-critical"] : tokens["text-strong"],
						marginBottom: 8,
						overflowWrap: "anywhere",
					}}
				>
					{label}
					{required && !error && (
						<span style={{ color: tokens["text-feedback-critical"], paddingInlineStart: 4 }}>
							*
						</span>
					)}
					{error && (
						<span style={{ fontSize: 12, fontStyle: "italic", fontWeight: 500 }}>
							<span style={{ paddingInline: 4 }}>-</span>
							{error}
						</span>
					)}
				</div>
			)}
			{description && (
				<div
					style={{
						...TEXT["body-sm/normal"],
						lineHeight: "20px",
						color: tokens["text-default"],
						marginBottom: 8,
					}}
				>
					{description}
				</div>
			)}
			{children}
		</div>
	);
}
