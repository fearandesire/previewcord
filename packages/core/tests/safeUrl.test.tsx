import { describe, expect, it } from "bun:test";
import { ButtonStyle, ComponentType } from "discord-api-types/v10";
import { renderToStaticMarkup } from "react-dom/server";
import { Message } from "../src/components/Message.js";
import { safeUrl } from "../src/lib/safeUrl.js";

const XSS = "javascript:alert(1)";

describe("safeUrl", () => {
	it("allows http, https and attachment links", () => {
		for (const url of ["http://a.test/x", "https://a.test/x", "attachment://a.png"]) {
			expect(safeUrl(url)).toBe(url);
		}
	});

	it("rejects script and data links", () => {
		for (const url of [XSS, " JavaScript:alert(1)", "java\tscript:alert(1)", "data:text/html,x"]) {
			expect(safeUrl(url)).toBeUndefined();
		}
	});

	it("allows data: images only in image mode", () => {
		expect(safeUrl("data:image/png;base64,AA==", "image")).toBe("data:image/png;base64,AA==");
		expect(safeUrl("data:text/html,x", "image")).toBeUndefined();
		expect(safeUrl("data:image/png;base64,AA==")).toBeUndefined();
	});
});

describe("payload URLs never reach the markup unsanitised", () => {
	it("drops javascript: from button, embed and file links and images", () => {
		const html = renderToStaticMarkup(
			<>
				<Message
					data={{
						author: { name: "a", avatar: XSS },
						embeds: [
							{
								title: "t",
								url: XSS,
								author: { name: "n", url: XSS, icon_url: XSS },
								thumbnail: { url: XSS },
								image: { url: "attachment://x.png" },
								footer: { text: "f", icon_url: XSS },
							},
						],
						files: [{ name: "x.png", url: XSS }],
						components: [
							{
								type: ComponentType.ActionRow,
								components: [
									{ type: ComponentType.Button, style: ButtonStyle.Link, label: "l", url: XSS },
								],
							},
						],
					}}
				/>
				<Message
					data={{
						flags: 1 << 15,
						files: [{ name: "doc.txt", url: XSS }],
						components: [{ type: ComponentType.File, file: { url: "attachment://doc.txt" } }],
					}}
				/>
			</>,
		);
		expect(html).not.toContain("javascript:");
	});
});
