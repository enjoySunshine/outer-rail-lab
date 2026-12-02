#!/usr/bin/env node
/**
 * outer-rail-lab — outer handrail layout generator (zero runtime dependencies).
 *
 * The cable is ONE cubic Bezier whose four pull-bend points, in order, are:
 *
 *   P0 = (0,0)  ->  P1 = (0,4)  ->  P2 = (6,4)  ->  P3 = (6,0)
 *
 * so with the weights pts' `Curve.bezier` uses:
 *   x(t) = 6 t^2 (3 - 2t)   = 18t^2 - 12t^3
 *   y(t) = 12 t (1 - t)     = 12t  - 12t^2      (max 3 at t = 0.5 -> apex (3,3))
 *
 * The handrail follows the cable at a constant 0.5 and stands on the OUTER
 * side (the side away from the stage centre (3,0)). The three installation
 * points are (-0.5,0), (3,3.5), (6.5,0); the inner reference points
 * (0.5,0), (3,2.5), (5.5,0) are drawn but never installed.
 *
 * Outputs (next to this script):
 *   outer-rail.svg        the figure
 *   outer-rail.html       self-contained page: figure + readings
 *   outer-rail.data.json  machine-readable geometry + checks
 *   shot-log.txt          the four-row continuity record (4-decimal coords)
 *
 * Run:  node outer-rail/build.mjs
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  BEND,
  CENTER,
  OFFSET,
  OUTER_POINTS,
  INNER_POINTS,
  CABLE_POINTS,
  buildManifest,
  fmt4,
  outerAt,
  readingSheet,
  solveOuterRail,
  stepPoints,
} from "./outer-rail.geom.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

const solution = solveOuterRail();
const failed = solution.checks.filter((c) => !c.ok);

/* ------------------------------------------------------------------ */
/* Figure                                                              */
/* ------------------------------------------------------------------ */

// Uniform affine map: x right, y up (SVG y grows downward).
const S = 106;
const OX = 228; // screen x of data x = 0
const OY = 690; // screen y of data y = 0
const X = (x) => OX + S * x;
const Y = (y) => OY - S * y;
const W = 1470;
const H = 900;
const KEY_X = 1050; // left edge of the key column

const C = {
  paper: "#fbfaf6",
  grid: "#eae6dc",
  axis: "#9a978c",
  cable: "#26333d",
  rail: "#c2185b",
  inner: "#1f6fb2",
  rung: "#b8860b",
  step: "#8c9aa3",
  halo: "#fbfaf6",
  ai: "#c2185b",
  xi: "#1f6fb2",
  panel: "#f4f1e8",
};

const circle = (cx, cy, r, attrs = "") =>
  `  <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r}" ${attrs}/>`;
const pt = (p) => `${X(p[0]).toFixed(2)} ${Y(p[1]).toFixed(2)}`;
const text = (x, y, s, attrs = "", fill = "#3c4650", size = 13) =>
  `  <text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${size}" fill="${fill}" ${attrs}>${s}</text>`;

// 0.5-unit grid over the drawn window.
const gridLines = [];
for (let gx = -0.5; gx <= 7; gx += 0.5) {
  gridLines.push(
    `<line x1="${X(gx).toFixed(2)}" y1="${Y(-0.85).toFixed(2)}" x2="${X(gx).toFixed(2)}" y2="${Y(4.35).toFixed(2)}" stroke="${C.grid}" stroke-width="1"/>`,
  );
}
for (let gy = -0.5; gy <= 4; gy += 0.5) {
  gridLines.push(
    `<line x1="${X(-0.95).toFixed(2)}" y1="${Y(gy).toFixed(2)}" x2="${X(7.15).toFixed(2)}" y2="${Y(gy).toFixed(2)}" stroke="${C.grid}" stroke-width="1"/>`,
  );
}

// Axis ticks, just under / left of the plot.
const ticks = [];
for (let gx = 0; gx <= 6; gx++) {
  ticks.push(
    text(X(gx), Y(-0.85) + 22, `${gx}`, `text-anchor="middle"`, C.axis, 12),
  );
}
for (let gy = 0; gy <= 4; gy++) {
  ticks.push(
    text(X(-0.95) - 12, Y(gy) + 4, `${gy}`, `text-anchor="end"`, C.axis, 12),
  );
}

// The cable: one cubic path. SVG's cubic control points are the four bends.
const cablePath = `M ${pt(BEND[0])} C ${pt(BEND[1])} ${pt(BEND[2])} ${pt(
  BEND[3],
)}`;

