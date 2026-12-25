import { renderMessageToPng, closeBrowser } from "@previewcord/png";
import { createPngHandler } from "./pngHandler.js";

const HOSTNAME = "127.0.0.1";
const PORT = 3001;

const server = Bun.serve({
	hostname: HOSTNAME,
	port: PORT,
	fetch: createPngHandler((data) => renderMessageToPng(data)),
});

process.on("SIGINT", async () => {
	await closeBrowser();
	server.stop();
	process.exit(0);
});

console.log(`PNG server running on http://${HOSTNAME}:${PORT}`);
