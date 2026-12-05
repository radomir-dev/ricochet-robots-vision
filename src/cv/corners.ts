import { locateBoardRegion, regionMedian, type BoardRegion } from "./boardRegion";
import type { Point } from "./homography";
import { fitLineRansac, intersectLines, polygonArea, type Line } from "./lineFit";

const MAX_SIDE = 320;
const MIN_QUAD_SHARE = 0.2;

type Side = "top" | "bottom" | "left" | "right";

export function detectBoardCorners(image: ImageData): Point[] | null {
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  if (width < 24 || height < 24) return null;

  const gray = downsampleGray(image, width, height);
  const region = locateBoardRegion(gray, width, height);
  if (!region) return null;

  const corners = refineQuad(gray, region, width, height);
  if (!corners) return null;

  const scaled = corners.map(({ x, y }) => ({
    x: clamp(x / scale, 0, image.width),
    y: clamp(y / scale, 0, image.height),
  }));
  return polygonArea(scaled) >= image.width * image.height * MIN_QUAD_SHARE ? scaled : null;
}

function downsampleGray(image: ImageData, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  const sx = image.width / width;
  const sy = image.height / height;
  for (let y = 0; y < height; y++) {
    const srcRow = Math.min(image.height - 1, Math.floor((y + 0.5) * sy)) * image.width;
    for (let x = 0; x < width; x++) {
      const at = (srcRow + Math.min(image.width - 1, Math.floor((x + 0.5) * sx))) * 4;
      out[y * width + x] = 0.299 * image.data[at] + 0.587 * image.data[at + 1] + 0.114 * image.data[at + 2];
    }
  }
  return out;
}

function refineQuad(gray: Float32Array, box: BoardRegion, width: number, height: number): Point[] | null {
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  const margin = Math.round(box.tight ? Math.max(5, 0.05 * Math.min(bw, bh)) : Math.max(12, 0.12 * Math.min(bw, bh)));
  const interior = regionMedian(
    gray,
    width,
    Math.round(box.x0 + 0.15 * bw),
    Math.round(box.x1 - 0.15 * bw),
    Math.round(box.y0 + 0.15 * bh),
    Math.round(box.y1 - 0.15 * bh),
  );

  const fitted = {
    top: fitSide(gray, box, width, height, "top", margin, interior),
    bottom: fitSide(gray, box, width, height, "bottom", margin, interior),
    left: fitSide(gray, box, width, height, "left", margin, interior),
    right: fitSide(gray, box, width, height, "right", margin, interior),
  };
  const foundCount = Object.values(fitted).filter(Boolean).length;
  if (foundCount < 2) return null;

  const top = fitted.top ?? (box.y0 < 8 ? { m: 0, c: 0 } : null);
  const bottom = fitted.bottom ?? (box.y1 > height - 9 ? { m: 0, c: height - 1 } : null);
  const left = fitted.left ?? (box.x0 < 8 ? { m: 0, c: 0 } : null);
  const right = fitted.right ?? (box.x1 > width - 9 ? { m: 0, c: width - 1 } : null);
  if (!top || !bottom || !left || !right) return null;

  const corners = [
    intersectLines(top, left),
    intersectLines(top, right),
    intersectLines(bottom, right),
    intersectLines(bottom, left),
  ];
  return corners.every((p): p is Point => p !== null) ? corners : null;
}

function fitSide(
  gray: Float32Array,
  box: BoardRegion,
  width: number,
  height: number,
  side: Side,
  margin: number,
  interior: number,
): Line | null {
  const points: Point[] = [];
  for (let i = 0; i < 48; i++) {
    const hit = scanEdge(gray, box, width, height, side, 0.08 + (0.84 * i) / 47, margin, interior);
    if (hit) points.push(hit);
  }
  return fitLineRansac(points, side === "left" || side === "right");
}

function scanEdge(
  gray: Float32Array,
  box: BoardRegion,
  width: number,
  height: number,
  side: Side,
  t: number,
  margin: number,
  interior: number,
): Point | null {
  const horizontal = side === "top" || side === "bottom";
  const fixed = horizontal ? Math.round(box.x0 + t * (box.x1 - box.x0)) : Math.round(box.y0 + t * (box.y1 - box.y0));
  const limit = horizontal ? height : width;
  const est = maskEdge(box.mask, width, height, fixed, side);
  if (est < 0) return null;

  const step = side === "top" || side === "left" ? 1 : -1;
  const lo = Math.max(0, est - margin);
  const hi = Math.min(limit - 1, est + margin);
  for (let pos = step > 0 ? lo : hi; step > 0 ? pos <= hi : pos >= lo; pos += step) {
    const inStart = pos + step * 2;
    const inEnd = pos + step * 7;
    if (inStart < 0 || inStart >= limit || inEnd < 0 || inEnd >= limit) continue;
    const value = horizontal ? gray[pos * width + fixed] : gray[fixed * width + pos];
    if (value >= interior * 0.65) continue;
    const probe = pos + step * 5;
    if (
      probe >= 0 &&
      probe < limit &&
      !(horizontal ? box.mask[probe * width + fixed] : box.mask[fixed * width + probe])
    )
      continue;
    let sum = 0;
    const a = Math.min(inStart, inEnd);
    const b = Math.max(inStart, inEnd);
    for (let k = a; k <= b; k++) sum += horizontal ? gray[k * width + fixed] : gray[fixed * width + k];
    if (sum / (b - a + 1) > interior * 0.8) return horizontal ? { x: fixed, y: pos } : { x: pos, y: fixed };
  }
  return null;
}

function maskEdge(mask: Uint8Array, width: number, height: number, fixed: number, side: Side): number {
  const horizontal = side === "top" || side === "bottom";
  const limit = horizontal ? height : width;
  let first = -1;
  let last = -1;
  let count = 0;
  for (let i = 0; i < limit; i++) {
    if (!(horizontal ? mask[i * width + fixed] : mask[fixed * width + i])) continue;
    if (first < 0) first = i;
    last = i;
    count++;
  }
  return count < 10 ? -1 : side === "top" || side === "left" ? first : last;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
