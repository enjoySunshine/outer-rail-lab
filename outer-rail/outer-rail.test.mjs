// outer-rail.test.mjs —— 外扶手放样的零依赖不变量测试。
// 运行：node --test outer-rail/outer-rail.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BEND,
  CABLE_POINTS,
  INNER_POINTS,
  OFFSET,
  OUTER_POINTS,
  SPEC,
  buildManifest,
  cableAt,
  deriv,
  fmt4,
  innerAt,
  normalOut,
  outerAt,
  polygonArea,
  readingSheet,
  rungs,
  solveOuterRail,
  stepPoints,
} from "./outer-rail.geom.mjs";

const EPS = 1e-3; // 题面要求：与四位小数常数误差小于千分之一

test("四个拉弯点顺序固定，拱顶 (3,3)，线头贴 (0,0)/(6,0)", () => {
  assert.deepEqual(BEND, [
    [0, 0],
    [0, 4],
    [6, 4],
    [6, 0],
  ]);
  assert.deepEqual(cableAt(0), [0, 0]);
  assert.deepEqual(cableAt(0.5), [3, 3]);
  assert.deepEqual(cableAt(1), [6, 0]);
});

test("三个安装点与题面四位小数对得上，误差 < 0.001", () => {
  for (let i = 0; i < 3; i++) {
    const got = OUTER_POINTS[i];
    const want = SPEC.outer[i];
    assert.ok(Math.abs(got[0] - want[0]) < EPS, `rail ${i} x`);
    assert.ok(Math.abs(got[1] - want[1]) < EPS, `rail ${i} y`);
    assert.equal(fmt4(got[0]), fmt4(want[0]));
    assert.equal(fmt4(got[1]), fmt4(want[1]));
  }
  assert.deepEqual(OUTER_POINTS, [
    [-0.5, 0],
    [3, 3.5],
    [6.5, 0],
  ]);
});

test("每处离索 0.5；外侧、内侧分居两侧", () => {
  for (let i = 0; i < 3; i++) {
    const c = CABLE_POINTS[i];
    const dOut = Math.hypot(
      OUTER_POINTS[i][0] - c[0],
      OUTER_POINTS[i][1] - c[1],
    );
    const dIn = Math.hypot(
      INNER_POINTS[i][0] - c[0],
      INNER_POINTS[i][1] - c[1],
    );
    assert.equal(fmt4(dOut), "0.5000");
    assert.equal(fmt4(dIn), "0.5000");
    assert.ok(dOut - OFFSET < 1e-12 && OFFSET - dOut < 1e-12);
    const dotOut =
      (OUTER_POINTS[i][0] - c[0]) * (c[0] - 3) +
      (OUTER_POINTS[i][1] - c[1]) * (c[1] - 0);
    const dotIn =
      (INNER_POINTS[i][0] - c[0]) * (c[0] - 3) +
      (INNER_POINTS[i][1] - c[1]) * (c[1] - 0);
    assert.ok(dotOut > 0, `rail ${i} is outer`);
    assert.ok(dotIn < 0, `inner ${i} faces the stage centre`);
  }
  assert.deepEqual(INNER_POINTS, [
    [0.5, 0],
    [3, 2.5],
    [5.5, 0],
  ]);
});

test("扶手全程都在外侧 0.5，法线垂直于索", () => {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i <= 400; i++) {
    const t = i / 400;
    const p = cableAt(t);
    const q = outerAt(t);
    assert.ok(Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - OFFSET) < 1e-12);
    const [nx, ny] = normalOut(t);
    const [dx, dy] = deriv(t);
    assert.ok(Math.abs(nx * dx + ny * dy) < 1e-12);
    minY = Math.min(minY, q[1]);
    maxY = Math.max(maxY, q[1]);
    assert.ok(q[0] >= -0.5 - 1e-12 && q[0] <= 6.5 + 1e-12);
  }
  // the rail never dips below the cable heads and never rises past the crown
  assert.ok(Math.abs(minY) < 1e-12);
  assert.ok(Math.abs(maxY - 3.5) < 1e-12);
  // and every inner sample is the same 0.5, only on the other side
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const p = cableAt(t);
    const q = innerAt(t);
    assert.ok(Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) - OFFSET) < 1e-12);
  }
});

test("短棍三根等长、朝外、不弯；起点横、拱顶竖、终点横", () => {
  const rs = rungs();
  assert.equal(rs.length, 3);
  for (const r of rs) {
    assert.equal(fmt4(r.length), "0.5000");
    assert.ok(Math.abs(r.length - OFFSET) < 1e-12);
    assert.deepEqual(r.foot, cableAt(r.t));
    assert.deepEqual(r.hand, outerAt(r.t));
    const dot =
      (r.hand[0] - r.foot[0]) * (3 - r.foot[0]) +
      (r.hand[1] - r.foot[1]) * (0 - r.foot[1]);
    assert.ok(dot < 0, `rung ${r.t} does not point at the centre`);
  }
  assert.ok(Math.abs(Math.abs(rs[0].angleDeg) - 180) < 1e-9);
  assert.ok(Math.abs(rs[1].angleDeg - 90) < 1e-9);
  assert.ok(Math.abs(rs[2].angleDeg) < 1e-9);
});

test("夜场视线：两端探出，中间比拱顶高，内侧中点在拱顶下", () => {
  assert.deepEqual(OUTER_POINTS[0], [-0.5, 0]);
  assert.deepEqual(OUTER_POINTS[2], [6.5, 0]);
  assert.ok(Math.abs(OUTER_POINTS[1][1] - CABLE_POINTS[1][1] - OFFSET) < 1e-12);
  assert.ok(INNER_POINTS[1][1] < CABLE_POINTS[1][1]);
});

test("旧形状不动：步数采样、拉弯点多边形面积", () => {
  const steps = stepPoints(12);
  assert.equal(steps.length, 13);
  assert.deepEqual(steps[0], [0, 0]);
  assert.deepEqual(steps[12], [6, 0]);
  assert.ok(Math.abs(Math.max(...steps.map((p) => p[1])) - 3) < 1e-12);
  assert.ok(Math.abs(polygonArea(BEND) - 24) < 1e-12);
});

test("求解记录：34 项全部通过，快照四位小数正确", () => {
  const s = solveOuterRail();
  assert.equal(s.checks.length, 34);
  assert.ok(s.checks.every((c) => c.ok));
  const m = buildManifest();
  assert.deepEqual(
    m.outerRail.map((r) => [r.x4, r.y4]),
    [
      ["-0.5000", "0.0000"],
      ["3.0000", "3.5000"],
      ["6.5000", "0.0000"],
    ],
  );
  assert.ok(m.outerRail.every((r) => r.distance4 === "0.5000"));
  assert.deepEqual(
    m.innerReference.map((r) => [r.x4, r.y4]),
    [
      ["0.5000", "0.0000"],
      ["3.0000", "2.5000"],
      ["5.5000", "0.0000"],
    ],
  );
  const sheet = readingSheet();
  assert.ok(sheet.includes("(-0.5000, 0.0000)"));
  assert.ok(sheet.includes("(3.0000, 3.5000)"));
  assert.ok(sheet.includes("(6.5000, 0.0000)"));
});
