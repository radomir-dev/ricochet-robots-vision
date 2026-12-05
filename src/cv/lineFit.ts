import type { Point } from "./homography";

export interface Line {
  m: number;
  c: number;
}

export function fitLineRansac(points: Point[], vertical: boolean): Line | null {
  if (points.length < 4) return null;
  const us = points.map((p) => (vertical ? p.y : p.x));
  const vs = points.map((p) => (vertical ? p.x : p.y));
  const step = Math.max(1, Math.floor(points.length / 18));
  let bestInliers: number[] = [];

  for (let a = 0; a < points.length; a += step) {
    for (let b = a + step; b < points.length; b += step) {
      const du = us[b] - us[a];
      if (Math.abs(du) < 10) continue;
      const m = (vs[b] - vs[a]) / du;
      if (Math.abs(m) > 0.35) continue;
      const c = vs[a] - m * us[a];
      const inliers: number[] = [];
      for (let k = 0; k < points.length; k++) {
        if (Math.abs(vs[k] - (m * us[k] + c)) <= 2) inliers.push(k);
      }
      if (inliers.length > bestInliers.length) bestInliers = inliers;
    }
  }
  if (bestInliers.length < 4) return null;
  return leastSquares(
    bestInliers.map((i) => us[i]),
    bestInliers.map((i) => vs[i]),
  );
}

function leastSquares(us: number[], vs: number[]): Line {
  const n = us.length;
  let su = 0;
  let sv = 0;
  let suu = 0;
  let suv = 0;
  for (let i = 0; i < n; i++) {
    su += us[i];
    sv += vs[i];
    suu += us[i] * us[i];
    suv += us[i] * vs[i];
  }
  const denom = n * suu - su * su;
  const m = Math.abs(denom) < 1e-9 ? 0 : (n * suv - su * sv) / denom;
  return { m, c: (sv - m * su) / n };
}

export function intersectLines(horizontal: Line, vertical: Line): Point | null {
  const denom = 1 - horizontal.m * vertical.m;
  if (Math.abs(denom) < 1e-6) return null;
  const y = (horizontal.m * vertical.c + horizontal.c) / denom;
  return { x: vertical.m * y + vertical.c, y };
}

export function polygonArea(points: Point[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const next = points[(i + 1) % points.length];
    sum += p.x * next.y - next.x * p.y;
  });
  return Math.abs(sum) / 2;
}
