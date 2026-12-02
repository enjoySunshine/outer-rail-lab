// outer-rail.geom.d.mts —— outer-rail.geom.mjs 的类型声明（模块零依赖，供 TS/vitest 引用）。
export type Point = [number, number];

export const BEND: Point[];
export const CENTER: Point;
export const OFFSET: number;
export const KEYS: number[];
export const STEP_STEPS: number;
export const TOL: number;

export interface Spec {
  outer: Point[];
  inner: Point[];
  cableAt: Point[];
  offset: number;
  apex: Point;
  bendArea: number;
  bendPerimeter: number;
}
export const SPEC: Spec;

export interface Rung {
  t: number;
  foot: Point;
  hand: Point;
  length: number;
  angleDeg: number;
}

export interface Check {
  name: string;
  ok: boolean;
  detail: unknown;
}

export interface Rounded {
  outer: string[][];
  inner: string[][];
  cable: string[][];
  distances: string[];
}

export interface OuterRailSolution {
  bend: Point[];
  cablePoints: Point[];
  cableFoot: Point;
  outer: Point[];
  inner: Point[];
  rungs: Rung[];
  stepPoints: Point[];
  area: number;
  checks: Check[];
  rounded: Rounded;
}

export function bezier(t: number, p?: Point[]): Point;
export function xPoly(t: number): number;
export function yPoly(t: number): number;
export function deriv(t: number): Point;
export function normalOut(t: number): Point;
export function cableAt(t: number): Point;
export function outerAt(t: number): Point;
export function innerAt(t: number): Point;
export const OUTER_POINTS: Point[];
export const INNER_POINTS: Point[];
export const CABLE_POINTS: Point[];
export function rungs(): Rung[];
export function stepPoints(steps?: number): Point[];
export function polygonArea(pts: Point[]): number;
export function segmentIntersect(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): Point | undefined;
export const fmt4: (v: number) => string;
export function solveOuterRail(): OuterRailSolution;
export function buildManifest(): unknown;
export function readingSheet(): string;
