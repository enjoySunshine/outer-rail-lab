// outer-rail.geom.mjs
// 外扶手放样 —— 单一事实来源（几何 + 图面 + 读数单）。
//
// 吊索是一条三次贝塞尔弯线，四个拉弯点按叙述顺序即贝塞尔的四个控制点：
//   P0 起点 (0, 0)   —— 线头贴地
//   P1 拉点 (0, 4)
//   P2 拉点 (6, 4)
//   P3 终点 (6, 0)   —— 线头贴地
// 相邻两点之间不拉直；最高点是拱顶 (3, 3)。
//
// 扶手跟着索走，处处离索 0.5，并且站在索的外侧（远离台心 (3, 0) 的一侧）。
// 三个安装点因此是起点 (-0.5, 0)、拱顶 (3, 3.5)、终点 (6.5, 0)，
// 到索上对应位置 (0,0) / (3,3) / (6,0) 的距离都是 0.5。
//
// 内侧同样离索 0.5、但朝台心的三个点 (0.5, 0) / (3, 2.5) / (5.5, 0)
// 只留作对照，不拿去安装。

export const BEND = [
  [0, 0], // P0 线头 / 起点
  [0, 4], // P1 拉点
  [6, 4], // P2 拉点
  [6, 0], // P3 线头 / 终点
];

/** 台心：外侧就是远离这个点的一侧。 */
export const CENTER = [3, 0];

/** 扶手到索的距离（半步）。 */
export const OFFSET = 0.5;

/** 三个安装点对应的曲线参数：起点、拱顶、终点。 */
export const KEYS = [0, 0.5, 1];

/** 题面给定的四个小数基数，安装点必须与它们对得上（误差 < 0.001）。 */
export const SPEC = {
  outer: [
    [-0.5, 0],
    [3, 3.5],
    [6.5, 0],
  ],
  inner: [
    [0.5, 0],
    [3, 2.5],
    [5.5, 0],
  ],
  cableAt: [
    [0, 0],
    [3, 3],
    [6, 0],
  ],
  offset: 0.5,
  apex: [3, 3],
  bendArea: 24, // 四个拉弯点围成的矩形 6 x 4
  bendPerimeter: 20,
};

/** 按步数撒在索上的旧采样点；形状保持原样，不参与放样。 */
export const STEP_STEPS = 12;

export const TOL = 1e-3; // “误差小于千分之一”

const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** 三次贝塞尔求值（二维），权重与 pts 的 `Curve.bezier` 相同。 */
export function bezier(t, p = BEND) {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [
    w[0] * p[0][0] + w[1] * p[1][0] + w[2] * p[2][0] + w[3] * p[3][0],
    w[0] * p[0][1] + w[1] * p[1][1] + w[2] * p[2][1] + w[3] * p[3][1],
  ];
}

/** 展开后的多项式（与 bezier 等价）：
 *    x(t) = 6t²(3 − 2t) = 18t² − 12t³
 *    y(t) = 12t(1 − t)  = 12t − 12t²
 */
export const xPoly = (t) => 18 * t * t - 12 * t * t * t;
export const yPoly = (t) => 12 * t - 12 * t * t;

/** 一阶导数：x′ = 36t − 36t²，y′ = 12 − 24t。 */
export function deriv(t) {
  const u = 1 - t;
  const a = 3 * u * u;
  const b = 6 * u * t;
  const c = 3 * t * t;
  return [
    a * (BEND[1][0] - BEND[0][0]) +
      b * (BEND[2][0] - BEND[1][0]) +
      c * (BEND[3][0] - BEND[2][0]),
    a * (BEND[1][1] - BEND[0][1]) +
      b * (BEND[2][1] - BEND[1][1]) +
      c * (BEND[3][1] - BEND[2][1]),
  ];
}

/**
 * 朝外的单位法线：右手法线若不背离台心就翻过来。
 * 对这条索，索上每一点都满足“塔顶高于台心”，所以外法线处处指向远离 (3,0)。
 */
export function normalOut(t) {
  const [dx, dy] = deriv(clamp01(t));
  const len = Math.hypot(dx, dy);
  if (!(len > 0)) return [0, 1];
  let nx = -dy / len;
  let ny = dx / len;
  const p = bezier(clamp01(t));
  if (nx * (p[0] - CENTER[0]) + ny * (p[1] - CENTER[1]) < 0) {
    nx = -nx;
    ny = -ny;
  }
  return [nx, ny];
}

