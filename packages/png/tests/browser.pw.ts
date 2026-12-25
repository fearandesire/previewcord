import { test, expect } from "@playwright/test";
import { closeBrowser, findSystemBrowser, renderMessageToPng } from "../src/index.js";

test.afterEach(async () => {
	delete process.env.PREVIEWCORD_CHROME;
	await closeBrowser();
});

test("PREVIEWCORD_CHROME wins over every other browser", async () => {
	process.env.PREVIEWCORD_CHROME = "/nonexistent/chrome";
	expect(findSystemBrowser()).toBe("/nonexistent/chrome");
	await expect(renderMessageToPng({ content: "hi" })).rejects.toThrow(/nonexistent\/chrome/);
});
