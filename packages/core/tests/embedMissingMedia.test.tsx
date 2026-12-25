import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, type RenderMessage } from "../src/index.js";

const missing = { url: "attachment://gone.png" };
const render = (data: RenderMessage) => renderToStaticMarkup(<Message data={data} />);
const count = (html: string) =>
	html.split("Image failed to load: attachment://gone.png").length - 1;

describe("embed images with no uploaded file", () => {
	it("draws the placeholder for the image and the thumbnail, keeping their paths", () => {
		const html = render({ embeds: [{ title: "t", image: missing, thumbnail: missing }] });
		expect(count(html)).toBeGreaterThanOrEqual(2);
		expect(html).not.toContain('src="attachment:');
		expect(html).toContain('data-dp-path="$.embeds[0].image"');
		expect(html).toContain('data-dp-path="$.embeds[0].thumbnail"');
	});

	it("draws the placeholder in a merged gallery", () => {
		const url = "https://example.com";
		const html = render({
			embeds: [
				{ url, image: missing },
				{ url, image: missing },
			],
		});
		expect(html).not.toContain('src="attachment:');
		expect(html).toContain('data-dp-path="$.embeds[1].image"');
	});

	it("draws no play buttons over a video thumbnail that is missing", () => {
		const video = { url: "https://example.com/v.mp4", width: 640, height: 360 };
		const html = render({ embeds: [{ title: "v", video, thumbnail: missing }] });
		expect(count(html)).toBeGreaterThan(0);
		expect(html).not.toContain("rgb(0 0 0 / 0.6)");
	});
});