/** 索上一点。 */
export const cableAt = (t) => bezier(clamp01(t));

/** 外侧扶手点：索上点 + 0.5 × 外法线。 */
export function outerAt(t) {
  const tt = clamp01(t);
  const p = bezier(tt);
  const [nx, ny] = normalOut(tt);
  return [p[0] + OFFSET * nx, p[1] + OFFSET * ny];
}

/** 内侧对照点：索上点 − 0.5 × 外法线（朝台心）。 */
export function innerAt(t) {
  const tt = clamp01(t);
  const p = bezier(tt);
  const [nx, ny] = normalOut(tt);
  return [p[0] - OFFSET * nx, p[1] - OFFSET * ny];
}

/** 外侧三个安装点（按 起点 / 拱顶 / 终点 顺序）。 */
export const OUTER_POINTS = KEYS.map(outerAt);

/** 内侧三个对照点（同序，只作对照）。 */
export const INNER_POINTS = KEYS.map(innerAt);

/** 索上对应的三个点。 */
export const CABLE_POINTS = KEYS.map(cableAt);

/** 短棍：一头抵住索，另一头落在扶手；三根都同样长、都朝外、都不弯。 */
export function rungs() {
  return KEYS.map((t) => {
    const foot = cableAt(t);
    const hand = outerAt(t);
    const v = [hand[0] - foot[0], hand[1] - foot[1]];
    return {
      t,
      foot,
      hand,
      length: Math.hypot(v[0], v[1]),
      angleDeg: (Math.atan2(v[1], v[0]) * 180) / Math.PI, // 0 = 横着，90 = 竖直
    };
  });
}

/** 旧采样点：等参数步长撒在索上。 */
export function stepPoints(steps = STEP_STEPS) {
  const out = [];
  for (let i = 0; i <= steps; i++) out.push(bezier(i / steps));
  return out;
}

/** 鞋带公式面积（四个拉弯点围成的多边形，保持原样）。 */
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/** 两段直线求交（与 pts `Line.intersectLine2D` 同一公式），不在段内返回 undefined。 */
export function segmentIntersect(a, b, c, d) {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const rxs = rx * sy - ry * sx;
  if (Math.abs(rxs) < 1e-15) return undefined;
  const qpx = c[0] - a[0];
  const qpy = c[1] - a[1];
  const t = (qpx * sy - qpy * sx) / rxs;
  const u = (qpx * ry - qpy * rx) / rxs;
  if (t < -1e-12 || t > 1 + 1e-12 || u < -1e-12 || u > 1 + 1e-12)
    return undefined;
  return [a[0] + t * rx, a[1] + t * ry];
}

export const fmt4 = (v) => v.toFixed(4);

const pair4 = (p) => `(${fmt4(p[0])}, ${fmt4(p[1])})`;

/**
 * 求整套放样：安装点、对照点、短棍、读数与核对项。
 * 任何一项偏离题面基数都会记进 checks，脚本据此以非零状态退出。
 */
