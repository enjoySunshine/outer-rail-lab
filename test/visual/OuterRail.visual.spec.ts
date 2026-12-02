import { describe, expect, it } from "vitest";
import { Curve } from "../../src/Op";
import { Group } from "../../src/Pt";
import { matchBaseline, renderImage } from "./_visual";
import {
  BEND,
  INNER_POINTS,
  OUTER_POINTS,
  cableAt,
  outerAt,
  stepPoints,
} from "../../outer-rail/outer-rail.geom.mjs";

/**
 * The outer handrail scene, drawn deterministically.
 *
 * One cubic Bezier bends through (0,0), (0,4), (6,4), (6,0). The handrail runs
 * 0.5 outside it, standing away from the stage centre (3,0). This baseline
 * pins the viewing relationship from the wings: the three solid rail dots all
 * lie outside the curve, the three crosses all lie inside, and the middle
 * solid dot is above the small apex ring.
 */

const SIZE = 360;
const PAD = 22;
// data window: x -0.9...7.0, y -0.9...4.2, y upwards
const X0 = -0.9;
const X1 = 7.0;
const Y0 = -0.9;
const Y1 = 4.2;
const sx = (x: number) => PAD + ((x - X0) / (X1 - X0)) * (SIZE - 2 * PAD);
const sy = (y: number) =>
  SIZE - PAD - ((y - Y0) / (Y1 - Y0)) * (SIZE - 2 * PAD);

const canvas = new Uint8ClampedArray(SIZE * SIZE * 4);

function clear() {
  for (let i = 0; i < canvas.length; i += 4) {
    canvas[i] = 252;
    canvas[i + 1] = 252;
    canvas[i + 2] = 250;
    canvas[i + 3] = 255;
  }
}

function set(x: number, y: number, rgb: number[]) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= SIZE || py >= SIZE) return;
  const i = (py * SIZE + px) * 4;
  canvas[i] = rgb[0];
  canvas[i + 1] = rgb[1];
  canvas[i + 2] = rgb[2];
  canvas[i + 3] = 255;
}

function disc(cx: number, cy: number, r: number, rgb: number[]) {
  const R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy <= r * r) set(cx + dx, cy + dy, rgb);
    }
  }
}

function ring(cx: number, cy: number, r: number, width: number, rgb: number[]) {
  const R = Math.ceil(r + width);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy);
      if (Math.abs(d - r) <= width) set(cx + dx, cy + dy, rgb);
    }
  }
}

function stroke(a: number[], b: number[], width: number, rgb: number[]) {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    disc(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, width, rgb);
  }
}

function cross(
  cx: number,
  cy: number,
  arm: number,
  width: number,
  rgb: number[],
) {
  stroke([cx - arm, cy - arm], [cx + arm, cy + arm], width, rgb);
  stroke([cx - arm, cy + arm], [cx + arm, cy - arm], width, rgb);
}

const INK = [38, 51, 61];
const RAIL = [194, 24, 91];
const INNER = [31, 111, 178];
const RUNG = [184, 134, 11];

describe("Outer rail scene", () => {
  it("pins solid outside, crosses inside, middle solid above the apex ring", () => {
    clear();

    // cable: the library's own sampled curve, step by step
    const curve = Curve.bezier(Group.fromArray(BEND), 60);
    for (let i = 0; i < curve.length - 1; i++) {
      stroke(
        [sx(curve[i].x), sy(curve[i].y)],
        [sx(curve[i + 1].x), sy(curve[i + 1].y)],
        1.2,
        INK,
      );
    }

    // handrail: the outer offset curve
    const rail = [];
    for (let i = 0; i <= 240; i++) rail.push(outerAt(i / 240));
    for (let i = 0; i < rail.length - 1; i++) {
      stroke(
        [sx(rail[i][0]), sy(rail[i][1])],
        [sx(rail[i + 1][0]), sy(rail[i + 1][1])],
        1.4,
        RAIL,
      );
    }

    // three straight rungs, each 0.5 and outward
    for (const t of [0, 0.5, 1]) {
      const foot = cableAt(t);
      const hand = outerAt(t);
      stroke([sx(foot[0]), sy(foot[1])], [sx(hand[0]), sy(hand[1])], 1.2, RUNG);
    }

    // old step samples: quiet small rings, unchanged
    for (const p of stepPoints(12)) {
      ring(sx(p[0]), sy(p[1]), 2, 0.9, [140, 154, 163]);
    }

    // new discs at the four pull-bend points
    for (const p of BEND) ring(sx(p[0]), sy(p[1]), 4, 1, INK);

    // apex ring, sandwiched under the middle solid rail point
    ring(sx(3), sy(3), 5.5, 1.1, INK);

    // inner reference crosses
    for (const p of INNER_POINTS) cross(sx(p[0]), sy(p[1]), 4, 1, INNER);

    // outer install points: solid
    for (const p of OUTER_POINTS) disc(sx(p[0]), sy(p[1]), 3.6, RAIL);

    matchBaseline(
      "outer-rail-scene",
      renderImage(SIZE, SIZE, (x, y) => {
        const i = (y * SIZE + x) * 4;
        return [canvas[i], canvas[i + 1], canvas[i + 2], canvas[i + 3]];
      }),
    );
  });

  it("keeps solid points outside and inner crosses inside, in screen geometry", () => {
    // screen x grows with data x, screen y shrinks as data y grows
    const centre = [sx(3), sy(0)];
    const sideOf = (p: number[], q: number[]) =>
      (q[0] - p[0]) * (p[0] - centre[0]) + (q[1] - p[1]) * (p[1] - centre[1]);

    const rails = OUTER_POINTS.map((p) => [sx(p[0]), sy(p[1])]);
    const inners = INNER_POINTS.map((p) => [sx(p[0]), sy(p[1])]);
    for (let i = 0; i < 3; i++) {
      const cable = [
        sx(cableAt([0, 0.5, 1][i] as number)[0]),
        sy(cableAt([0, 0.5, 1][i] as number)[1]),
      ];
      expect(sideOf(cable, rails[i])).toBeGreaterThan(0);
      expect(sideOf(cable, inners[i])).toBeLessThan(0);
    }

    // middle solid is higher on screen (smaller y) than the apex ring
    expect(sy(OUTER_POINTS[1][1])).toBeLessThan(sy(3));
    // inner middle point is below the apex, so it cannot appear on the rail
    expect(INNER_POINTS[1][1]).toBeLessThan(3);
  });
});
