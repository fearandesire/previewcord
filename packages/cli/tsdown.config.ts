import { defineConfig } from "tsdown";

// One self-contained bundle so `npx previewcord` installs only playwright-core (ADR 0010).
export default defineConfig({
	entry: ["src/index.ts", "src/cli.ts", "src/mcp.ts"],
	format: "esm",
	outDir: "dist",
	platform: "node",
	dts: { resolve: true },
	clean: true,
	hash: false,
	minify: true,
	// The bundled png code reads its Twemoji file from `../assets`, relative to dist.
	copy: [{ from: "../png/assets", to: "assets" }],
	define: { "process.env.NODE_ENV": JSON.stringify("production") },
	external: ["playwright-core"],
	noExternal: [/^@previewcord\//, "react", "react-dom", /^react-dom\//, "tailwind-merge"],
});
