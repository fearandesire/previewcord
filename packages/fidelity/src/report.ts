import type { DiffResult } from "./diff.js";
import type { Theme } from "./references.js";

export interface RowResult {
	id: string;
	title: string;
	area: string;
	theme: Theme;
	status: "measured" | "no-reference" | "error";
	mismatch: number | null;
	sizeDelta?: DiffResult["sizeDelta"];
	referenceSource?: string;
	error?: string;
	/** Paths relative to the output directory. */
	files: { render?: string; reference?: string; diff?: string };
}

const esc = (s: string) =>
	s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(2)}%`);

/** Side-by-side report, worst rows first. Self-contained apart from the PNGs next to it. */
export function renderReportHtml(
	rows: RowResult[],
	medians: Record<string, number | null>,
): string {
	const sorted = [...rows].sort((a, b) => (b.mismatch ?? -1) - (a.mismatch ?? -1));
	const img = (src?: string) =>
		src ? `<img src="${esc(src)}" loading="lazy" alt="">` : "<span>–</span>";
	return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>previewcord fidelity</title>
<style>
:root{color-scheme:dark;font:14px/1.45 system-ui,sans-serif;background:#16171a;color:#e6e6e8}
body{margin:0 auto;max-width:1600px;padding:24px}
h1{font-size:20px;margin:0 0 4px}.sub{color:#9a9ba3;margin:0 0 20px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #2a2b30}
th{position:sticky;top:0;background:#16171a;font-weight:600;color:#9a9ba3}
td img{max-width:420px;display:block;background:repeating-conic-gradient(#222 0 25%,#2a2a2a 0 50%) 0 0/12px 12px}
.n{font-variant-numeric:tabular-nums;white-space:nowrap}.bad{color:#ff8a80}.ok{color:#8fe3a8}.muted{color:#6d6e76}
code{font:12px ui-monospace,monospace;color:#b5b6be}
</style></head><body>
<h1>Fidelity against the Discord client</h1>
<p class="sub">${Object.entries(medians)
		.map(([theme, m]) => `${theme} median mismatch <b>${pct(m)}</b>`)
		.join(
			" · ",
		)} · ${rows.filter((r) => r.status === "measured").length} measured of ${rows.length} rows</p>
<table><thead><tr><th>Row</th><th>Mismatch</th><th>Reference (Discord)</th><th>Render</th><th>Diff</th></tr></thead><tbody>
${sorted
	.map(
		(
			r,
		) => `<tr><td><b>${esc(r.id)}</b><br><span class="muted">${esc(r.title)}</span><br><code>${r.theme}</code></td>
<td class="n ${r.mismatch === null ? "muted" : r.mismatch > 0.01 ? "bad" : "ok"}">${r.status === "error" ? `error: ${esc(r.error ?? "")}` : pct(r.mismatch)}${
			r.sizeDelta
				? `<br><span class="muted">Δ ${r.sizeDelta.width}×${r.sizeDelta.height}px</span>`
				: ""
		}</td><td>${img(r.files.reference)}</td><td>${img(r.files.render)}</td><td>${img(r.files.diff)}</td></tr>`,
	)
	.join("\n")}
</tbody></table></body></html>
`;
}
