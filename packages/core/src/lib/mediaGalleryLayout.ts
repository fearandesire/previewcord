/**
 * Media gallery tiling, mirroring the Discord client's media mosaic.
 *
 * 1 item fits its aspect ratio, 2 sit side by side, 3 put one large item beside
 * a stacked pair, 4 form a 2x2 grid. From 5 items on, `count % 3` leading items
 * (one full-width tile, or a side-by-side pair) sit above a 3-column grid of
 * square tiles holding the rest.
 */
export type GalleryBlock =
	| { kind: "single"; items: number[]; mosaic: boolean }
	| { kind: "pair"; items: number[] }
	| { kind: "featuredTrio"; items: number[] }
	| { kind: "quad"; items: number[] }
	| { kind: "grid"; items: number[] };

export function mediaGalleryLayout(count: number): GalleryBlock[] {
	const all = Array.from({ length: Math.max(0, count) }, (_, i) => i);
	if (count <= 0) return [];
	if (count === 1) return [{ kind: "single", items: all, mosaic: false }];
	if (count === 2) return [{ kind: "pair", items: all }];
	if (count === 3) return [{ kind: "featuredTrio", items: all }];
	if (count === 4) return [{ kind: "quad", items: all }];
	const lead = count % 3;
	const blocks: GalleryBlock[] = [];
	if (lead === 1) blocks.push({ kind: "single", items: all.slice(0, 1), mosaic: true });
	if (lead === 2) blocks.push({ kind: "pair", items: all.slice(0, 2) });
	blocks.push({ kind: "grid", items: all.slice(lead) });
	return blocks;
}
