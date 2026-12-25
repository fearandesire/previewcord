import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

export interface DiffResult {
	/** Share of pixels that differ, 0..1, over the union of both image areas. */
	mismatch: number;
	diffPixels: number;
	width: number;
	height: number;
	/** Size of the render minus size of the reference, in device pixels. */
	sizeDelta: { width: number; height: number };
	/** Red-on-grey visualization of the differing pixels. */
	diffPng: Buffer;
}

/** Per-pixel YIQ color distance pixelmatch tolerates (0..1). 0.1 is pixelmatch's default. */
export const PIXEL_THRESHOLD = 0.1;

function padTo(png: PNG, width: number, height: number, fill: [number, number, number]): Buffer {
	const out = Buffer.alloc(width * height * 4);
	for (let i = 0; i < width * height; i++) out.set([...fill, 255], i * 4);
	for (let y = 0; y < png.height; y++)
		png.data.copy(out, y * width * 4, y * png.width * 4, (y + 1) * png.width * 4);
	return out;
}

/**
 * Compares a render with a reference capture, both anchored top-left. Area that only one
 * image covers counts as mismatched, so a render that is too tall or too narrow scores worse.
 */
export function diffPngs(render: Buffer, reference: Buffer): DiffResult {
	const a = PNG.sync.read(render);
	const b = PNG.sync.read(reference);
	const width = Math.max(a.width, b.width);
	const height = Math.max(a.height, b.height);
	const diff = new PNG({ width, height });
	const diffPixels = pixelmatch(
		padTo(a, width, height, [255, 0, 255]),
		padTo(b, width, height, [0, 255, 0]),
		diff.data,
		width,
		height,
		{ threshold: PIXEL_THRESHOLD, includeAA: false },
	);
	return {
		mismatch: diffPixels / (width * height),
		diffPixels,
		width,
		height,
		sizeDelta: { width: a.width - b.width, height: a.height - b.height },
		diffPng: PNG.sync.write(diff),
	};
}

export function median(values: number[]): number | null {
	if (values.length === 0) return null;
	const sorted = [...values].sort((x, y) => x - y);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2
		? (sorted[mid] ?? null)
		: ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}
