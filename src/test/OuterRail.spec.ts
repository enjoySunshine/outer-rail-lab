import { describe, expect, it } from "vitest";
import { Curve, Line, Polygon } from "../Op";
import { Group, Pt } from "../Pt";
import {
  BEND,
  CABLE_POINTS,
  INNER_POINTS,
  KEYS,
  OFFSET,
  OUTER_POINTS,
  SPEC,
  buildManifest,
  cableAt,
  deriv,
  innerAt,
  normalOut,
  outerAt,
  readingSheet,
  rungs,
  solveOuterRail,
  stepPoints,
  xPoly,
  yPoly,
} from "../../outer-rail/outer-rail.geom.mjs";

/**
 * outer-rail-lab — the stage brief as an executable geometry contract.
 *
 * The brief fixes one continuous cable (a single cubic Bezier pulled through
 * exactly four points) and an handrail that follows it 0.5 OUTSIDE. These
 * checks go through the library's own unchanged operations for the parts the
 * brief says must not move:
 *   - Curve.bezier: the step-sampled cable shape
 *   - Line.intersectLine2D and Polygon.area: old intersections / area
 * and through the scene module for the new rail placement.
 */

const STEPS = 400;
const TOL = 1e-3; // "误差小于千分之一"

describe("outer-rail-lab cable", () => {
  it("keeps the four pull-bend points in fixed order and the apex at (3,3)", () => {
    expect(BEND).toEqual([
      [0, 0],
      [0, 4],
      [6, 4],
      [6, 0],
    ]);
    expect(cableAt(0)).toEqual([0, 0]);
    expect(cableAt(0.5)).toEqual([3, 3]);
    expect(cableAt(1)).toEqual([6, 0]);
    // the polynomial form the figure annotates is the same cubic
    expect(xPoly(0.5)).toBeCloseTo(3, 12);
    expect(yPoly(0.5)).toBeCloseTo(3, 12);
  });

  it("matches the library's Curve.bezier sample for sample", () => {
    const sampled = Curve.bezier(Group.fromArray(BEND), STEPS);
    expect(sampled).toHaveLength(STEPS + 1);
    for (let i = 0; i <= STEPS; i++) {
      const p = cableAt(i / STEPS);
      expect(sampled[i].x).toBeCloseTo(p[0], 5);
      expect(sampled[i].y).toBeCloseTo(p[1], 5);
    }
  });

  it("keeps the step-sampled cable and the bend polygon area unchanged", () => {
    const steps = stepPoints(12);
    expect(steps).toHaveLength(13);
    expect(Math.max(...steps.map((p) => p[1]))).toBeCloseTo(3, 12);
    expect(Polygon.area(Group.fromArray(BEND))).toBeCloseTo(24, 10);
    // old straight-line intersection pins still hold on the sampled cable
    const sampled = Curve.bezier(Group.fromArray(BEND), 2000);
    const hits: number[] = [];
    for (let i = 0; i < sampled.length - 1; i++) {
      const hit = Line.intersectLine2D(
        [sampled[i], sampled[i + 1]],
        Group.fromArray([
          [0, 3],
          [6, 3],
        ]),
      );
      if (hit) hits.push(hit.x);
    }
    // the cable is tangent to y=3 at the apex, so both neighbouring sampled
    // segments touch it; they report the same crossing point
    expect(new Set(hits.map((x) => x.toFixed(5))).size).toBe(1);
    expect(hits[0]).toBeCloseTo(3, 5);
  });
});