export function solveOuterRail() {
  const outer = OUTER_POINTS;
  const inner = INNER_POINTS;
  const cable = CABLE_POINTS;
  const rs = rungs();

  const checks = [];
  const check = (name, ok, detail) => {
    checks.push({ name, ok: Boolean(ok), detail });
  };

  // 1) 四个拉弯点、拱顶、线头
  check(
    "bend points keep the fixed order",
    JSON.stringify(BEND) ===
      JSON.stringify([
        [0, 0],
        [0, 4],
        [6, 4],
        [6, 0],
      ]),
    BEND,
  );
  check(
    "apex lands on (3, 3)",
    Math.hypot(cable[1][0] - 3, cable[1][1] - 3) < 1e-12,
    cable[1],
  );
  check(
    "cable heads stay at (0, 0) and (6, 0)",
    Math.hypot(cable[0][0], cable[0][1]) < 1e-12 &&
      Math.hypot(cable[2][0] - 6, cable[2][1]) < 1e-12,
    [cable[0], cable[2]],
  );

  // 2) 三个安装点与题面四位小数对得上，误差 < 0.001
  const names = ["start rail", "crown rail", "end rail"];
  for (let i = 0; i < 3; i++) {
    check(
      `${names[i]} within 0.001 of (${SPEC.outer[i].join(", ")})`,
      Math.hypot(
        outer[i][0] - SPEC.outer[i][0],
        outer[i][1] - SPEC.outer[i][1],
      ) < TOL,
      { got: outer[i], spec: SPEC.outer[i] },
    );
    // 写成四位小数，和 -0.5、3.5、6.5 对得上
    const roundOk =
      fmt4(outer[i][0]) === fmt4(SPEC.outer[i][0]) &&
      fmt4(outer[i][1]) === fmt4(SPEC.outer[i][1]);
    check(`${names[i]} rounds to the brief's four decimals`, roundOk, {
      got: [fmt4(outer[i][0]), fmt4(outer[i][1])],
      want: [fmt4(SPEC.outer[i][0]), fmt4(SPEC.outer[i][1])],
    });
  }

  // 3) 每处离索 0.5
  for (let i = 0; i < 3; i++) {
    check(
      `${names[i]} is 0.5 from the cable`,
      Math.abs(
        Math.hypot(outer[i][0] - cable[i][0], outer[i][1] - cable[i][1]) -
          OFFSET,
      ) < 1e-12,
      Math.hypot(outer[i][0] - cable[i][0], outer[i][1] - cable[i][1]),
    );
    check(
      `inner reference ${i} is also 0.5 from the cable`,
      Math.abs(
        Math.hypot(inner[i][0] - cable[i][0], inner[i][1] - cable[i][1]) -
          OFFSET,
      ) < 1e-12,
      Math.hypot(inner[i][0] - cable[i][0], inner[i][1] - cable[i][1]),
    );
  }

  // 4) 外侧在一侧、内侧在另一侧：看与台心的关系
  for (let i = 0; i < 3; i++) {
    const dotOut =
      (outer[i][0] - cable[i][0]) * (cable[i][0] - CENTER[0]) +
      (outer[i][1] - cable[i][1]) * (cable[i][1] - CENTER[1]);
    const dotIn =
      (inner[i][0] - cable[i][0]) * (cable[i][0] - CENTER[0]) +
      (inner[i][1] - cable[i][1]) * (cable[i][1] - CENTER[1]);
    check(`${names[i]} stands on the outer side`, dotOut > 0, dotOut);
    check(`inner reference ${i} faces the stage center`, dotIn < 0, dotIn);
  }

  // 5) 短棍：三根一样长、都不朝台心、都不弯（端点直的，无中间弯）
  for (const r of rs) {
    check(
      `rung at t=${r.t} is 0.5 long`,
      Math.abs(r.length - OFFSET) < 1e-12,
      r.length,
    );
    const toCenter = [CENTER[0] - r.foot[0], CENTER[1] - r.foot[1]];
    const dot =
      (r.hand[0] - r.foot[0]) * toCenter[0] +
      (r.hand[1] - r.foot[1]) * toCenter[1];
    check(`rung at t=${r.t} does not point at the stage center`, dot < 0, dot);
  }
  check(
    "three rungs are equal length",
    Math.abs(rs[0].length - rs[1].length) < 1e-12 &&
      Math.abs(rs[1].length - rs[2].length) < 1e-12,
    rs.map((r) => r.length),
  );
  check(
    "rung orientation: horizontal at start, vertical at crown, horizontal at end",
    Math.abs(Math.abs(rs[0].angleDeg) - 180) < 1e-9 &&
      Math.abs(rs[1].angleDeg - 90) < 1e-9 &&
      Math.abs(rs[2].angleDeg) < 1e-9,
    rs.map((r) => r.angleDeg),
  );

  // 6) 夜场从台口看：两端探出、中间更高、内侧藏在下边
  check(
    "rail runs past the cable heads, x from -0.5 to 6.5",
    OUTER_POINTS[0][0] === -0.5 &&
      OUTER_POINTS[2][0] === 6.5 &&
      OUTER_POINTS[0][1] === 0 &&
      OUTER_POINTS[2][1] === 0,
    [OUTER_POINTS[0], OUTER_POINTS[2]],
  );
  check(
    "middle rail sits 0.5 above the crown",
    Math.abs(outer[1][1] - cable[1][1] - OFFSET) < 1e-12,
    outer[1][1] - cable[1][1],
  );
  check(
    "inner middle point hides below the crown",
    inner[1][1] < cable[1][1],
    inner[1][1],
  );

  // 7) 旧形状不动：按步数采样的索、拉弯点多边形面积
  const steps = stepPoints(STEP_STEPS);
  check(
    "step-sampled cable keeps its shape",
    steps.length === STEP_STEPS + 1 &&
      Math.hypot(steps[0][0], steps[0][1]) < 1e-12 &&
      Math.hypot(steps[STEP_STEPS][0] - 6, steps[STEP_STEPS][1]) < 1e-12 &&
      Math.abs(Math.max(...steps.map((p) => p[1])) - 3) < 1e-12,
    steps.length,
  );
  const area = polygonArea(BEND);
  check(
    "bend-point polygon area stays 24",
    Math.abs(area - SPEC.bendArea) < 1e-12,
    area,
  );

  return {
    bend: BEND,
    cablePoints: cable,
    cableFoot: cable[1],
    outer,
    inner,
    rungs: rs,
    stepPoints: steps,
    area,
    checks,
    rounded: {
      outer: outer.map((p) => [fmt4(p[0]), fmt4(p[1])]),
      inner: inner.map((p) => [fmt4(p[0]), fmt4(p[1])]),
      cable: cable.map((p) => [fmt4(p[0]), fmt4(p[1])]),
      distances: cable.map((p, i) =>
        fmt4(Math.hypot(outer[i][0] - p[0], outer[i][1] - p[1])),
      ),
    },
  };
}