// The handrail: sample the constant-0.5 outer offset into a polyline, so it
// visibly follows every bend of the cable instead of cutting a chord.
const RAIL_STEPS = 240;
const railLine = [];
for (let i = 0; i <= RAIL_STEPS; i++) railLine.push(outerAt(i / RAIL_STEPS));
const railPath = "M " + railLine.map(pt).join(" L ");

// Old step-scattered points on the cable: unchanged, drawn quietly.
const steps = stepPoints(12);

const rungs = solution.rungs;

/** A keyed marker: white disc with the key numeral, sitting off the point. */
function badge(cx, cy, key, fill) {
  return [
    circle(
      cx,
      cy,
      10.5,
      `fill="${C.halo}" stroke="${fill}" stroke-width="1.6"`,
    ),
    text(cx, cy + 4.5, `${key}`, `text-anchor="middle"`, fill, 12),
  ].join("\n");
}

// Key badges: 1-3 on the installed outer rail points, 4-6 on the inner
// reference crosses (shown for contrast, never installed).
const outerBadges = [
  [X(OUTER_POINTS[0][0]), Y(OUTER_POINTS[0][1]) - 26],
  [X(OUTER_POINTS[1][0]) + 24, Y(OUTER_POINTS[1][1]) - 4],
  [X(OUTER_POINTS[2][0]), Y(OUTER_POINTS[2][1]) - 26],
];
const innerBadges = [
  [X(INNER_POINTS[0][0]) + 18, Y(INNER_POINTS[0][1]) + 22],
  [X(INNER_POINTS[1][0]) + 20, Y(INNER_POINTS[1][1]) + 4],
  [X(INNER_POINTS[2][0]) - 18, Y(INNER_POINTS[2][1]) + 22],
];

// Key column rows.
const keyRows = [
  [C.ai, "dot", "1", "start rail", "(-0.5000,  0.0000)"],
  [C.ai, "dot", "2", "crown rail", "( 3.0000,  3.5000)"],
  [C.ai, "dot", "3", "end rail", "( 6.5000,  0.0000)"],
  [C.xi, "cross", "4", "inner, reference only", "( 0.5000,  0.0000)"],
  [C.xi, "cross", "5", "inner, reference only", "( 3.0000,  2.5000)"],
  [C.xi, "cross", "6", "inner, reference only", "( 5.5000,  0.0000)"],
];

function keyMark(kind, x, y, fill) {
  if (kind === "dot") return circle(x, y, 6, `fill="${fill}"`);
  return `<path d="M ${x - 6} ${y - 6} L ${x + 6} ${y + 6} M ${x + 6} ${y - 6} L ${x - 6} ${y + 6}" stroke="${fill}" stroke-width="2.2"/>`;
}

const keyColumn = keyRows
  .map(([fill, kind, key, name, coords], i) => {
    const y = 200 + i * 46;
    return [
      badge(KEY_X + 26, y - 6, key, fill),
      keyMark(kind, KEY_X + 70, y - 6, fill),
      text(KEY_X + 92, y, name, "", "#3c4650", 12.5),
      text(KEY_X + 92, y + 18, coords, "", "#65727c", 12.5),
    ].join("\n");
  })
  .join("\n");

// Static key rows for the shapes that carry no numeral.
const shapeRows = [
  "hollow circle — four pull-bend points",
  "(0, 0)   (0, 4)   (6, 4)   (6, 0)",
  "curved line — cable, no straight chords",
  "small circle — apex (3.0000, 3.0000)",
  "short bar — rung, 0.5000, straight, outward",
  "faint dots — old step samples, unchanged",
];

const shapeColumn = shapeRows
  .map((s, i) => text(KEY_X + 22, 500 + i * 42, s, "", "#3c4650", 12.5))
  .join("\n");

const outerLabels = OUTER_POINTS.map((p, i) => {
  const x = X(p[0]);
  const y = Y(p[1]);
  const s = `(${fmt4(p[0])}, ${fmt4(p[1])})`;
  if (i === 0)
    return text(x - 14, y + 34, s, `text-anchor="end"`, C.rail, 12.5);
  if (i === 2)
    return text(x + 14, y + 34, s, `text-anchor="start"`, C.rail, 12.5);
  return text(x + 24, y - 26, s, `text-anchor="start"`, C.rail, 12.5);
});

