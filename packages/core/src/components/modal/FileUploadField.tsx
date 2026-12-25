import type { APIFileUploadComponent } from "discord-api-types/v10";
import { FileUpIcon } from "../icons.js";
import { inputFrame, TEXT, type DiscordTokenSet, type InputState } from "./tokens.js";

interface FileUploadFieldProps {
	upload: APIFileUploadComponent;
	tokens: DiscordTokenSet;
	state: InputState;
	/** Per-file size limit shown in the hint; 10 MB is the limit without boosts or Nitro. */
	maxFileSize?: string;
}

function uploadHint(min: number, max: number, maxSize: string): string {
	if (min > 1 && min === max) return `Upload ${min} files under ${maxSize}.`;
	if (min > 1) return `Upload ${min}\u2013${max} files under ${maxSize}.`;
	return max === 1
		? `Upload a file under ${maxSize}.`
		: `Upload up to ${max} files under ${maxSize}.`;
}

/** The empty drop zone the client shows for a File Upload component. */
export function FileUploadField({
	upload,
	tokens,
	state,
	maxFileSize = "10 MB",
}: FileUploadFieldProps) {
	const max = upload.max_values ?? 1;
	const min = upload.min_values ?? 1;
	return (
		<div style={inputFrame(tokens, state)}>
			<div
				style={{
					margin: "24px 12px",
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					gap: 8,
					textAlign: "center",
				}}
			>
				<FileUpIcon size={20} color={tokens["icon-strong"]} />
				<div style={{ ...TEXT["body-md/normal"], color: tokens["text-muted"] }}>
					Drop {max === 1 ? "file" : "files"} here or{" "}
					<span style={{ color: tokens["text-link"] }}>browse</span>
				</div>
				<div style={{ ...TEXT["body-xs/normal"], color: tokens["text-muted"] }}>
					{uploadHint(min, max, maxFileSize)}
				</div>
			</div>
		</div>
	);
}
