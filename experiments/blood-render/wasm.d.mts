export function loadRenderer(path?: URL | string): {
	module: WebAssembly.Module;
	render(html: string): Uint8Array;
	renderOr(
		html: string,
		fallback: (html: string, reason: string) => Promise<Uint8Array>,
	): Promise<Uint8Array>;
};
