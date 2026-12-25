import React, { useState, useCallback } from "react";
import { Message } from "@previewcord/core";
import type { RenderMessage } from "@previewcord/core";

const EXAMPLE: RenderMessage = {
	author: { name: "previewcord", bot: true, verified: true },
	content:
		"Hello, **world**! Check out this embed with `inline code` and a [link](https://discord.com).",
	embeds: [
		{
			title: "Embed Title",
			description: "This is a description with **bold** and _italic_ text.\n\n> A blockquote too!",
			color: 0x5865f2,
			author: { name: "Author Name" },
			fields: [
				{ name: "Field 1", value: "Inline value", inline: true },
				{ name: "Field 2", value: "Inline value", inline: true },
				{ name: "Field 3", value: "Inline value", inline: true },
				{ name: "Full Width", value: "This field spans the full width", inline: false },
			],
			footer: { text: "Footer text" },
			timestamp: new Date().toISOString(),
		},
	],
	theme: "dark",
};

const APP_STYLE: React.CSSProperties = {
	display: "flex",
	height: "100vh",
	fontFamily: '"gg sans", "Noto Sans", Helvetica, Arial, sans-serif',
	backgroundColor: "#1e1f22",
	color: "#dbdee1",
};

const PANEL: React.CSSProperties = {
	flex: 1,
	display: "flex",
	flexDirection: "column",
	overflow: "hidden",
};

const PANEL_HEADER: React.CSSProperties = {
	padding: "12px 16px",
	backgroundColor: "#2b2d31",
	borderBottom: "1px solid #1a1b1e",
	fontSize: "13px",
	fontWeight: 600,
	color: "#b5bac1",
	letterSpacing: "0.04em",
	textTransform: "uppercase",
	flexShrink: 0,
};

const DIVIDER: React.CSSProperties = {
	width: "4px",
	backgroundColor: "#1a1b1e",
	flexShrink: 0,
};

const EDITOR_STYLE: React.CSSProperties = {
	flex: 1,
	backgroundColor: "#1e1f22",
	color: "#dbdee1",
	fontFamily: "Consolas, monospace",
	fontSize: "13px",
	lineHeight: 1.6,
	border: "none",
	outline: "none",
	resize: "none",
	padding: "16px",
	overflowY: "auto",
};

const PREVIEW_AREA: React.CSSProperties = {
	flex: 1,
	overflowY: "auto",
	padding: "16px",
	backgroundColor: "#313338",
};

const ERROR_STYLE: React.CSSProperties = {
	padding: "8px 16px",
	backgroundColor: "#3d1a1c",
	color: "#f38ba8",
	fontSize: "12px",
	fontFamily: "Consolas, monospace",
	flexShrink: 0,
	maxHeight: "80px",
	overflowY: "auto",
};

const TOOLBAR: React.CSSProperties = {
	padding: "8px 16px",
	backgroundColor: "#2b2d31",
	borderTop: "1px solid #1a1b1e",
	display: "flex",
	gap: "8px",
	flexShrink: 0,
};

const BTN: React.CSSProperties = {
	padding: "6px 14px",
	borderRadius: "3px",
	border: "none",
	fontSize: "13px",
	fontWeight: 600,
	cursor: "pointer",
};

export function App() {
	const [json, setJson] = useState(() => JSON.stringify(EXAMPLE, null, 2));
	const [parsed, setParsed] = useState<RenderMessage>(EXAMPLE);
	const [error, setError] = useState<string | null>(null);
	const [downloading, setDownloading] = useState(false);

	const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
		const val = e.target.value;
		setJson(val);
		try {
			const data = JSON.parse(val) as RenderMessage;
			setParsed(data);
			setError(null);
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
	}, []);

	const downloadPng = useCallback(async () => {
		setDownloading(true);
		try {
			const res = await fetch("/api/png", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(parsed),
			});
			if (!res.ok) {
				const text = await res.text();
				setError(`Server error: ${text}`);
				return;
			}
			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = "message.png";
			a.click();
			URL.revokeObjectURL(url);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Download failed");
		} finally {
			setDownloading(false);
		}
	}, [parsed]);

	const reset = useCallback(() => {
		const str = JSON.stringify(EXAMPLE, null, 2);
		setJson(str);
		setParsed(EXAMPLE);
		setError(null);
	}, []);

	return (
		<div style={APP_STYLE}>
			{/* Left: editor */}
			<div style={PANEL}>
				<div style={PANEL_HEADER}>JSON Editor</div>
				<textarea style={EDITOR_STYLE} value={json} onChange={handleChange} spellCheck={false} />
				{error && <div style={ERROR_STYLE}>{error}</div>}
				<div style={TOOLBAR}>
					<button
						style={{ ...BTN, backgroundColor: "#5865f2", color: "#fff" }}
						onClick={downloadPng}
						disabled={!!error || downloading}
					>
						{downloading ? "Generating…" : "Download PNG"}
					</button>
					<button style={{ ...BTN, backgroundColor: "#4e5058", color: "#dbdee1" }} onClick={reset}>
						Reset
					</button>
				</div>
			</div>

			<div style={DIVIDER} />

			{/* Right: preview */}
			<div style={PANEL}>
				<div style={PANEL_HEADER}>Live Preview</div>
				<div style={PREVIEW_AREA}>
					{!error ? (
						<Message data={parsed} />
					) : (
						<div style={{ color: "#80848e", fontStyle: "italic", padding: "8px" }}>
							Fix JSON errors to see preview
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
