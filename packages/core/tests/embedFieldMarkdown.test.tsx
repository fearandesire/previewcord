import { describe, expect, it } from "bun:test";
import type { APIEmbedField } from "discord-api-types/v10";
import { renderToStaticMarkup } from "react-dom/server";
import { Embed } from "../src/components/v1/Embed.js";

function renderFields(fields: APIEmbedField[]): string {
	return renderToStaticMarkup(<Embed embed={{ fields }} />);
}

describe("Embed fields — markdown", () => {
	it("renders markdown in field values and names", () => {
		const nonInline = renderFields([
			{ name: "Seat", value: "**Pick:** Red\nRow: 4", inline: false },
		]);
		expect(nonInline).toContain("<strong>Pick:</strong> Red<br/>Row: 4");
		expect(nonInline).not.toContain("**");

		const inline = renderFields([
			{ name: "Stake", value: "`$25.00`\nTo win: *$47.73*", inline: true },
			{ name: "Line", value: "__224.5__\n[Book](https://example.com)", inline: true },
		]);
		expect(inline).toContain("$25.00</code><br/>To win: <em>$47.73</em>");
		expect(inline).toContain('<span style="text-decoration:underline">224.5</span><br/>');
		expect(inline).toContain('<a href="https://example.com"');
		expect(inline).toContain(">Book</a>");
		expect(inline).not.toContain("__");
		expect(inline).not.toContain("[Book]");

		const names = renderFields([
			{ name: "**Pick** *line*", value: "Over", inline: true },
			{ name: "__Stake__", value: "$25", inline: false },
		]);
		expect(names).toContain("<strong>Pick</strong> <em>line</em>");
		expect(names).toContain('<span style="text-decoration:underline">Stake</span>');
		expect(names).not.toContain("**");
	});
});
