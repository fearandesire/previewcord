import type React from "react";
import type { DiscordTokenSet } from "../tokens/discord.generated.js";

/** The client's 16 `--ansi-*` colors: 0–7 for SGR 30–37/40–47, 8–15 for 90–97/100–107. */
const COLORS = [
	"ansi-black",
	"ansi-red",
	"ansi-green",
	"ansi-yellow",
	"ansi-blue",
	"ansi-magenta",
	"ansi-cyan",
	"ansi-white",
	"ansi-bright-black",
	"ansi-bright-red",
	"ansi-bright-green",
	"ansi-bright-yellow",
	"ansi-bright-blue",
	"ansi-bright-magenta",
	"ansi-bright-cyan",
	"ansi-bright-white",
] as const;

interface AnsiState {
	fg?: number;
	bg?: number;
	bold: boolean;
	italic: boolean;
	underline: boolean;
	strike: boolean;
}

const RESET: AnsiState = { bold: false, italic: false, underline: false, strike: false };

export interface AnsiSpan {
	text: string;
	style(t: DiscordTokenSet): React.CSSProperties | undefined;
}

/** Split an ```ansi block into styled spans using SGR reset, bold, italic, underline, strike and 16 colors. */
export function parseAnsi(code: string): AnsiSpan[] {
	const spans: AnsiSpan[] = [];
	let state: AnsiState = { ...RESET };
	const re = new RegExp(`${String.fromCharCode(27)}\\[([\\d;]*)m`, "g");
	let last = 0;
	const push = (text: string) => {
		if (!text) return;
		const s = { ...state };
		spans.push({
			text,
			style(t) {
				const style: React.CSSProperties = {};
				if (s.fg !== undefined) style.color = t[COLORS[s.fg]!];
				if (s.bg !== undefined) style.backgroundColor = t[COLORS[s.bg]!];
				if (s.bold) style.fontWeight = 700;
				if (s.italic) style.fontStyle = "italic";
				const lines = [s.underline && "underline", s.strike && "line-through"].filter(Boolean);
				if (lines.length) style.textDecorationLine = lines.join(" ");
				return Object.keys(style).length ? style : undefined;
			},
		});
	};
	for (let m = re.exec(code); m; m = re.exec(code)) {
		push(code.slice(last, m.index));
		last = m.index + m[0].length;
		for (const part of (m[1] || "0").split(";")) {
			const n = Number(part);
			if (n === 0) state = { ...RESET };
			else if (n === 1) state.bold = true;
			else if (n === 3) state.italic = true;
			else if (n === 4) state.underline = true;
			else if (n === 9) state.strike = true;
			else if (n === 39) delete state.fg;
			else if (n === 49) delete state.bg;
			else if (n >= 30 && n <= 37) state.fg = n - 30;
			else if (n >= 40 && n <= 47) state.bg = n - 40;
			else if (n >= 90 && n <= 97) state.fg = n - 82;
			else if (n >= 100 && n <= 107) state.bg = n - 92;
		}
	}
	push(code.slice(last));
	return spans;
}
