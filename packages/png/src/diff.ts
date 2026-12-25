import { getBrowser, type BrowserOptions } from "./browser.js";

export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface PngDiff {
	/** Share of pixels that differ, 0 (identical) to 1. */
	changed: number;
	/** Boxes around the changed areas of each image, in image pixels. */
	before: Rect[];
	after: Rect[];
}

/**
 * Compare two PNGs. Rows that match from the top and from the bottom are aligned first, so a
 * line added in the middle marks that line and not everything it pushed down.
 */
export async function diffPngs(
	before: Uint8Array,
	after: Uint8Array,
	opts: BrowserOptions = {},
): Promise<PngDiff> {
	if (Buffer.from(before).equals(after)) return { changed: 0, before: [], after: [] };
	const browser = await getBrowser(opts);
	const page = await browser.newPage();
	try {
		return await page.evaluate(
			async ([beforeUrl, afterUrl]) => {
				const TOLERANCE = 2;
				const CELL = 8;
				const JOIN = 3;
				const MAX_BOXES = 12;
				const load = async (url: string) => {
					const image = new Image();
					image.src = url;
					await image.decode();
					const canvas = document.createElement("canvas");
					canvas.width = image.naturalWidth;
					canvas.height = image.naturalHeight;
					const context = canvas.getContext("2d", { willReadFrequently: true })!;
					context.drawImage(image, 0, 0);
					return context.getImageData(0, 0, canvas.width, canvas.height);
				};
				const a = await load(beforeUrl!);
				const b = await load(afterUrl!);
				const width = Math.min(a.width, b.width);
				const same = (x: number, ya: number, yb: number) => {
					const i = (ya * a.width + x) * 4;
					const j = (yb * b.width + x) * 4;
					for (let c = 0; c < 4; c++)
						if (Math.abs(a.data[i + c]! - b.data[j + c]!) > TOLERANCE) return false;
					return true;
				};
				const sameRow = (ya: number, yb: number) => {
					for (let x = 0; x < width; x++) if (!same(x, ya, yb)) return false;
					return true;
				};

				const shorter = Math.min(a.height, b.height);
				let top = 0;
				let bottom = 0;
				if (a.width === b.width) {
					while (top < shorter && sameRow(top, top)) top++;
					while (bottom < shorter - top && sameRow(a.height - 1 - bottom, b.height - 1 - bottom))
						bottom++;
				}

				const overlap = shorter - bottom;
				let count = 0;
				const boxes = (image: ImageData, tally: boolean) => {
					const end = image.height - bottom;
					const cells = new Set<number>();
					const columns = Math.ceil(image.width / CELL);
					for (let y = top; y < end; y++)
						for (let x = 0; x < image.width; x++)
							if (y >= overlap || x >= width || !same(x, y, y)) {
								if (tally) count++;
								cells.add(Math.floor(y / CELL) * columns + Math.floor(x / CELL));
							}
					const found: Rect[] = [];
					while (cells.size > 0) {
						const [first] = cells;
						cells.delete(first!);
						const queue = [first!];
						let [x0, y0, x1, y1] = [Infinity, Infinity, 0, 0];
						for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
							const cx = cell % columns;
							const cy = Math.floor(cell / columns);
							x0 = Math.min(x0, cx);
							x1 = Math.max(x1, cx);
							y0 = Math.min(y0, cy);
							y1 = Math.max(y1, cy);
							for (let dy = -JOIN; dy <= JOIN; dy++)
								for (let dx = -JOIN; dx <= JOIN; dx++) {
									if (cx + dx < 0 || cx + dx >= columns) continue;
									const next = (cy + dy) * columns + cx + dx;
									if (cells.delete(next)) queue.push(next);
								}
						}
						found.push(toRect(x0 * CELL, y0 * CELL, (x1 + 1) * CELL, (y1 + 1) * CELL, image));
					}
					if (found.length <= MAX_BOXES) return found;
					return [
						toRect(
							Math.min(...found.map((r) => r.x)),
							Math.min(...found.map((r) => r.y)),
							Math.max(...found.map((r) => r.x + r.width)),
							Math.max(...found.map((r) => r.y + r.height)),
							image,
						),
					];
				};
				const toRect = (x0: number, y0: number, x1: number, y1: number, image: ImageData) => ({
					x: x0,
					y: y0,
					width: Math.min(x1, image.width) - x0,
					height: Math.min(y1, image.height) - y0,
				});

				const larger = a.width * a.height > b.width * b.height ? a : b;
				const beforeBoxes = boxes(a, larger === a);
				const afterBoxes = boxes(b, larger === b);
				return {
					changed: Math.min(1, count / (larger.width * larger.height)),
					before: beforeBoxes,
					after: afterBoxes,
				};
			},
			[before, after].map((png) => `data:image/png;base64,${Buffer.from(png).toString("base64")}`),
		);
	} finally {
		await page.close();
	}
}
