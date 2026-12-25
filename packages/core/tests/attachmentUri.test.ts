import { describe, expect, it } from "bun:test";
import { resolveAttachmentUri } from "../src/lib/attachmentUri.js";

describe("resolveAttachmentUri", () => {
	it("resolves attachment:// to a matching DraftFile and leaves other URLs alone", () => {
		const files = [{ name: "banner.png", url: "https://cdn.example.com/banner.png" }];
		expect(resolveAttachmentUri("attachment://banner.png", files)).toBe(
			"https://cdn.example.com/banner.png",
		);
		expect(resolveAttachmentUri("https://example.com/img.png", files)).toBe(
			"https://example.com/img.png",
		);
		expect(resolveAttachmentUri("attachment://missing.png", [])).toBeUndefined();
	});
});
