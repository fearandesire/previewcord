/* eslint-disable no-console -- experiment output is printed on purpose */
import { writeFileSync, readFileSync } from "node:fs";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { element, t0 } from "./common.tsx";
const font = readFileSync(process.env.FONT!);
const svg = await satori(element as never, {
	width: 533,
	fonts: [{ name: "Noto Sans", data: font, weight: 400, style: "normal" }],
});
const png = new Resvg(svg, { fitTo: { mode: "zoom", value: 2 } }).render().asPng();
writeFileSync("out.png", png);
console.log(
	JSON.stringify({
		backend: "satori",
		renderMs: Math.round(performance.now() - t0),
		bytes: png.length,
	}),
);