/** 机器可读快照。 */
export function buildManifest() {
  const s = solveOuterRail();
  return {
    title: "outer-rail-lab",
    model: "cubic-bezier",
    bendPoints: s.bend,
    center: CENTER,
    offset: OFFSET,
    curve: {
      polynomial: {
        x: "18t^2 - 12t^3",
        y: "12t - 12t^2",
      },
      apex: { x: s.cableFoot[0], y: s.cableFoot[1] },
    },
    outerRail: s.outer.map((p, i) => ({
      at: { x: p[0], y: p[1] },
      x4: fmt4(p[0]),
      y4: fmt4(p[1]),
      cable: { x: s.cablePoints[i][0], y: s.cablePoints[i][1] },
      distance: Math.hypot(
        p[0] - s.cablePoints[i][0],
        p[1] - s.cablePoints[i][1],
      ),
      distance4: fmt4(OFFSET),
    })),
    innerReference: s.inner.map((p, i) => ({
      at: { x: p[0], y: p[1] },
      x4: fmt4(p[0]),
      y4: fmt4(p[1]),
      cable: { x: s.cablePoints[i][0], y: s.cablePoints[i][1] },
      distance: Math.hypot(
        p[0] - s.cablePoints[i][0],
        p[1] - s.cablePoints[i][1],
      ),
    })),
    rungs: s.rungs.map((r) => ({
      foot: { x: r.foot[0], y: r.foot[1] },
      hand: { x: r.hand[0], y: r.hand[1] },
      length: r.length,
      length4: fmt4(r.length),
      angleDeg: r.angleDeg,
    })),
    stepPoints: s.stepPoints.map((p, i) => ({
      i,
      t: i / STEP_STEPS,
      x: p[0],
      y: p[1],
    })),
    bendPolygonArea: s.area,
    bendPolygonPerimeter: SPEC.bendPerimeter,
    checks: s.checks,
  };
}

/** 读数单：每个安装点一行，四位数与距离。 */
export function readingSheet() {
  const s = solveOuterRail();
  const lines = [];
  lines.push("外扶手放样读数（四位数；距离均为 0.5000，误差小于千分之一）");
  const labels = ["起点扶手", "拱顶扶手", "终点扶手"];
  for (let i = 0; i < 3; i++) {
    lines.push(
      `${labels[i]}：${pair4(s.outer[i])} ｜ 索上对应 ${pair4(s.cablePoints[i])} ｜ 距离 ${fmt4(
        Math.hypot(
          s.outer[i][0] - s.cablePoints[i][0],
          s.outer[i][1] - s.cablePoints[i][1],
        ),
      )}`,
    );
  }
  lines.push(`内侧对照（不安装）：${s.inner.map(pair4).join("  ")}`);
  lines.push(
    `拱顶：${pair4(s.cableFoot)} ｜ 吊索线头：${pair4(s.cablePoints[0])} ${pair4(
      s.cablePoints[2],
    )} ｜ 拉弯点多边形面积 ${fmt4(s.area)}`,
  );
  lines.push(
    `短棍：${s.rungs
      .map(
        (r, i) =>
          `第${i + 1}根 ${fmt4(r.length)} ｜ ${Math.abs(r.angleDeg) === 180 ? "横向" : r.angleDeg === 90 ? "竖直" : "横向"} ｜ ${fmt4(r.angleDeg)}°`,
      )
      .join("；")}`,
  );
  return lines.join("\n") + "\n";
}
