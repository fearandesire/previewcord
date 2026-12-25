/** The fixtures of jamie5w/discord-ui-mcp at the pinned commit. A run must render every one, by both tools. */
export const MESSAGE_FIXTURES = [
	"01-markdown",
	"02-emoji-only",
	"03-embed-full",
	"04-embed-simple",
	"05-embed-gallery",
	"06-buttons",
	"07-selects",
	"08-v2-showcase",
	"09-v2-gallery-1-5",
	"10-v2-gallery-6-10",
	"11-attachments",
	"12-v2-files",
	"13-file-attachment",
	"14-role-mention",
	"15-user-mention",
	"16-role-quiet",
	"17-interaction-public",
	"18-ephemeral",
	"19-ephemeral-v2",
	"20-ephemeral-mention",
	"21-selects-no-placeholder",
	"22-selects-defaults",
	"23-selects-pills",
	"24-spoiler-attachments",
	"25-spoiler-gallery",
	"26-v2-spoilers",
	"27-overflow-menu",
	"28-collapsible",
	"29-thumbnail-sizes",
	"30-collapsible-media",
];

export const MODAL_FIXTURES = [
	"01-text-inputs",
	"02-selects",
	"03-choices",
	"04-variants",
	"05-checks",
	"06-color-picker",
];

export const EXPECTED = [...MESSAGE_FIXTURES, ...MODAL_FIXTURES.map((name) => `modal-${name}`)];

/** Expected fixtures that did not produce a picture from both tools. */
export function missingFixtures(theirs: Iterable<string>, ours: Iterable<string>): string[] {
	const a = new Set(theirs);
	const b = new Set(ours);
	return EXPECTED.filter((name) => !a.has(name) || !b.has(name));
}