const svg = [
  `<?xml version="1.0" encoding="UTF-8"?>`,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"`,
  `     role="img" aria-label="Handrail 0.5 outside the bent cable. Solid rail points 1-3, inner crosses 4-6, hollow bend points, a small apex circle, and three equal straight rungs.">`,
  `  <title>outer-rail-lab — handrail 0.5 outside the cable through (0,0), (0,4), (6,4), (6,0)</title>`,
  `  <rect x="0" y="0" width="${W}" height="${H}" fill="${C.paper}"/>`,
  ``,
  `  <!-- 0.5 grid -->`,
  ...gridLines,
  ``,
  `  <!-- stage centre: outward is the side away from here -->`,
  circle(X(CENTER[0]), Y(CENTER[1]), 4, `fill="${C.axis}"`),
  text(
    X(CENTER[0]) + 12,
    Y(CENTER[1]) - 10,
    "stage centre (3, 0): outward is away from here",
    `text-anchor="start"`,
    C.axis,
    12,
  ),
  ``,
  `  <!-- cable: one curved line, no straight chords between the four points -->`,
  `  <path d="${cablePath}" fill="none" stroke="${C.cable}" stroke-width="4.2"`,
  `        stroke-linecap="round" stroke-linejoin="round"/>`,
  ``,
  `  <!-- old step-scattered points on the cable (shape unchanged) -->`,
  ...steps.map((p) =>
    circle(
      X(p[0]),
      Y(p[1]),
      3.1,
      `fill="${C.halo}" stroke="${C.step}" stroke-width="1.2"`,
    ),
  ),
  ``,
  `  <!-- handrail: the offset curve, 0.5 outside all the way -->`,
  `  <path d="${railPath}" fill="none" stroke="${C.rail}" stroke-width="3"`,
  `        stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>`,
  ``,
  `  <!-- rungs: equal 0.5 sticks, foot on the cable, hand on the rail, never bent -->`,
  ...rungs.map(
    (r) =>
      `  <line x1="${pt(r.foot).split(" ")[0]}" y1="${pt(r.foot).split(" ")[1]}" x2="${pt(r.hand).split(" ")[0]}" y2="${pt(r.hand).split(" ")[1]}" stroke="${C.rung}" stroke-width="6" stroke-linecap="butt"/>`,
  ),
  ``,
  `  <!-- four pull-bend points: hollow small circles -->`,
  ...BEND.map((p) =>
    circle(
      X(p[0]),
      Y(p[1]),
      8.5,
      `fill="none" stroke="${C.cable}" stroke-width="2.4"`,
    ),
  ),
  ``,
  `  <!-- apex: small circle, sandwiched below the middle solid rail point -->`,
  circle(
    X(3),
    Y(3),
    11,
    `fill="${C.halo}" stroke="${C.cable}" stroke-width="2.2"`,
  ),
  ``,
  `  <!-- inner reference points: crosses on the side facing the stage centre, never installed -->`,
  ...INNER_POINTS.map((p) => {
    const x = X(p[0]);
    const y = Y(p[1]);
    return `  <path d="M ${x - 7} ${y - 7} L ${x + 7} ${y + 7} M ${x + 7} ${y - 7} L ${x - 7} ${y + 7}" stroke="${C.inner}" stroke-width="2.4" stroke-linecap="round"/>`;
  }),
  ``,
  `  <!-- three outer rail points: solid, the install targets -->`,
  ...OUTER_POINTS.map((p) =>
    circle(
      X(p[0]),
      Y(p[1]),
      7,
      `fill="${C.rail}" stroke="${C.cable}" stroke-width="1.6"`,
    ),
  ),
  ``,
  `  <!-- key badges -->`,
  ...outerBadges.map((b, i) => badge(b[0], b[1], i + 1, C.ai)),
  ...innerBadges.map((b, i) => badge(b[0], b[1], i + 4, C.xi)),
  ``,
  `  <!-- installed rail points, four decimals -->`,
  ...outerLabels,
  ``,
  `  <!-- rung length 0.5000 beside each stick -->`,
  text(X(3) + 14, Y(3.25) + 5, "0.5000", `text-anchor="start"`, C.rung, 12.5),
  text(X(-0.5) - 12, Y(0) + 22, "0.5000", `text-anchor="end"`, C.rung, 12.5),
  text(X(6.5) + 12, Y(0) + 22, "0.5000", `text-anchor="start"`, C.rung, 12.5),
  ``,
  `  <!-- key column divider -->`,
  `  <line x1="${KEY_X - 26}" y1="72" x2="${KEY_X - 26}" y2="${H - 110}" stroke="#ddd7c8" stroke-width="1"/>`,
  text(KEY_X, 104, "KEY — four decimals", `text-anchor="start"`, "#1f2a33", 15),
  text(
    KEY_X,
    128,
    "three install points, 0.5000 outside the cable",
    `text-anchor="start"`,
    "#65727c",
    12.5,
  ),
  keyColumn,
  text(KEY_X, 478, "marks", `text-anchor="start"`, "#1f2a33", 14),
  shapeColumn,
  ``,
  `  <!-- legend at the bottom -->`,
  `  <line x1="40" y1="${H - 100}" x2="${W - 40}" y2="${H - 100}" stroke="#ddd7c8" stroke-width="1"/>`,
  legendItem(40, H - 62, "circle", "hollow: pull-bend point"),
  legendItem(280, H - 62, "line", "curved: cable"),
  legendItem(470, H - 62, "ring", "small ring: apex"),
  legendItem(660, H - 62, "dot", "solid: outer rail"),
  legendItem(880, H - 62, "cross", "cross: inner reference"),
  `</svg>`,
  ``,
].join("\n");

