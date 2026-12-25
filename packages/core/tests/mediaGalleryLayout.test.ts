import { describe, expect, it } from "bun:test";
import { mediaGalleryLayout } from "../src/lib/mediaGalleryLayout.js";

const shape = (n: number) => mediaGalleryLayout(n).map((b) => `${b.kind}:${b.items.length}`);

describe("mediaGalleryLayout", () => {
	it("tiles 1 to 4 items with dedicated layouts", () => {
		expect(shape(1)).toEqual(["single:1"]);
		expect(shape(2)).toEqual(["pair:2"]);
		expect(shape(3)).toEqual(["featuredTrio:3"]);
		expect(shape(4)).toEqual(["quad:4"]);
	});

	it("puts count % 3 leading items above a 3-column grid from 5 items on", () => {
		expect(shape(5)).toEqual(["pair:2", "grid:3"]);
		expect(shape(6)).toEqual(["grid:6"]);
		expect(shape(7)).toEqual(["single:1", "grid:6"]);
		expect(shape(8)).toEqual(["pair:2", "grid:6"]);
		expect(shape(9)).toEqual(["grid:9"]);
		expect(shape(10)).toEqual(["single:1", "grid:9"]);
	});

	it("keeps item order across blocks", () => {
		expect(mediaGalleryLayout(10).flatMap((b) => b.items)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
	});

	it("marks only the leading full-width tile as a mosaic tile", () => {
		expect(mediaGalleryLayout(1)[0]).toMatchObject({ kind: "single", mosaic: false });
		expect(mediaGalleryLayout(7)[0]).toMatchObject({ kind: "single", mosaic: true });
	});

	it("returns no blocks for an empty gallery", () => {
		expect(mediaGalleryLayout(0)).toEqual([]);
	});
});
