import { describe, expect, test } from "bun:test";
import { PNG } from "pngjs";
import { diffPngs, median } from "../src/diff.js";

function solid(width: number, height: number, rgb: [number, number, number]): Buffer {
	const png = new PNG({ width, height });
	for (let i = 0; i < width * height; i++) png.data.set([...rgb, 255], i * 4);
	return PNG.sync.write(png);
}

describe("diffPngs", () => {
	test("identical images do not differ", () => {
		const img = solid(40, 20, [49, 51, 56]);
		expect(diffPngs(img, img).mismatch).toBe(0);
	});

	test("a changed region counts its share of the area", () => {
		const ref = PNG.sync.read(solid(10, 10, [0, 0, 0]));
		for (let i = 0; i < 25; i++) ref.data.set([255, 255, 255, 255], i * 4);
		expect(diffPngs(solid(10, 10, [0, 0, 0]), PNG.sync.write(ref)).mismatch).toBe(0.25);
	});

	test("area only one image covers counts as mismatched", () => {
		const result = diffPngs(solid(10, 8, [0, 0, 0]), solid(10, 10, [0, 0, 0]));
		expect(result.mismatch).toBeCloseTo(0.2);
		expect(result.sizeDelta).toEqual({ width: 0, height: -2 });
	});
});

test("median", () => {
	expect(median([])).toBeNull();
	expect(median([0.3, 0.1, 0.2])).toBe(0.2);
	expect(median([0.4, 0.1, 0.2, 0.3])).toBeCloseTo(0.25);
});
