import { defineConfig } from "tsdown";

export default defineConfig({
	entry: ["src/index.ts"],
	format: "esm",
	outDir: "dist",
	dts: true,
	clean: true,
	hash: false,
	external: ["discord-api-types", /^@previewcord\//],
});
