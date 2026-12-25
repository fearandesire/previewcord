import { defineConfig, devices } from "@playwright/test";

// Timestamps render in the test process; pin its zone so baselines match on every machine.
process.env.TZ = "UTC";

export default defineConfig({
	testDir: "./packages/core/tests-visual",
	testMatch: "**/*.visual.ts",
	snapshotDir: "./packages/core/tests-visual/__snapshots__",
	use: {
		...devices["Desktop Chrome"],
		locale: "en-US",
		timezoneId: "UTC",
		deviceScaleFactor: 1,
		serviceWorkers: "block",
		contextOptions: { reducedMotion: "reduce" },
		launchOptions: {
			// Text antialiasing follows the host's fontconfig: some machines paint coloured subpixel
			// fringes, others grey. Force grey so baselines match everywhere.
			args: ["--disable-lcd-text"],
			...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
				? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
				: {}),
		},
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"] },
		},
	],
});
