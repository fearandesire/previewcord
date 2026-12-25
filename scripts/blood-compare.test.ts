import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { diffPngs } from "../packages/fidelity/src/diff.js";
import { compareImages, readPngInput, summarizeTimes } from "./blood-compare.js";

function solid(width: number, height: number, rgb: [number, number, number]): Buffer {
	const png = new PNG({ width, height });
	for (let i = 0; i < width * height; i++) png.data.set([...rgb, 255], i * 4);
	return PNG.sync.write(png);
}

describe("compareImages", () => {
	test("identical images match completely", () => {
		const image = solid(12, 8, [49, 51, 56]);
		const result = compareImages(image, image);
		expect(result.metrics.matchPct).toBe(100);
		expect(result.metrics.mae).toBe(0);
		expect(result.metrics.diffPixels).toBe(0);
		expect(result.metrics.width).toBe(12);
		expect(result.metrics.height).toBe(8);
		const side = PNG.sync.read(result.sideBySidePng);
		expect(side.width).toBe(12 + 8 + 12);
		expect(side.height).toBe(8);
	});

	test("reports pixelmatch mismatch and channel MAE", () => {
		const chromium = solid(20, 20, [0, 0, 0]);
		const blood = PNG.sync.read(solid(20, 20, [0, 0, 0]));
		for (let y = 0; y < 10; y++)
			for (let x = 0; x < 10; x++) blood.data.set([255, 255, 255, 255], (y * 20 + x) * 4);
		const bloodPng = PNG.sync.write(blood);
		const result = compareImages(chromium, bloodPng);
		const fidelity = diffPngs(bloodPng, chromium);
		expect(result.metrics.diffPixels).toBe(fidelity.diffPixels);
		expect(result.metrics.matchPct).toBeCloseTo((1 - fidelity.mismatch) * 100);
		expect(result.metrics.mae).toBeCloseTo(63.75);
	});

	test("fails on a size difference unless padding is allowed", () => {
		const chromium = solid(10, 12, [0, 0, 0]);
		const blood = solid(10, 10, [0, 0, 0]);
		expect(() => compareImages(chromium, blood)).toThrow(/differ in size/);
		const padded = compareImages(chromium, blood, { pad: true });
		expect(padded.metrics.padded).toBe(true);
		expect(padded.metrics.width).toBe(10);
		expect(padded.metrics.height).toBe(12);
		expect(padded.metrics.diffPixels).toBe(diffPngs(blood, chromium).diffPixels);
		expect(padded.metrics.mae).toBeCloseTo((20 * (255 + 0 + 255)) / (120 * 3));
	});
});

test("readPngInput fails clearly when a PNG is missing", async () => {
	const dir = await mkdtemp(join(tmpdir(), "blood-compare-test-"));
	try {
		await expect(readPngInput(join(dir, "missing.png"), "chromium")).rejects.toThrow(
			/chromium PNG not found/,
		);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("summarizeTimes reports median, p90 and worst", () => {
	const stats = summarizeTimes([50, 10, 30, 40, 20]);
	expect(stats.medianMs).toBe(30);
	expect(stats.p90Ms).toBe(50);
	expect(stats.worstMs).toBe(50);
	const ten = summarizeTimes([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
	expect(ten.medianMs).toBeCloseTo(5.5);
	expect(ten.p90Ms).toBe(9);
	expect(ten.worstMs).toBe(10);
});