function legendItem(base, y, shape, s) {
  let mark;
  if (shape === "circle")
    mark = circle(
      base + 7,
      y - 4,
      6,
      `fill="none" stroke="${C.cable}" stroke-width="2"`,
    );
  else if (shape === "ring")
    mark = circle(
      base + 7,
      y - 4,
      8,
      `fill="${C.halo}" stroke="${C.cable}" stroke-width="2"`,
    );
  else if (shape === "dot")
    mark = circle(base + 7, y - 4, 6, `fill="${C.rail}"`);
  else if (shape === "cross")
    mark = `<path d="M ${base + 1} ${y - 10} L ${base + 13} ${y + 2} M ${base + 13} ${y - 10} L ${base + 1} ${y + 2}" stroke="${C.inner}" stroke-width="2.2"/>`;
  else if (shape === "rung")
    mark = `<line x1="${base}" y1="${y - 4}" x2="${base + 18}" y2="${y - 4}" stroke="${C.rung}" stroke-width="6"/>`;
  else
    mark = `<line x1="${base}" y1="${y - 4}" x2="${base + 18}" y2="${y - 4}" stroke="${C.cable}" stroke-width="3.4"/>`;
  return `  <g>${mark}<text x="${base + 24}" y="${y}" font-family="ui-monospace, monospace" font-size="12" fill="#3c4650">${s}</text></g>`;
}

writeFileSync(join(HERE, "outer-rail.svg"), svg, "utf8");

/* ------------------------------------------------------------------ */
/* Machine-readable snapshot                                           */
/* ------------------------------------------------------------------ */

writeFileSync(
  join(HERE, "outer-rail.data.json"),
  JSON.stringify(buildManifest(), null, 2) + "\n",
  "utf8",
);

/* ------------------------------------------------------------------ */
/* Reading sheet                                                      */
/* ------------------------------------------------------------------ */

const sheet = readingSheet();
writeFileSync(join(HERE, "shot-log.txt"), sheet, "utf8");

/* ------------------------------------------------------------------ */
/* Self-contained page                                                 */
/* ------------------------------------------------------------------ */

const labels = ["起点", "拱顶", "终点"];
const rows = OUTER_POINTS.map((p, i) => {
  const c = CABLE_POINTS[i];
  const relation =
    i === 0 ? "探出 −0.5000" : i === 1 ? "高出 0.5000" : "探出 +0.5000";
  return `
      <tr>
        <td>${labels[i]}</td>
        <td class="num">${fmt4(p[0])}, ${fmt4(p[1])}</td>
        <td class="num">${fmt4(c[0])}, ${fmt4(c[1])}</td>
        <td class="num">${fmt4(OFFSET)}</td>
        <td class="num">${relation}</td>
      </tr>`;
}).join("");

const innerRows = INNER_POINTS.map(
  (p) => `      <li class="num">${fmt4(p[0])}, ${fmt4(p[1])}</li>`,
).join("\n");

const rungRows = rungs
  .map(
    (r, i) => `
      <tr>
        <td>第 ${i + 1} 根</td>
        <td class="num">${fmt4(r.foot[0])}, ${fmt4(r.foot[1])}</td>
        <td class="num">${fmt4(r.hand[0])}, ${fmt4(r.hand[1])}</td>
        <td class="num">${fmt4(r.length)}</td>
        <td>${r.angleDeg === 90 ? "竖直" : "横着"}（${fmt4(r.angleDeg)}°）</td>
      </tr>`,
  )
  .join("");

