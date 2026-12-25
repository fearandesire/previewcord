import { defineConfig } from "@playwright/test";

export default defineConfig({
	testDir: "./tests",
	testMatch: "**/*.pw.ts",
	timeout: 30000,
	use: {
		headless: true,
	},
	reporter: "list",
});
