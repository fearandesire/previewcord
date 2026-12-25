import { describe, expect, it } from "bun:test";
import type { APIEmbedField } from "discord-api-types/v10";
import { renderToStaticMarkup } from "react-dom/server";
import { Embed } from "../src/components/v1/Embed.js";

function renderFields(fields: APIEmbedField[]): string {
	return renderToStaticMarkup(<Embed embed={{ fields }} />);
}

describe("Embed fields — markdown", () => {
	it("renders markdown in a non-inline field value", () => {
		const html = renderFields([{ name: "Seat", value: "**Pick:** Red\nRow: 4", inline: false }]);
		expect(html).toContain("<strong>Pick:</strong> Red<br/>Row: 4");
		expect(html).not.toContain("**");
	});

	it("renders markdown in inline field values", () => {
		const html = renderFields([
			{ name: "Stake", value: "`$25.00`\nTo win: *$47.73*", inline: true },
			{ name: "Line", value: "__224.5__\n[Book](https://example.com)", inline: true },
		]);
		expect(html).toContain("$25.00</code><br/>To win: <em>$47.73</em>");
		expect(html).toContain('<span style="text-decoration:underline">224.5</span><br/>');
		expect(html).toContain('<a href="https://example.com"');
		expect(html).toContain(">Book</a>");
		expect(html).not.toContain("__");
		expect(html).not.toContain("[Book]");
	});

	it("renders markdown in field names", () => {
		const html = renderFields([
			{ name: "**Pick** *line*", value: "Over", inline: true },
			{ name: "__Stake__", value: "$25", inline: false },
		]);
		expect(html).toContain("<strong>Pick</strong> <em>line</em>");
		expect(html).toContain('<span style="text-decoration:underline">Stake</span>');
		expect(html).not.toContain("**");
	});
});
