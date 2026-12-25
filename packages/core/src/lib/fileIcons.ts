/** Attachment file-type icons drawn for this project. The audio, code,
 * image, sketch and webcode glyphs are Lucide's (ISC, see THIRD_PARTY_NOTICES.md). */
const PAGE =
	'<path fill="#d3d6fd" d="M8 0h40l24 24v64a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8Z"/><path fill="#939bf9" d="M48 0l24 24H54a6 6 0 0 1-6-6Z"/>';

/** Each glyph is path data on a 24×24 grid. */
const GLYPHS = {
	acrobat: "M2 18V7h2.5a3 3 0 0 1 0 6H2M10 7v11h1a5.5 5.5 0 0 0 0-11ZM22 7h-4v11M18 12.5h3",
	ae: "M2 19 6.5 6 11 19M3.6 14.5h5.8M14 15h8a4 4 0 1 0-1.2 2.9",
	ai: "M3 19 8 5l5 14M4.8 14h6.4M19 10v9M19 5.5v.01",
	archive: "M9 2h3M9 3h3M12 6h3M12 7h3M9 10h3M9 11h3M12 14h3M12 15h3M9 19h6v3H9Z",
	audio:
		"M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6a1.4 1.4 0 0 1-1 .4H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5ZM16 9a5 5 0 0 1 0 6M19.4 18.4a9 9 0 0 0 0-12.8",
	code: "M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1",
	document: "M3 4h8M7 4v8M15 4h6M15 11h6M3 17h18M3 22h18",
	image:
		"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4M21 15l-3.1-3.1a2 2 0 0 0-2.8 0L6 21",
	ps: "M3 19V5h4.5a4 4 0 0 1 0 8H3M21 11c-1-2-6-2-6 .8s6 1.4 6 4.4-5 3.6-6.5.8",
	sketch:
		"M10.5 3 8 9l4 13 4-13-2.5-6M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 0 2.4l-8 11a2 2 0 0 1-3.2 0l-8-11a2 2 0 0 1 0-2.4l3-4A2 2 0 0 1 7 3ZM2 9h20",
	spreadsheet:
		"M3 3h6M3 5h6M15 3h6M15 5h6M3 11h6M3 13h6M15 11h6M15 13h6M3 19h6M3 21h6M15 19h6M15 21h6",
	unknown: "",
	video: "M3 3h2M3 9h2M3 15h2M3 21h2M19 3h2M19 9h2M19 15h2M19 21h2M9 7.5v9l7-4.5Z",
	webcode: "m16 18 6-6-6-6M8 6l-6 6 6 6",
} as const;

export type FileIconKind = keyof typeof GLYPHS;

export const FILE_ICONS = Object.fromEntries(
	Object.entries(GLYPHS).map(([kind, d]) => [
		kind,
		`data:image/svg+xml,${encodeURIComponent(
			`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="96" viewBox="0 0 72 96">${PAGE}<path transform="translate(14 40) scale(1.833)" fill="none" stroke="#5865f2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`,
		)}`,
	]),
) as Record<FileIconKind, string>;

type Rule = { type: RegExp; kind: FileIconKind } | { name: RegExp; kind: FileIconKind };

const RULES: Rule[] = [
	{ type: /^image\/vnd.adobe.photoshop/, kind: "ps" },
	{ type: /^image\/svg\+xml/, kind: "webcode" },
	{ type: /^image\//, kind: "image" },
	{ type: /^video\//, kind: "video" },
	{ name: /\.pdf$/, kind: "acrobat" },
	{ name: /\.ae/, kind: "ae" },
	{ name: /\.sketch$/, kind: "sketch" },
	{ name: /\.ai$/, kind: "ai" },
	{ name: /\.(?:rar|zip|7z|tar|tar\.gz)$/, kind: "archive" },
	{
		name: /\.(?:c\+\+|cpp|cc|c|h|hpp|mm|m|json|js|ts|rb|rake|py|asm|fs|pyc|dtd|cgi|bat|rss|java|graphml|idb|lua|o|gml|prl|sls|conf|cmake|make|sln|vbe|cxx|wbf|vbs|r|wml|php|bash|applescript|fcgi|yaml|ex|exs|sh|ml|actionscript)$/,
		kind: "code",
	},
	{ name: /\.(?:txt|rtf|doc|docx|md|pages|ppt|pptx|pptm|key|log)$/, kind: "document" },
	{ name: /\.(?:xls|xlsx|numbers|csv)$/, kind: "spreadsheet" },
	{ name: /\.(?:html|xhtml|htm|xml|xsd|css|styl)$/, kind: "webcode" },
	{ name: /\.(?:mp3|ogg|opus|wav|aiff|flac)$/, kind: "audio" },
];

/** The client's file-type rule: the first match by MIME type (when known) or file extension. */
export function fileIconKind(filename: string, contentType?: string | null): FileIconKind {
	const name = filename.toLowerCase();
	const rule = RULES.find((r) =>
		"type" in r
			? contentType != null && r.type.test(contentType)
			: name !== "" && r.name.test(name),
	);
	return rule?.kind ?? "unknown";
}
