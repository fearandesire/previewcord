import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, type RenderMessage } from "../src/index.js";

const render = (data: RenderMessage) => renderToStaticMarkup(<Message data={data} />);
const text = (value: string) => `data:text/plain;base64,${Buffer.from(value).toString("base64")}`;

describe("attachments", () => {
	test("a text file shows its text, name and size", () => {
		const html = render({
			attachments: [{ filename: "notes.txt" }],
			files: [{ name: "notes.txt", url: text(`<b>café</b>${"x".repeat(3000)}`) }],
		});
		expect(html).toContain("&lt;b&gt;café&lt;/b&gt;");
		expect(html).toContain("notes.txt");
		expect(html).toContain("3 KB");
	});

	test("a text file whose text is unknown stays a file card", () => {
		const html = render({ attachments: [{ filename: "notes.txt", size: 2048 }] });
		expect(html).toContain("2.00 KB");
		expect(html).not.toContain("<pre");
	});

	test.each([
		{ filename: "SPOILER_archive.zip" },
		{ filename: "archive.zip", is_spoiler: true },
		{ filename: "archive.zip", flags: 8 },
	])("covers a spoilered file: %p", (attachment) => {
		expect(render({ attachments: [attachment] })).toContain("Spoiler</span>");
	});
});
