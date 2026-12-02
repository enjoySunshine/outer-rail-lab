#!/usr/bin/env node
/**
 * Rasterize outer-rail.svg -> outer-rail.png (2x, 2360 px wide).
 *
 * Prefers @resvg/resvg-js (installed anywhere resolvable, including the
 * isolated tool prefix at /tmp/resvg-tool). Falls back to ImageMagick `convert`.
 *
 * Run:  node outer-rail/render-png.mjs
 */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SVG = join(HERE, "outer-rail.svg");
const PNG = join(HERE, "outer-rail.png");
const WIDTH = 2360;

const require = createRequire(import.meta.url);

let Resvg = null;
for (const spec of [
  "@resvg/resvg-js",
  "/tmp/resvg-tool/node_modules/@resvg/resvg-js",
]) {
  try {
    ({ Resvg } = require(spec));
    if (Resvg) break;
  } catch {
    /* try next */
  }
}

if (Resvg) {
  const svg = readFileSync(SVG, "utf8");
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: WIDTH },
    background: "white",
  });
  const png = resvg.render().asPng();
  writeFileSync(PNG, png);
  console.log(`wrote ${PNG} (${png.length} bytes, width ${WIDTH}) via resvg`);
} else {
  execFileSync(
    "convert",
    ["-density", "192", "-background", "white", "-flatten", SVG, PNG],
    { stdio: "inherit" },
  );
  console.log(`wrote ${PNG} via ImageMagick`);
}