describe("outer-rail-lab outer rail", () => {
  it("puts the three install points where the brief says, four decimals", () => {
    expect(OUTER_POINTS).toHaveLength(3);
    for (let i = 0; i < 3; i++) {
      const got = OUTER_POINTS[i];
      const want = SPEC.outer[i];
      expect(Math.abs(got[0] - want[0])).toBeLessThan(TOL);
      expect(Math.abs(got[1] - want[1])).toBeLessThan(TOL);
      expect(got[0].toFixed(4)).toBe(want[0].toFixed(4));
      expect(got[1].toFixed(4)).toBe(want[1].toFixed(4));
    }
    expect(OUTER_POINTS[0]).toEqual([-0.5, 0]);
    expect(OUTER_POINTS[1]).toEqual([3, 3.5]);
    expect(OUTER_POINTS[2]).toEqual([6.5, 0]);
  });

  it("holds the 0.5 distance and the outer / inner split at every key", () => {
    for (let i = 0; i < 3; i++) {
      const cable = CABLE_POINTS[i];
      expect(
        Line.magnitude(new Group(new Pt(cable), new Pt(OUTER_POINTS[i]))),
      ).toBeCloseTo(OFFSET, 12);
      expect(
        Line.magnitude(new Group(new Pt(cable), new Pt(INNER_POINTS[i]))),
      ).toBeCloseTo(OFFSET, 12);
      // outer stands away from the stage centre, inner faces it
      expect(
        (OUTER_POINTS[i][0] - cable[0]) * (cable[0] - 3) +
          (OUTER_POINTS[i][1] - cable[1]) * (cable[1] - 0),
      ).toBeGreaterThan(0);
      expect(
        (INNER_POINTS[i][0] - cable[0]) * (cable[0] - 3) +
          (INNER_POINTS[i][1] - cable[1]) * (cable[1] - 0),
      ).toBeLessThan(0);
    }
    expect(INNER_POINTS).toEqual([
      [0.5, 0],
      [3, 2.5],
      [5.5, 0],
    ]);
  });

  it("follows the cable at 0.5 outside for every t, not just the three keys", () => {
    // the curvature radius stays far above 0.5, so the offset never folds
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      const p = cableAt(t);
      const q = outerAt(t);
      expect(Math.hypot(q[0] - p[0], q[1] - p[1])).toBeCloseTo(OFFSET, 12);
      const [nx, ny] = normalOut(t);
      const d = deriv(t);
      expect(nx * d[0] + ny * d[1]).toBeCloseTo(0, 12);
      expect(q[0]).toBeGreaterThanOrEqual(-0.5 - 1e-12);
      expect(q[0]).toBeLessThanOrEqual(6.5 + 1e-12);
      expect(q[1]).toBeGreaterThanOrEqual(0 - 1e-12);
      expect(q[1]).toBeLessThanOrEqual(3.5 + 1e-12);
    }
  });

  it("keeps the inner reference 0.5 toward the stage centre", () => {
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      const p = cableAt(t);
      const q = innerAt(t);
      expect(Math.hypot(q[0] - p[0], q[1] - p[1])).toBeCloseTo(OFFSET, 12);
      const o = outerAt(t);
      expect(q[0]).toBeCloseTo(2 * p[0] - o[0], 12);
      expect(q[1]).toBeCloseTo(2 * p[1] - o[1], 12);
    }
  });
});

describe("outer-rail-lab rungs", () => {
  it("makes three equal straight sticks, horizontal-vertical-horizontal", () => {
    const rs = rungs();
    expect(rs).toHaveLength(3);
    for (const r of rs) expect(r.length).toBeCloseTo(OFFSET, 12);
    expect(rs[0].angleDeg).toBeCloseTo(180, 9);
    expect(rs[1].angleDeg).toBeCloseTo(90, 9);
    expect(rs[2].angleDeg).toBeCloseTo(0, 9);
    for (const r of rs) {
      // foot really is on the cable, hand really is on the rail
      expect(r.foot).toEqual(cableAt(r.t));
      expect(r.hand).toEqual(outerAt(r.t));
      // none of them leans toward the stage centre
      expect(
        (r.hand[0] - r.foot[0]) * (3 - r.foot[0]) +
          (r.hand[1] - r.foot[1]) * (0 - r.foot[1]),
      ).toBeLessThan(0);
    }
  });
});

describe("outer-rail-lab solved record", () => {
  it("passes every check the generator reports", () => {
    const solution = solveOuterRail();
    expect(solution.checks.every((c) => c.ok)).toBe(true);
    expect(solution.checks).toHaveLength(34);
    expect(solution.cableFoot).toEqual([3, 3]);
    expect(solution.area).toBeCloseTo(24, 12);
  });

  it("writes the installation points in four decimals and the distance 0.5000", () => {
    const manifest = buildManifest() as any;
    expect(manifest.outerRail.map((r: any) => [r.x4, r.y4])).toEqual([
      ["-0.5000", "0.0000"],
      ["3.0000", "3.5000"],
      ["6.5000", "0.0000"],
    ]);
    for (const r of manifest.outerRail) expect(r.distance4).toBe("0.5000");
    // the inner points are kept for comparison only, never installed
    expect(manifest.innerReference.map((r: any) => [r.x4, r.y4])).toEqual([
      ["0.5000", "0.0000"],
      ["3.0000", "2.5000"],
      ["5.5000", "0.0000"],
    ]);
    expect(KEYS).toEqual([0, 0.5, 1]);
    const sheet = readingSheet();
    expect(sheet).toContain("(-0.5000, 0.0000)");
    expect(sheet).toContain("(3.0000, 3.5000)");
    expect(sheet).toContain("(6.5000, 0.0000)");
    expect(sheet).toContain("0.5000");
  });
});
