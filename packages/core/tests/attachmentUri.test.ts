import { describe, expect, it } from "bun:test";
import { resolveAttachmentUri } from "../src/lib/attachmentUri.js";

describe("resolveAttachmentUri", () => {
	it("resolves attachment:// to the matching DraftFile url", () => {
		const files = [{ name: "banner.png", url: "https://cdn.example.com/banner.png" }];
		expect(resolveAttachmentUri("attachment://banner.png", files)).toBe(
			"https://cdn.example.com/banner.png",
		);
	});

	it("returns the original URL if not an attachment:// URI", () => {
		const files = [{ name: "x.png", url: "https://cdn.example.com/x.png" }];
		expect(resolveAttachmentUri("https://example.com/img.png", files)).toBe(
			"https://example.com/img.png",
		);
	});

	it("returns undefined if no matching file found", () => {
		expect(resolveAttachmentUri("attachment://missing.png", [])).toBeUndefined();
	});
});