const checksRows = solution.checks
  .map(
    (c) =>
      `      <tr class="${c.ok ? "ok" : "bad"}"><td>${c.name}</td><td>${c.ok ? "通过" : "未通过"}</td></tr>`,
  )
  .join("\n");

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>outer-rail-lab · 外扶手放样（0.5 在吊索外侧）</title>
<style>
  :root {
    --paper: #fbfaf6; --ink: #1f2a33; --muted: #65727c; --line: #ddd8ca;
    --rail: #c2185b; --cable: #26333d; --inner: #1f6fb2; --ok: #15803d; --bad: #b91c1c;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink);
    font: 15px/1.65 "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif; }
  main { max-width: 1460px; margin: 0 auto; padding: 28px 22px 56px; }
  h1 { margin: 0 0 6px; font-size: 1.5rem; }
  p.lead { margin: 0 0 20px; color: var(--muted); max-width: 88ch; }
  figure { margin: 0 0 22px; border: 1px solid var(--line); border-radius: 10px;
    background: #fff; padding: 10px; overflow-x: auto; }
  figure svg { width: 100%; min-width: 900px; height: auto; display: block; }
  figcaption { margin: 8px 4px 0; color: var(--muted); font-size: .85rem; }
  h2 { margin: 26px 0 10px; font-size: 1.05rem; }
  table { border-collapse: collapse; width: 100%; background: #fff;
    border: 1px solid var(--line); }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); }
  th { background: #f4f1e8; font-weight: 600; }
  .num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
  tr.ok td:last-child { color: var(--ok); }
  tr.bad td:last-child { color: var(--bad); font-weight: 700; }
  .cols { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
  .card { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
  .card h3 { margin: 0 0 8px; font-size: .95rem; }
  ul { margin: 0; padding-left: 1.2rem; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
</style>
</head>
<body>
<main>
  <h1>外扶手放样</h1>
  <p class="lead">
    吊索按四点拉弯：<code>(0,0) → (0,4) → (6,4) → (6,0)</code>，一条连续三次贝塞尔，最高点拱顶
    <code>(3,3)</code>。扶手跟着索走，处处离索 <code>0.5</code>，站在索的外侧（远离台心 <code>(3,0)</code>）。
    三个安装点是起点 <code>(-0.5,0)</code>、拱顶 <code>(3,3.5)</code>、终点 <code>(6.5,0)</code>；
    内侧 <code>(0.5,0) (3,2.5) (5.5,0)</code> 只留对照，不安装。
  </p>

  <figure>
    ${svg}
    <figcaption>实心点都在弯线外侧，叉都在内侧；中间实心点比小圆（拱顶）更高；三根短棍等长、朝外、不弯。</figcaption>
  </figure>

  <h2>安装读数（四位小数，误差 &lt; 0.001）</h2>
  <table>
    <thead><tr><th>位置</th><th>扶手点</th><th>索上对应点</th><th>距离</th><th>与拱顶 / 线头</th></tr></thead>
    <tbody>${rows}
    </tbody>
  </table>

  <h2>短棍</h2>
  <table>
    <thead><tr><th>序号</th><th>抵索点</th><th>落扶手点</th><th>长度</th><th>方向</th></tr></thead>
    <tbody>${rungRows}
    </tbody>
  </table>

  <div class="cols">
    <div class="card">
      <h3>内侧对照（不安装）</h3>
      <ul>${innerRows}
      </ul>
    </div>
    <div class="card">
      <h3>保持原样</h3>
      <ul>
        <li>吊索四个拉弯点不换。</li>
        <li>拱顶仍是 (3.0000, 3.0000)。</li>
        <li>按步数撒的旧采样点形状不动。</li>
        <li>拉弯点多边形面积 ${fmt4(solution.area)}。</li>
        <li>两端的索头仍贴在 (0,0) 与 (6,0)。</li>
      </ul>
    </div>
  </div>

  <h2>核对（${solution.checks.filter((c) => c.ok).length}/${solution.checks.length}）</h2>
  <table>
    <thead><tr><th>项目</th><th>结果</th></tr></thead>
    <tbody>
${checksRows}
    </tbody>
  </table>
</main>
</body>
</html>
`;

writeFileSync(join(HERE, "outer-rail.html"), html, "utf8");

/* ------------------------------------------------------------------ */
/* Console                                                            */
/* ------------------------------------------------------------------ */

console.log("=== outer-rail-lab verification ===");
console.log(sheet.trimEnd());
console.log("");
for (const c of solution.checks)
  console.log(
    `${c.ok ? "PASS" : "FAIL"}  ${c.name}${c.ok ? "" : `  -> ${JSON.stringify(c.detail)}`}`,
  );
console.log("");
console.log(`outputs written to ${HERE}`);
if (failed.length > 0) {
  console.error(`${failed.length} check(s) failed.`);
  process.exit(1);
}
console.log(`All ${solution.checks.length} checks passed.`);
