/* eslint-disable no-console -- experiment output is printed on purpose */
import { writeFileSync } from "node:fs";
import { Renderer } from "@takumi-rs/core";
import { markup, t0 } from "./common.tsx";
const r = new Renderer();
const png = await r.render(markup, {
	width: 1066,
	devicePixelRatio: 2,
	format: "png",
	css: ["*{box-sizing:border-box;margin:0;padding:0}"],
} as never);
writeFileSync("out.png", Buffer.from(png));
console.log(
	JSON.stringify({
		backend: "takumi",
		renderMs: Math.round(performance.now() - t0),
		bytes: png.byteLength,
	}),
);
