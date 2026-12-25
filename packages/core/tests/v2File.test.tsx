import { expect, test } from "bun:test";
import { ComponentType } from "discord-api-types/v10";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, type RenderMessage } from "../src/index.js";

test("a File component shows the size of the attachment it points to", () => {
	const html = renderToStaticMarkup(
		<Message
			data={
				{
					flags: 32768,
					attachments: [{ id: "0", filename: "notes.txt", size: 2048 }],
					components: [{ type: ComponentType.File, file: { url: "attachment://notes.txt" } }],
				} as RenderMessage
			}
		/>,
	);
	expect(html).toContain("2.00 KB");
});
